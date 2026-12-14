import { OAuth2Client } from 'google-auth-library';
import { randomBytes, createHash } from 'node:crypto';
import rateLimit from 'express-rate-limit';
import { hashPassword, tokenHash } from './passwords.js';
import { accountEnabled } from '../../../../shared/account-access.js';
import { reportSignup, sendSignupGreeting } from './signup.js';
import { notifySignupOwner } from '../reminders/launch-mail.js';
import { emailLimiter } from './email-limit.js';
import { deviceHash, publicSignup } from './signup-guard.js';
import { isDisposableEmail } from '../../../../shared/disposable-domains.js';
import { trackSignup } from './signup-activity.js';
import { reportMailFailure } from '../system/alerts.js';
import { deliverVerification } from './verification-mail.js';

export function googleConfigured(env = process.env) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.APP_ORIGIN) return false;
  try {
    const url = new URL(env.APP_ORIGIN);
    return (
      url.protocol === 'https:' ||
      (env.NODE_ENV !== 'production' &&
        url.protocol === 'http:' &&
        ['localhost', '127.0.0.1'].includes(url.hostname))
    );
  } catch {
    return false;
  }
}
export function mountGoogle(
  router,
  {
    store,
    issueSession,
    authenticate,
    clearSession,
    sessionHash,
    env = process.env,
    sendGreeting = sendSignupGreeting,
    notifyOwner = notifySignupOwner,
    guardEnv = env,
    alertOwner = () => {},
    makeClient = (options) => new OAuth2Client(options),
  }
) {
  const cookie = 'daywell_google_state',
    cookieOptions = () => ({
      httpOnly: true,
      secure: env.COOKIE_SECURE === 'true',
      sameSite: 'lax',
      path: '/api/auth/google',
      maxAge: 10 * 60000,
    });
  const limiter = rateLimit({
    windowMs: 15 * 60000,
    limit: 15,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many Google sign-in attempts. Try again later.' },
  });
  const redirect = () => new URL('/api/auth/google/callback', env.APP_ORIGIN).toString();
  const client = () =>
    makeClient({
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      redirectUri: redirect(),
      transporterOptions: { timeout: 10000, retry: false },
    });
  async function start(req, res, deleting = false) {
    if (!googleConfigured(env))
      return res
        .status(503)
        .json({ error: 'Google signup is not configured yet. Use email signup.' });
    if (deleting && (req.user.role === 'admin' || !req.user.has_google))
      return res
        .status(403)
        .json({ error: 'Google confirmation is unavailable for this account.' });
    const state = randomBytes(32).toString('hex'),
      nonce = randomBytes(32).toString('hex'),
      verifier = randomBytes(48).toString('base64url');
    await store.issueOAuthState(
      tokenHash(state),
      verifier,
      nonce,
      deleting ? sessionHash(req) : null,
      deleting ? null : deviceHash(req, res, guardEnv)
    );
    res.cookie(cookie, state, cookieOptions());
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    for (const [key, value] of Object.entries({
      client_id: env.GOOGLE_CLIENT_ID,
      redirect_uri: redirect(),
      response_type: 'code',
      scope: 'openid email profile',
      state,
      nonce,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
      prompt: 'select_account',
    }))
      url.searchParams.set(key, value);
    if (deleting) return res.json({ url: url.href });
    res.redirect(url.toString());
  }
  router.get('/google', limiter, (req, res) => start(req, res));
  router.post('/google/delete', limiter, authenticate, (req, res) => start(req, res, true));
  const byEmail = emailLimiter({
    windowMs: 15 * 60000,
    limit: 8,
    error: 'Too many Google sign-in attempts. Try again later.',
    getEmail: (req) => req.googleIdentity?.profile.email,
  });
  router.get(
    '/google/callback',
    limiter,
    async (req, res, next) => {
      if (!googleConfigured(env)) return res.redirect('/#auth=google_unavailable');
      const state = req.query.state,
        code = req.query.code;
      const savedCookie = (req.headers.cookie || '')
        .split(';')
        .map((v) => v.trim())
        .find((v) => v.startsWith(cookie + '='))
        ?.slice(cookie.length + 1);
      const { maxAge, ...clearOptions } = cookieOptions();
      res.clearCookie(cookie, clearOptions);
      if (typeof state !== 'string' || !/^[a-f0-9]{64}$/.test(state) || savedCookie !== state)
        return res.redirect('/#auth=google_failed');
      const saved = await store.consumeOAuthState(tokenHash(state));
      if (!saved || typeof code !== 'string' || !code || code.length > 4096)
        return res.redirect('/#auth=google_failed');
      try {
        const google = client(),
          { tokens } = await google.getToken({
            code,
            codeVerifier: saved.code_verifier,
            redirect_uri: redirect(),
          });
        if (!tokens.id_token) throw new Error('missing-token');
        const ticket = await google.verifyIdToken({
          idToken: tokens.id_token,
          audience: env.GOOGLE_CLIENT_ID,
        });
        const profile = ticket.getPayload();
        if (
          !profile ||
          profile.nonce !== saved.nonce ||
          profile.email_verified !== true ||
          !['accounts.google.com', 'https://accounts.google.com'].includes(profile.iss) ||
          typeof profile.sub !== 'string' ||
          !profile.sub ||
          profile.sub.length > 255 ||
          typeof profile.email !== 'string' ||
          profile.email.length > 254 ||
          !profile.email.includes('@')
        )
          throw new Error('invalid-identity');
        req.googleIdentity = { profile, saved };
        next();
      } catch {
        console.error('Google authentication failed.');
        return res.redirect('/#auth=google_failed');
      }
    },
    byEmail,
    async (req, res) => {
      const { profile, saved } = req.googleIdentity;
      try {
        if (saved.delete_session) {
          const member = await store.session(saved.delete_session);
          if (
            !accountEnabled(member) ||
            member.role !== 'user' ||
            member.google_sub !== profile.sub ||
            !(await store.remove(member.id, member.email, { google_sub: profile.sub }))
          ) {
            return res.redirect('/sign-in#auth=delete_failed');
          }
          clearSession(res);
          return res.redirect('/sign-in#auth=deleted');
        }
        let user = await store.findByGoogle(profile.sub);
        if (!user) {
          const email = profile.email.toLowerCase();
          if (isDisposableEmail(email)) {
            await trackSignup(store, 'disposable', guardEnv);
            return res.redirect('/sign-in#auth=signup_disposable');
          }
          // Existing password accounts must authenticate separately before any linking.
          if (await store.findByEmail(email)) return res.redirect('/#auth=google_existing_account');
          const name =
            String(profile.name || email.split('@')[0])
              .trim()
              .slice(0, 100) || 'Member';
          const authoritativeEmail =
            email.endsWith('@gmail.com') ||
            (typeof profile.hd === 'string' &&
              !!profile.hd &&
              email.endsWith('@' + profile.hd.toLowerCase()));
          const open =
            !store.createPublic && (await store.launchSettings?.())?.signup_mode === 'open';
          const password_hash = await hashPassword(randomBytes(48).toString('hex'));
          const verificationToken = authoritativeEmail
            ? undefined
            : randomBytes(32).toString('hex');
          const account = await publicSignup(
            store,
            req,
            res,
            {
              name,
              email,
              password_hash,
              google_sub: profile.sub,
              permissions: ['money', 'tasks'],
              reminder_email: email,
              active: open,
              payment_status: 'unpaid',
              access_expires_at: null,
              email_verified: authoritativeEmail,
              verification_pending: !authoritativeEmail,
            },
            verificationToken ? tokenHash(verificationToken) : null,
            guardEnv,
            saved.device_hash
          );
          if (account.blocked) return res.redirect('/sign-in#auth=' + account.blocked);
          user = {
            id: account.id,
            name,
            email,
            password_hash,
            role: 'user',
            active: account.active,
            payment_status: 'unpaid',
            email_verified: authoritativeEmail,
          };
          try {
            const send = () => sendGreeting(email, name, verificationToken);
            const sent = verificationToken
              ? await deliverVerification(store, account.id, send)
              : await send();
            if (!sent && verificationToken && guardEnv.SMTP_HOST && guardEnv.SMTP_FROM)
              reportMailFailure(alertOwner);
          } catch {
            console.error('Google signup greeting delivery failed.');
            if (verificationToken) reportMailFailure(alertOwner);
          }
          await trackSignup(store, 'success', guardEnv);
          if (!account.active || !store.createPublic) await reportSignup(notifyOwner, name);
        }
        if (user.email_verified === false || user.email_verified === 0)
          return res.redirect('/sign-in#auth=email_not_verified');
        if (!accountEnabled(user)) return res.redirect('/#auth=inactive');
        if (!(await issueSession(user, req, res))) return res.redirect('/#auth=inactive');
        return res.redirect('/');
      } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') return res.redirect('/sign-in#auth=signup_duplicate');
        console.error('Google authentication failed.');
        return res.redirect('/#auth=google_failed');
      }
    }
  );
}
