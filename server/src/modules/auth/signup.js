import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { newPasswordSchema } from '../../../../shared/password-policy.js';
import { inactiveAccount } from '../../../../shared/account-access.js';
import { hashPassword, tokenHash } from './passwords.js';
import { randomBytes } from 'node:crypto';
import { bilingualMail, deliverLaunchMail, notifySignupOwner } from '../reminders/launch-mail.js';
import { emailLimiter } from './email-limit.js';
import { checkTurnstile, humanCheckPage } from './turnstile.js';
import { signupMessage } from '../../../../shared/signup-messages.js';
import { deviceHash, publicSignup, signupError, signupGuardSQL } from './signup-guard.js';
import { isDisposableEmail } from '../../../../shared/disposable-domains.js';
import { signupActivitySQL, trackSignup } from './signup-activity.js';
import { reportMailFailure } from '../system/alerts.js';
import { deliverVerification } from './verification-mail.js';

export const oauthStatesSQL =
  'CREATE TABLE IF NOT EXISTS oauth_states (state_hash CHAR(64) PRIMARY KEY,code_verifier VARCHAR(128) NOT NULL,nonce VARCHAR(128) NOT NULL,delete_session CHAR(64) NULL,device_hash CHAR(64) NULL,expires_at DATETIME NOT NULL,INDEX(expires_at))';
export async function migrateSignup(db) {
  for (const [column, definition] of [
    ['payment_status', "ENUM('unpaid','paid') NOT NULL DEFAULT 'unpaid'"],
    ['access_expires_at', 'DATETIME NULL'],
    ['google_sub', 'VARCHAR(255) NULL UNIQUE'],
    ['email_verified', 'BOOLEAN NOT NULL DEFAULT TRUE'],
    ['verification_reminded_at', 'DATETIME NULL'],
    ['verification_sent_at', 'DATETIME NULL'],
    ['verification_pending', 'BOOLEAN NOT NULL DEFAULT FALSE'],
  ]) {
    const [rows] = await db.query(
      'SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?',
      ['users', column]
    );
    if (!rows.length) {
      await db.query(`ALTER TABLE users ADD COLUMN ${column} ${definition}`);
      if (column === 'payment_status')
        await db.query("UPDATE users SET active=0 WHERE role='user'");
    }
  }
  await db.query(oauthStatesSQL);
  const [oauthColumns] = await db.query("SHOW COLUMNS FROM oauth_states LIKE 'delete_session'");
  if (!oauthColumns.length)
    await db.query('ALTER TABLE oauth_states ADD COLUMN delete_session CHAR(64) NULL');
  const [deviceColumns] = await db.query("SHOW COLUMNS FROM oauth_states LIKE 'device_hash'");
  if (!deviceColumns.length)
    await db.query('ALTER TABLE oauth_states ADD COLUMN device_hash CHAR(64) NULL');
  await db.query(signupGuardSQL);
  await db.query(signupActivitySQL);
  await db.query(
    'CREATE TABLE IF NOT EXISTS signup_verifications (token_hash CHAR(64) PRIMARY KEY,user_id INT NOT NULL UNIQUE,expires_at DATETIME NOT NULL,FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE)'
  );
}

export function signupGreeting(name, origin = process.env.APP_ORIGIN, verificationToken) {
  const link = new URL('/sign-in', origin);
  if (verificationToken) link.hash = 'verify=' + verificationToken;
  return bilingualMail({
    origin,
    link: link.href,
    subject: verificationToken
      ? 'Verify your Yawmeh email / تأكّد من إيميلك'
      : 'Welcome to Yawmeh / أهلا فيك بيومِه',
    en: verificationToken
      ? `Hi ${name}. Verify your email with this single-use link within 24 hours. If approval is required, we’ll email you when your account is ready. Ignore this message if you didn’t sign up.`
      : `Hi ${name}. Thanks for joining Yawmeh. If your account needs approval, we’ll email you when it’s ready.`,
    ar: verificationToken
      ? `أهلا ${name}، أكّد إيميلك بهالرابط خلال ٢٤ ساعة. الرابط بيشتغل مرّة وحدة. إذا حسابك بحاجة موافقة، منبعتلك إيميل بس يجهز. إذا ما سجّلت، تجاهل هالرسالة.`
      : `أهلا ${name} بيومِه. إذا حسابك ناطر موافقة، منبعتلك إيميل بس يجهز.`,
  });
}
export async function sendSignupGreeting(email, name, verificationToken) {
  if (!process.env.APP_ORIGIN) return false;
  return deliverLaunchMail(
    email,
    signupGreeting(name, process.env.APP_ORIGIN, verificationToken),
    process.env,
    verificationToken ? 'critical' : 'normal'
  );
}
export async function reportSignup(notifyOwner, name) {
  try {
    await notifyOwner(name);
  } catch {
    console.error('Owner sign-up email delivery failed.');
  }
}

const email = z
  .string()
  .trim()
  .email()
  .max(254)
  .transform((value) => value.toLowerCase());
const challengeFields = {
  language: z.enum(['en', 'ar']).default('en'),
  turnstileToken: z.string().optional(),
};
export function mountSignup(
  router,
  {
    store,
    sendGreeting = sendSignupGreeting,
    notifyOwner = notifySignupOwner,
    env = process.env,
    fetchTurnstile,
    alertOwner = () => {},
  }
) {
  router.get('/human-check', (req, res) => humanCheckPage(req, res, env));
  router.get('/signup-device', (req, res) => {
    deviceHash(req, res, env);
    res.sendStatus(204);
  });
  const limiter = rateLimit({
    windowMs: 60000,
    limit: 10,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: async (req, res) => {
      await trackSignup(store, 'ip', env);
      return signupError(res, 'signup_burst', req.body?.language, 429);
    },
  });
  const perAddress = (limit) =>
    emailLimiter({
      windowMs: 60 * 60000,
      limit,
      handler: (req, res) => signupError(res, 'signup_email_limit', req.body?.language, 429),
    });
  router.post('/signup', limiter, perAddress(3), async (req, res) => {
    if (typeof req.body?.website === 'string' && req.body.website.trim()) {
      await trackSignup(store, 'honeypot', env);
      const open = (await store.launchSettings?.())?.signup_mode === 'open';
      return res
        .status(201)
        .json({ ...inactiveAccount, created: true, greeting: 'sent', approvalRequired: !open });
    }
    const input = z
      .object({
        name: z.string().trim().min(1).max(100),
        email,
        password: newPasswordSchema,
        website: z.literal('').optional(),
        ...challengeFields,
      })
      .strict()
      .parse(req.body);
    if (!(await checkTurnstile(req, 'signup', env, fetchTurnstile))) {
      await trackSignup(store, 'bot', env);
      return res.status(400).json({
        code: 'human_check',
        error: signupMessage('human_check', input.language),
        contact: '/contact',
      });
    }
    if (isDisposableEmail(input.email)) {
      await trackSignup(store, 'disposable', env);
      return signupError(res, 'signup_disposable', input.language, 400);
    }
    if (await store.findByEmail(input.email))
      return signupError(res, 'signup_duplicate', input.language, 409);
    const open = !store.createPublic && (await store.launchSettings?.())?.signup_mode === 'open';
    const token = randomBytes(32).toString('hex');
    const account = await publicSignup(
      store,
      req,
      res,
      {
        name: input.name,
        email: input.email,
        password_hash: await hashPassword(input.password),
        permissions: ['money', 'tasks'],
        reminder_email: input.email,
        active: open,
        payment_status: 'unpaid',
        access_expires_at: null,
        email_verified: false,
        verification_pending: true,
      },
      tokenHash(token),
      env
    ).catch((error) => {
      if (error.code === 'ER_DUP_ENTRY') return { blocked: 'signup_duplicate' };
      throw error;
    });
    if (account.blocked)
      return signupError(
        res,
        account.blocked,
        input.language,
        account.blocked === 'signup_unavailable'
          ? 503
          : account.blocked === 'signup_duplicate'
            ? 409
            : 429
      );
    let greeting = 'failed';
    try {
      greeting = (await deliverVerification(store, account.id, () =>
        sendGreeting(input.email, input.name, token)
      ))
        ? 'sent'
        : 'not_configured';
      if (greeting !== 'sent' && env.SMTP_HOST && env.SMTP_FROM) reportMailFailure(alertOwner);
    } catch {
      console.error('Signup greeting delivery failed.');
      reportMailFailure(alertOwner);
    }
    await trackSignup(store, 'success', env);
    if (!account.active || !store.createPublic) await reportSignup(notifyOwner, input.name);
    res
      .status(201)
      .json({ ...inactiveAccount, created: true, greeting, approvalRequired: !account.active });
  });
  router.get('/verify-email', async (req, res) => {
    const token = req.query.token;
    res.set('Referrer-Policy', 'no-referrer');
    res.redirect(
      typeof token === 'string' && /^[a-f0-9]{64}$/.test(token)
        ? '/sign-in#verify=' + token
        : '/sign-in#auth=verification_failed'
    );
  });
  const verifyLimiter = rateLimit({
    windowMs: 15 * 60000,
    limit: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many verification attempts. Try again later.' },
  });
  router.post('/verify-email', verifyLimiter, async (req, res) => {
    const { token } = z
      .object({ token: z.string().regex(/^[a-f0-9]{64}$/) })
      .strict()
      .parse(req.body);
    const result = await store.verifyEmail(tokenHash(token));
    res.json({ verified: !!result, active: !!result?.active });
  });
  router.post('/resend-verification', limiter, perAddress(2), async (req, res) => {
    const input = z
      .object({ email, ...challengeFields })
      .strict()
      .parse(req.body);
    if (!(await checkTurnstile(req, 'resend_verification', env, fetchTurnstile))) {
      await trackSignup(store, 'bot', env);
      return res.status(400).json({
        code: 'human_check',
        error: signupMessage('human_check', input.language),
        contact: '/contact',
      });
    }
    if ((await store.mailStatus?.())?.busy)
      return signupError(res, 'mail_busy', input.language, 503);
    const user = await store.findByEmail(input.email);
    if (user && (user.email_verified === false || user.email_verified === 0)) {
      const token = randomBytes(32).toString('hex');
      await store.issueVerification(user.id, tokenHash(token));
      try {
        const sent = await deliverVerification(store, user.id, () =>
          sendGreeting(user.email, user.name, token)
        );
        if (!sent && env.SMTP_HOST && env.SMTP_FROM) reportMailFailure(alertOwner);
      } catch {
        console.error('Verification email delivery failed.');
        reportMailFailure(alertOwner);
      }
    }
    res.json({
      message:
        'If this account needs verification, a new email will arrive. Check your inbox and spam folder.',
    });
  });
}
