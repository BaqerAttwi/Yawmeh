import React, { useEffect, useState } from 'react';
import { PasswordInput } from './PasswordInput.jsx';
import { AuthError, AuthSubmit } from './AuthPresentation.jsx';
import { workspaceText } from '../../lib/workspace-text.js';
import googleMark from './google-g.png';
import { signupMessage } from '../../../../shared/signup-messages.js';
import { HumanCheck } from './HumanCheck.jsx';

export const authText = (language) => (en, ar) => (language === 'ar' ? ar : en);
export function InactiveAccount({
  onBack,
  created = false,
  verified = false,
  failed = false,
  approval = true,
  greeting,
  humanCheck,
  needsVerification = false,
  request,
  email = '',
  language = 'en',
}) {
  const t = authText(language);
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  const [expanded, setExpanded] = useState(created || failed || needsVerification);
  const [token, setToken] = useState(''),
    [challenge, setChallenge] = useState(0);
  async function resend(event) {
    event.preventDefault();
    setBusy(true);
    try {
      await request('/auth/resend-verification', 'POST', {
        ...Object.fromEntries(new FormData(event.currentTarget)),
        language,
        turnstileToken: token,
      });
      setMessage(
        t(
          'If this account needs verification, check your inbox and spam folder.',
          'إذا حسابك بحاجة تأكيد، تفقّد بريدك والإيميلات المزعجة.'
        )
      );
    } catch (error) {
      setMessage(
        signupMessage(error.code, language) ||
          (error.status === 429
            ? t('Too many requests. Try again later.', 'في طلبات كتير. جرّب بعدين.')
            : t('We couldn’t send the email. Try again.', 'ما قدرنا نبعت الإيميل. جرّب مرّة تانية.'))
      );
    } finally {
      setBusy(false);
      setToken('');
      setChallenge((value) => value + 1);
    }
  }
  return (
    <main className="account-pending">
      <img src="/branding/yawmeh-logo-128.webp" width="80" height="80" alt="" decoding="async" />
      <h1>
        {needsVerification
          ? signupMessage('email_not_verified', language)
          : created && !approval
            ? t('Check your email', 'تفقّد إيميلك')
            : t('You’re on the list', 'إنت عاللائحة')}
      </h1>
      {verified && <p role="status">{t('Your email is verified.', 'تأكّدنا من إيميلك.')}</p>}
      {failed && (
        <p role="alert">
          {t(
            'That verification link expired or was already used. You can request a new one below.',
            'رابط التأكيد خلصت صلاحيّته أو استعملته قبل. فيك تطلب رابط جديد من تحت.'
          )}
        </p>
      )}
      {created && (
        <p>
          {greeting === 'sent'
            ? t(
                'Open the email from Yawmeh and verify your address within 24 hours.',
                'افتح إيميل يومِه وأكّد عنوانك خلال ٢٤ ساعة.'
              )
            : t(
                'Your account is ready, but our email is busy right now. We’ll send your verification link automatically within a few hours. Check your inbox and spam later.',
                'حسابك صار جاهز بس خدمة الإيميل مشغولة هلّق. رح نبعثلك رابط التأكيد تلقائيًا خلال كم ساعة. تفقّد بريدك والإيميلات المزعجة بعدين.'
              )}
        </p>
      )}
      {approval && !needsVerification && (
        <p>{t('We’ll email you when your account is ready.', 'منبعتلك إيميل بس يجهز حسابك.')}</p>
      )}
      {!verified && request && (
        <details open={expanded} onToggle={(event) => setExpanded(event.currentTarget.open)}>
          <summary>{t('Need a verification email?', 'بدّك إيميل تأكيد؟')}</summary>
          <form onSubmit={resend}>
            <label className="field">
              <span>{t('Email address', 'الإيميل')}</span>
              <input name="email" type="email" defaultValue={email} required maxLength={254} />
            </label>
            {humanCheck && expanded && (
              <HumanCheck
                key={challenge}
                action="resend_verification"
                language={language}
                onToken={setToken}
                onFailure={() => setMessage(signupMessage('human_check', language))}
              />
            )}
            <button className="secondary" disabled={busy}>
              {busy
                ? t('Sending…', 'عم نبعته…')
                : needsVerification
                  ? t('Resend link', 'ابعث الرابط من جديد')
                  : t('Resend verification email', 'ابعث إيميل التأكيد من جديد')}
            </button>
          </form>
          {message && <p role="status">{message}</p>}
        </details>
      )}
      <button type="button" className="secondary" onClick={onBack}>
        {t('Back to sign in', 'ارجع لتسجيل الدخول')}
      </button>
      <a href={'/contact?lang=' + language}>{t('Contact us', 'تواصل معنا')}</a>
    </main>
  );
}
export function GoogleSignup({ available, language = 'en', signup = false }) {
  if (!available) return null;
  const t = workspaceText(language);
  return (
    <div className="auth-provider">
      <a className="auth-google" href="/api/auth/google">
        <img src={googleMark} width="20" height="20" alt="" />
        {t(signup ? 'Sign up with Google' : 'Continue with Google')}
      </a>
      <p className="auth-divider">{t('or with email')}</p>
    </div>
  );
}

function passwordStrength(password) {
  if (!password.length) return 0;
  return (
    1 +
    Number(password.length >= 8) +
    Number(password.length >= 12) +
    Number(password.length >= 8 && /\p{L}/u.test(password) && /[^\p{L}\s]/u.test(password))
  );
}

export function SignupForm({
  request,
  onCreated,
  google,
  mailBusy,
  language = 'en',
  signupMode = 'approval',
  humanCheck,
}) {
  useEffect(() => {
    void fetch('/api/auth/signup-device', { credentials: 'same-origin' }).catch(() => {});
  }, []);
  const t = authText(language);
  const text = workspaceText(language);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [errorField, setErrorField] = useState(null);
  const [strength, setStrength] = useState(0);
  const [token, setToken] = useState(''),
    [challenge, setChallenge] = useState(0);
  async function submit(event) {
    event.preventDefault();
    const input = Object.fromEntries(new FormData(event.currentTarget));
    setError('');
    setErrorField(null);
    if (input.password !== input.confirm) {
      setErrorField('confirm');
      setError(t('Passwords do not match.', 'كلمتَي السرّ مش نفس الشي.'));
      return;
    }
    delete input.confirm;
    setBusy(true);
    try {
      const result = await request('/auth/signup', 'POST', {
        ...input,
        language,
        turnstileToken: token,
      });
      onCreated(input.email, result);
    } catch (failure) {
      if (failure.status === 409) setErrorField('email');
      setError(
        signupMessage(failure.code, language) ||
          (language === 'ar'
            ? failure.status === 409
              ? 'هالإيميل عنده حساب. سجّل دخول أو غيّر كلمة السرّ.'
              : failure.status === 429
                ? 'في طلبات كتير. جرّب بعدين.'
                : failure.status === 503
                  ? failure.message
                  : 'ما قدرنا نعمل الحساب. تأكّد من المعلومات وجرّب من جديد.'
            : failure.message)
      );
    } finally {
      setBusy(false);
      setToken('');
      setChallenge((value) => value + 1);
    }
  }
  return (
    <section className="signup-panel auth-content">
      <header className="auth-intro">
        <h2>{text('Start fresh')}</h2>
        <p>{text('Create an account to manage your money and tasks.')}</p>
      </header>
      <GoogleSignup available={google} language={language} signup />
      {google && mailBusy && (
        <p>
          {t(
            'Gmail users: sign up with Google, no verification email needed.',
            'إذا عندك Gmail، سجّل مع Google وما بتحتاج إيميل تأكيد.'
          )}
        </p>
      )}
      <form className="auth-form" onSubmit={submit}>
        <input name="website" type="text" tabIndex={-1} autoComplete="off" hidden />
        <label className="auth-field">
          <span>{t('Full name', 'الاسم الكامل')}</span>
          <input name="name" autoComplete="name" required maxLength={100} />
        </label>
        <label className="auth-field">
          <span>{t('Email address', 'الإيميل')}</span>
          <input
            dir="ltr"
            type="email"
            name="email"
            autoComplete="email"
            required
            maxLength={254}
            aria-invalid={errorField === 'email' || undefined}
            aria-describedby={errorField === 'email' ? 'signup-error' : undefined}
          />
        </label>
        {error && errorField === 'email' && (
          <AuthError id="signup-error">
            {error} <a href={'/contact?lang=' + language}>{t('Contact us', 'تواصل معنا')}</a>
          </AuthError>
        )}
        <label className="auth-field">
          <span>{t('Password', 'كلمة السرّ')}</span>
          <PasswordInput
            name="password"
            required
            minLength={8}
            maxLength={24}
            autoComplete="new-password"
            aria-describedby="signup-password-hint"
            onChange={(event) => setStrength(passwordStrength(event.currentTarget.value))}
          />
        </label>
        <div
          className="auth-strength"
          role="meter"
          aria-label={text('Password strength')}
          aria-valuemin={0}
          aria-valuemax={4}
          aria-valuenow={strength}
        >
          {[1, 2, 3, 4].map((segment) => (
            <span key={segment} data-filled={segment <= strength} />
          ))}
        </div>
        <label className="auth-field">
          <span>{t('Confirm password', 'أكّد كلمة السرّ')}</span>
          <PasswordInput
            name="confirm"
            required
            minLength={8}
            maxLength={24}
            autoComplete="new-password"
            aria-invalid={errorField === 'confirm' || undefined}
            aria-describedby={errorField === 'confirm' ? 'signup-error' : undefined}
          />
        </label>
        {error && errorField !== 'email' && (
          <AuthError id="signup-error">
            {error} <a href={'/contact?lang=' + language}>{t('Contact us', 'تواصل معنا')}</a>
          </AuthError>
        )}
        <small id="signup-password-hint">
          {t('Use 8–24 characters.', 'استعمل بين ٨ و٢٤ حرف أو رمز.')}
        </small>
        <p className="auth-approval">
          {signupMode === 'open'
            ? t('Verify your email to open your workspace.', 'أكّد إيميلك لتفتح مساحتك.')
            : t(
                'Yawmeh is in early access. After you verify your email, we’ll review your request and email you when your account is ready.',
                'يومِه بعده بمرحلة الدخول المبكر. بس تأكّد إيميلك، منراجع طلبك ومنبعتلك إيميل بس يجهز حسابك.'
              )}
        </p>
        {humanCheck && (
          <HumanCheck
            key={challenge}
            action="signup"
            language={language}
            onToken={setToken}
            onFailure={() => setError(signupMessage('human_check', language))}
          />
        )}
        <AuthSubmit busy={busy}>
          {busy ? t('Creating account…', 'عم نعمل الحساب…') : t('Create account', 'اعمل حساب')}
        </AuthSubmit>
      </form>
    </section>
  );
}
