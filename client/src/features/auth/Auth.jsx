import { SignupForm, GoogleSignup, InactiveAccount, authText } from './SignupForm.jsx';
import { PublicLaunch, usePublicLanguage } from './PublicLaunch.jsx';
import { PasswordInput } from './PasswordInput.jsx';
import { WorkspaceLoading } from './WorkspaceLoading.jsx';
import { PasswordForm } from './PasswordForm.jsx';
import React, { useEffect, useState } from 'react';
import { ShieldCheck, CheckSquare } from 'lucide-react';
import { AuthScreen, AuthTabs, AuthError, AuthSubmit } from './AuthPresentation.jsx';
import { workspaceText } from '../../lib/workspace-text.js';
import { request } from '../../lib/request.js';
import { rememberOfflineAccount } from '../../lib/offline-entries.js';
import { clearAccountDevice } from '../../lib/account-device.js';
import { APP_ACCESS } from '../../../../shared/access.js';
import { signupMessage } from '../../../../shared/signup-messages.js';

export const demoAdmin = {
  id: 'demo-admin',
  name: 'Alex',
  email: 'admin@demo.local',
  role: 'admin',
  permissions: APP_ACCESS,
  active: true,
};
export const demoMember = {
  id: 'demo-tasks',
  name: 'Sam',
  email: 'sam@demo.local',
  role: 'user',
  permissions: ['tasks'],
  active: true,
};
export { request };

const accountHelp = [
  'Create an account, open the verification email, and wait for the workspace owner to activate access if prompted.',
  'Sign in with the same email you used to register. Use Google when it’s offered for your account.',
  'If you’ve forgotten your password, choose Forgot password and follow the link in your email.',
];

function AccountAccessHelp({ language }) {
  return (
    <details className="invite-note auth-help">
      <summary>{workspaceText(language)('Account help / مساعدة بالحساب')}</summary>
      {[language, language === 'ar' ? 'en' : 'ar'].map((locale) => (
        <ol key={locale} lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
          {accountHelp.map((line) => (
            <li key={line}>{workspaceText(locale)(line)}</li>
          ))}
        </ol>
      ))}
    </details>
  );
}

export function AuthGate({ children, prepareWorkspace }) {
  const { checkSession, hasSessionCookie, googleSignin } = document.getElementById('root').dataset;
  const [authResult] = useState(() => {
    const url = new URL(location.href);
    const value =
      new URLSearchParams(url.hash.slice(1)).get('auth') || url.searchParams.get('auth');
    if (value) {
      url.searchParams.delete('auth');
      url.hash = '';
      history.replaceState(null, '', url.href);
    }
    return value;
  });
  const [signup, setSignup] = useState(() => {
      const query = new URLSearchParams(location.search);
      return query.get('request') === '1' || ['signup', 'sign-up'].includes(query.get('mode'));
    }),
    [inactive, setInactive] = useState(
      ['inactive', 'verified', 'verification_failed', 'email_not_verified'].includes(authResult)
    ),
    [created, setCreated] = useState(false),
    [pendingEmail, setPendingEmail] = useState(''),
    [mailBusy, setMailBusy] = useState(false),
    [google, setGoogle] = useState(googleSignin === 'true');
  const [approval, setApproval] = useState(true),
    [greeting, setGreeting] = useState(null);
  const [signupMode, setSignupMode] = useState('approval');
  const [needsVerification, setNeedsVerification] = useState(authResult === 'email_not_verified');
  const [humanCheck, setHumanCheck] = useState(false);
  const [resetToken] = useState(() => {
    const token = new URLSearchParams(window.location.hash.slice(1)).get('reset');
    if (token)
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    return token;
  });
  const [verificationToken] = useState(() => {
    const token = new URLSearchParams(location.hash.slice(1)).get('verify');
    if (token) history.replaceState(null, '', location.pathname + location.search);
    return token;
  });
  const [recovery, setRecovery] = useState(
      resetToken
        ? 'reset'
        : new URLSearchParams(location.search).get('mode') === 'forgot'
          ? 'forgot'
          : null
    ),
    [notice, setNotice] = useState('');
  const pathname = location.pathname.toLowerCase().replace(/\/$/, '') || '/';
  const legal = ['/privacy', '/terms', '/contact'].includes(pathname);
  const [restoreSession] = useState(
    () => !legal && checkSession !== 'false' && !resetToken && !inactive && !verificationToken
  );
  const [session, setSession] = useState(null),
    [loading, setLoading] = useState(restoreSession),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(
      authResult?.startsWith('google_') && authResult !== 'google_existing_account'
        ? 'Google sign-in could not be completed. Try again or use email.'
        : ''
    );
  const language = usePublicLanguage(!session);
  const signupFailure = signupMessage(
    authResult === 'google_existing_account' ? 'signup_duplicate' : authResult,
    language
  );
  const t = authText(language);
  const text = workspaceText(language);
  const otherLanguage = '/sign-in?lang=' + (language === 'ar' ? 'en' : 'ar');
  useEffect(() => {
    if (!['deleted', 'delete_failed'].includes(authResult)) return;
    try {
      const id = sessionStorage.getItem('yawmeh:delete-confirm-user');
      if (id && authResult === 'deleted') clearAccountDevice(id);
      sessionStorage.removeItem('yawmeh:delete-confirm-user');
    } catch {}
  }, [authResult]);
  const [authNotice] = useState(() =>
    authResult === 'ready'
      ? t('Email verified. You can sign in.', 'تأكّد الإيميل. هلق فيك تسجّل دخول.')
      : authResult === 'deleted'
        ? t('Your account was deleted.', 'انحذف حسابك.')
        : authResult === 'delete_failed'
          ? t('Account deletion could not be confirmed.', 'ما قدرنا نأكّد حذف الحساب.')
          : ''
  );
  useEffect(() => {
    if (!restoreSession) return;
    let active = true;
    const dataRequest = request('/data');
    if (hasSessionCookie === 'true') prepareWorkspace();
    dataRequest
      .then((data) => {
        if (active) setSession({ user: data.user, mode: 'live', data });
      })
      .catch((failure) => {
        if (active && ['ACCOUNT_INACTIVE', 'email_not_verified'].includes(failure.code)) {
          setNeedsVerification(failure.code === 'email_not_verified');
          setInactive(true);
        } else if (active && failure.status !== 401) setError(failure.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [restoreSession, hasSessionCookie, prepareWorkspace]);
  useEffect(() => {
    if (loading || session || recovery || legal) return;
    let active = true;
    request('/auth/options')
      .then((value) => {
        if (active) {
          setGoogle(value.google);
          setMailBusy(Boolean(value.mailBusy));
          setSignupMode(value.signupMode || 'approval');
          setHumanCheck(value.humanCheck === true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [googleSignin, loading, session, inactive, recovery, legal, authResult]);
  useEffect(() => {
    if (session?.mode !== 'live') return;
    let active = true;
    const check = () =>
      request('/auth/me')
        .then(({ user }) => {
          if (active) setSession((s) => (s ? { ...s, user } : s));
        })
        .catch((e) => {
          if (active && ['ACCOUNT_INACTIVE', 'email_not_verified'].includes(e.code)) {
            setSession(null);
            setNeedsVerification(e.code === 'email_not_verified');
            setInactive(true);
          } else if (active && e.status === 401) {
            setSession(null);
            setError('Your session ended or your access changed. Please sign in again.');
          }
        });
    const timer = setInterval(check, 60000);
    window.addEventListener('focus', check);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('focus', check);
    };
  }, [session?.mode]);
  async function login(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    const credentials = Object.fromEntries(new FormData(event.currentTarget));
    credentials.remember = credentials.remember === 'on';
    credentials.language = language;
    try {
      await request('/auth/login', 'POST', credentials);
      setLoading(true);
      const dataRequest = request('/data');
      prepareWorkspace();
      const data = await dataRequest;
      if (location.pathname === '/sign-in') history.replaceState(null, '', '/');
      setSession({ user: data.user, data, mode: 'live' });
    } catch (e) {
      if (e.code === 'ACCOUNT_INACTIVE' || e.code === 'email_not_verified') {
        setPendingEmail(credentials.email);
        setNeedsVerification(e.code === 'email_not_verified');
        if (e.code === 'email_not_verified') setApproval(false);
        setInactive(true);
      } else
        setError(
          t(
            e.message,
            e.status === 429
              ? 'في محاولات كتير. جرّب بعدين.'
              : e.status === 401
                ? 'الإيميل أو كلمة السرّ غلط.'
                : e.status === 503
                  ? e.message
                  : 'ما قدرنا نسجّل دخول. جرّب بعدين.'
          )
        );
    } finally {
      setLoading(false);
      setBusy(false);
    }
  }
  async function logout() {
    if (session?.mode === 'live') {
      try {
        await request('/auth/logout', 'POST', {});
      } catch (e) {
        setError(e.message);
        throw e;
      }
    }
    if (session?.mode === 'live') rememberOfflineAccount(null);
    setSession(null);
    setError('');
  }
  async function verify() {
    setBusy(true);
    setError('');
    try {
      const result = await request('/auth/verify-email', 'POST', { token: verificationToken });
      location.replace(
        '/sign-in?lang=' +
          language +
          '&auth=' +
          (result.active ? 'ready' : result.verified ? 'verified' : 'verification_failed')
      );
    } catch {
      setError(
        t(
          'Verification is temporarily unavailable. Try again.',
          'التأكيد مش متاح هلّق. جرّب مرّة تانية.'
        )
      );
      setBusy(false);
    }
  }
  if (legal) return <PublicLaunch page={pathname.slice(1)} language={language} />;
  if (loading) return <WorkspaceLoading language={language} />;
  if (verificationToken)
    return (
      <main className="account-pending">
        <h1>{t('Verify your email', 'أكّد إيميلك')}</h1>
        <p>
          {t('Confirm this email address to finish signing up.', 'أكّد هالإيميل لتكمّل التسجيل.')}
        </p>
        <button className="primary" disabled={busy} onClick={verify}>
          {t('Verify my email', 'أكّد إيميلي')}
        </button>
        {error && <p role="alert">{error}</p>}
      </main>
    );
  if (inactive)
    return (
      <InactiveAccount
        email={pendingEmail}
        request={request}
        verified={authResult === 'verified'}
        failed={authResult === 'verification_failed'}
        created={created}
        approval={approval}
        greeting={greeting}
        humanCheck={humanCheck}
        needsVerification={needsVerification}
        language={language}
        onBack={() => {
          setInactive(false);
          setCreated(false);
          setNeedsVerification(false);
          setSignup(false);
          setError('');
          if (location.pathname === '/') history.replaceState(null, '', '/sign-in');
        }}
      />
    );
  if (recovery)
    return (
      <AuthScreen
        language={language}
        languageHref={recovery === 'forgot' ? otherLanguage + '&mode=forgot' : undefined}
      >
        <PasswordForm
          kind={recovery}
          language={language}
          token={resetToken}
          request={request}
          onCancel={() => setRecovery(null)}
          onDone={(message) => {
            setSession(null);
            setNotice(message);
            setRecovery(null);
          }}
        />
      </AuthScreen>
    );
  if (session)
    return children({
      ...session,
      onSignup: () => {
        setSession(null);
        setSignup(true);
        setError('');
      },
      onInactive: () => {
        setSession(null);
        setInactive(true);
      },
      onLogout: logout,
      onExpired: () => {
        setSession(null);
        setError('Please sign in again. Your session has ended.');
      },
      onPreview: (user) => {
        if (session.mode === 'demo') setSession({ mode: 'demo', user });
      },
    });
  if (
    (pathname === '/' || pathname === '/index.html') &&
    !authResult &&
    !signup &&
    !resetToken &&
    !error &&
    import.meta.env.VITE_PUBLIC_DEMO !== 'true'
  )
    return <PublicLaunch language={language} signupMode={signupMode} />;
  return (
    <AuthScreen language={language} languageHref={otherLanguage + (signup ? '&request=1' : '')}>
      <AuthTabs
        signup={signup}
        language={language}
        onChange={(value) => {
          if (value === signup) return;
          setSignup(value);
          setError('');
        }}
      />
      <section
        className="auth-mode"
        id="auth-mode-panel"
        role="tabpanel"
        aria-labelledby={signup ? 'auth-signup-tab' : 'auth-signin-tab'}
      >
        {signup ? (
          <SignupForm
            request={request}
            google={google}
            mailBusy={mailBusy}
            language={language}
            signupMode={signupMode}
            humanCheck={humanCheck}
            onCreated={(email, result) => {
              setPendingEmail(email);
              setApproval(result.approvalRequired !== false);
              setGreeting(result.greeting);
              setNeedsVerification(false);
              setCreated(true);
              setInactive(true);
              setSignup(false);
            }}
          />
        ) : (
          <div className="auth-content">
            <header className="auth-intro">
              <h2>{text('Welcome back')}</h2>
              <p>{t('Sign in to your workspace.', 'سجّل دخول عَ مساحتك.')}</p>
            </header>
            {(notice || authNotice) && <p role="status">{notice || authNotice}</p>}
            <GoogleSignup available={google} language={language} />
            <form className="auth-form" onSubmit={login}>
              <label className="auth-field">
                <span>{t('Email address', 'الإيميل')}</span>
                <input
                  dir="ltr"
                  type="email"
                  name="email"
                  autoComplete="username"
                  placeholder="you@example.com"
                  required
                  maxLength={254}
                />
              </label>
              <div className="auth-field">
                <div className="auth-field-top">
                  <label htmlFor="signin-password">{t('Password', 'كلمة السرّ')}</label>
                  <button
                    type="button"
                    className="auth-text-button"
                    aria-label={t('Forgot password?', 'نسيت كلمة السرّ؟')}
                    onClick={() => setRecovery('forgot')}
                  >
                    {text('Forgot?')}
                  </button>
                </div>
                <PasswordInput
                  id="signin-password"
                  name="password"
                  autoComplete="current-password"
                  placeholder={t('Enter your password', 'اكتب كلمة السرّ')}
                  required
                  maxLength={128}
                  aria-describedby={error || signupFailure ? 'signin-error' : undefined}
                />
                {(error || signupFailure) && (
                  <AuthError id="signin-error">
                    {error || signupFailure}{' '}
                    {signupFailure && (
                      <a href={'/contact?lang=' + language}>{t('Contact us', 'تواصل معنا')}</a>
                    )}
                  </AuthError>
                )}
              </div>
              <div className="auth-remember">
                <label>
                  <input type="checkbox" name="remember" />
                  {t('Remember this device for 30 days', 'تذكّرني عهالجهاز لـ ٣٠ يوم')}
                </label>
                <small>
                  {t('Use only on a device you trust.', 'استعملها بس عَ جهاز بتوثق فيه.')}
                </small>
              </div>
              <AuthSubmit busy={busy}>
                {busy ? t('Signing in…', 'عم نسجّل دخول…') : t('Sign in', 'سجّل دخول')}
              </AuthSubmit>
            </form>
          </div>
        )}
      </section>
      <AccountAccessHelp language={language} />
      {import.meta.env.VITE_PUBLIC_DEMO === 'true' && !signup && (
        <section className="auth-demo" aria-label={text('Try the demo')}>
          <h2>{text('Try the demo')}</h2>
          <div>
            <button
              className="secondary"
              disabled={busy}
              onClick={() => {
                setError('');
                setSession({ mode: 'demo', user: demoAdmin });
              }}
            >
              <ShieldCheck size={17} aria-hidden="true" />
              {text('Try admin demo')}
            </button>
            <button
              className="secondary"
              disabled={busy}
              onClick={() => {
                setError('');
                setSession({ mode: 'demo', user: demoMember });
              }}
            >
              <CheckSquare size={17} aria-hidden="true" />
              {text('Try Tasks-only demo')}
            </button>
          </div>
          <small>{text('Explore with sample data, no account needed.')}</small>
        </section>
      )}
    </AuthScreen>
  );
}
