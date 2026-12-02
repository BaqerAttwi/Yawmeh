import { SignupForm, GoogleSignup, InactiveAccount, authText } from './SignupForm.jsx';
import { LegalLinks, PublicLaunch, usePublicLanguage } from './PublicLaunch.jsx';
import { PasswordInput } from './PasswordInput.jsx';
import { WorkspaceLoading } from './WorkspaceLoading.jsx';
import { PasswordForm } from './PasswordForm.jsx';
import React, { useEffect, useState } from 'react';
import { ArrowRight, LockKeyhole, ShieldCheck, CheckSquare } from 'lucide-react';
import { request } from '../../lib/request.js';
import { rememberOfflineAccount } from '../../lib/offline-entries.js';
import { clearAccountDevice } from '../../lib/account-device.js';
import { APP_ACCESS } from '../../../../shared/access.js';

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

function AccountAccessHelp() {
  return (
    <details className="invite-note">
      <summary>Account help / مساعدة بالحساب</summary>
      <ol lang="en">
        <li>
          Create an account, open the verification email, and wait for the workspace owner to
          activate access if prompted.
        </li>
        <li>
          Sign in with the same email you used to register. Use Google when it’s offered for your
          account.
        </li>
        <li>
          If you’ve forgotten your password, choose Forgot password and follow the link in your
          email.
        </li>
      </ol>
      <ol lang="ar" dir="rtl">
        <li>اعمل حساب، افتح إيميل التحقّق، وانطر تفعيل المسؤول إذا مطلوب.</li>
        <li>سجّل دخول بنفس الإيميل اللي سجّلت فيه. استعمل Google إذا الخيار متاح إلك.</li>
        <li>إذا نسيت كلمة السرّ، كبس «نسيت كلمة السرّ» واتّبع الرابط بالإيميل.</li>
      </ol>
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
  const [signup, setSignup] = useState(
      () => new URLSearchParams(location.search).get('request') === '1'
    ),
    [inactive, setInactive] = useState(
      ['inactive', 'verified', 'verification_failed'].includes(authResult)
    ),
    [created, setCreated] = useState(false),
    [pendingEmail, setPendingEmail] = useState(''),
    [google, setGoogle] = useState(googleSignin === 'true');
  const [approval, setApproval] = useState(true),
    [greeting, setGreeting] = useState(null);
  const [signupMode, setSignupMode] = useState('approval');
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
  const [recovery, setRecovery] = useState(resetToken ? 'reset' : null),
    [notice, setNotice] = useState('');
  const pathname = location.pathname.toLowerCase().replace(/\/$/, '') || '/';
  const legal = ['/privacy', '/terms'].includes(pathname);
  const [restoreSession] = useState(
    () => !legal && checkSession !== 'false' && !resetToken && !inactive && !verificationToken
  );
  const [session, setSession] = useState(null),
    [loading, setLoading] = useState(restoreSession),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(
      authResult === 'google_existing_account'
        ? 'This email already has an account. Sign in with your password or use Forgot password.'
        : authResult?.startsWith('google_')
          ? 'Google sign-in could not be completed. Try again or use email.'
          : ''
    );
  const language = usePublicLanguage(!session);
  const t = authText(language);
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
        if (active && failure.code === 'ACCOUNT_INACTIVE') setInactive(true);
        else if (active && failure.status !== 401) setError(failure.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [restoreSession, hasSessionCookie, prepareWorkspace]);
  useEffect(() => {
    if (loading || session || inactive || recovery || legal) return;
    let active = true;
    request('/auth/options')
      .then((value) => {
        if (active) {
          setGoogle(value.google);
          setSignupMode(value.signupMode || 'approval');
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
          if (active && e.code === 'ACCOUNT_INACTIVE') {
            setSession(null);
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
    try {
      await request('/auth/login', 'POST', credentials);
      setLoading(true);
      const dataRequest = request('/data');
      prepareWorkspace();
      const data = await dataRequest;
      if (location.pathname === '/sign-in') history.replaceState(null, '', '/');
      setSession({ user: data.user, data, mode: 'live' });
    } catch (e) {
      if (e.code === 'ACCOUNT_INACTIVE') {
        setPendingEmail(credentials.email);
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
        language={language}
        onBack={() => {
          setInactive(false);
          setCreated(false);
          setSignup(false);
          setError('');
          if (location.pathname === '/') history.replaceState(null, '', '/sign-in');
        }}
      />
    );
  if (recovery)
    return (
      <div className="login-page login-recovery">
        <section className="login-panel">
          <div className="login-form-wrap">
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
          </div>
        </section>
      </div>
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
    <div className="login-page">
      <section className="login-story">
        <a className="brand" aria-label={t('Yawmeh', 'يومِه')} href={'/?lang=' + language}>
          <img
            className="brand-logo"
            width="60"
            height="65"
            src="/branding/yawmeh-logo-128.webp"
            alt=""
            decoding="async"
          />
          <span className="brand-name">{t('Yawmeh', 'يومِه')}</span>
        </a>
        <div className="login-story-body">
          <h1>{t('Money and tasks', 'المصاري والمهمّات')}</h1>
          <p>
            {t(
              'Track transactions, budgets, savings, and tasks.',
              'تابع حركاتك وميزانيّاتك وتوفيرك ومهمّاتك.'
            )}
          </p>
          {import.meta.env.VITE_PUBLIC_DEMO === 'true' && !signup && (
            <section className="login-demo" aria-label="Try the demo">
              <h2>Try the demo</h2>
              <div className="demo-login-options">
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => {
                    setError('');
                    setSession({ mode: 'demo', user: demoAdmin });
                  }}
                >
                  <ShieldCheck size={17} />
                  Try admin demo
                </button>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    setError('');
                    setSession({ mode: 'demo', user: demoMember });
                  }}
                >
                  <CheckSquare size={17} />
                  Try Tasks-only demo
                </button>
              </div>
              <small className="demo-explainer">Explore with sample data, no account needed.</small>
            </section>
          )}
        </div>
        <span className="login-footer">
          <ShieldCheck size={15} />
          {t('Your own account. Your own records.', 'حسابك إلك وسجلّاتك إلك.')}
        </span>
      </section>
      <section className="login-panel">
        <div className="login-form-wrap">
          <span className="login-lock">
            <LockKeyhole size={23} />
          </span>
          {signup ? (
            <SignupForm
              request={request}
              google={google}
              language={language}
              signupMode={signupMode}
              onCreated={(email, result) => {
                setPendingEmail(email);
                setApproval(result.approvalRequired !== false);
                setGreeting(result.greeting);
                setCreated(true);
                setInactive(true);
                setSignup(false);
              }}
              onBack={() => setSignup(false)}
            />
          ) : (
            <>
              <h2>{t('Welcome back.', 'أهلا فيك من جديد')}</h2>
              <p>{t('Sign in to your workspace.', 'سجّل دخول عَ مساحتك.')}</p>
              {(notice || authNotice) && <p role="status">{notice || authNotice}</p>}
              <GoogleSignup available={google} language={language} />
              <form onSubmit={login}>
                <label className="field">
                  <span>{t('Email address', 'الإيميل')}</span>
                  <input
                    type="email"
                    name="email"
                    autoComplete="username"
                    placeholder="you@example.com"
                    required
                    maxLength={254}
                  />
                </label>
                <label className="field">
                  <span>{t('Password', 'كلمة السرّ')}</span>
                  <PasswordInput
                    name="password"
                    autoComplete="current-password"
                    placeholder={t('Enter your password', 'اكتب كلمة السرّ')}
                    required
                    maxLength={128}
                  />
                </label>
                <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 16 }}>
                  <input type="checkbox" name="remember" />
                  {t('Remember this device for 30 days', 'تذكّرني عهالجهاز لـ ٣٠ يوم')}
                </label>
                <small>
                  {t('Use only on a device you trust.', 'استعملها بس عَ جهاز بتوثق فيه.')}
                </small>
                {error && (
                  <div className="error" role="alert">
                    {error}
                  </div>
                )}
                <button className="primary login-submit" disabled={busy}>
                  {busy ? t('Signing in…', 'عم نسجّل دخول…') : t('Sign in', 'سجّل دخول')}
                  <ArrowRight size={17} />
                </button>
              </form>
              <div className="login-links">
                <button type="button" className="text-button" onClick={() => setRecovery('forgot')}>
                  {t('Forgot password?', 'نسيت كلمة السرّ؟')}
                </button>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    setSignup(true);
                    setError('');
                  }}
                >
                  {signupMode === 'open'
                    ? t('Create an account', 'اعمل حساب')
                    : t('Request access', 'اطلب دخول')}
                </button>
              </div>
            </>
          )}
          <AccountAccessHelp />
          <div className="login-public-links">
            <a
              href={
                '/sign-in?lang=' + (language === 'ar' ? 'en' : 'ar') + (signup ? '&request=1' : '')
              }
            >
              {t('العربيّة', 'English')}
            </a>
            {!signup && <LegalLinks language={language} />}
          </div>
        </div>
      </section>
    </div>
  );
}
