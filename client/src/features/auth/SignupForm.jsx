import React, { useState } from 'react';
import { PasswordInput } from './PasswordInput.jsx';
import { LegalLinks } from './PublicLaunch.jsx';

export const authText = (language) => (en, ar) => (language === 'ar' ? ar : en);
export function InactiveAccount({
  onBack,
  created = false,
  verified = false,
  failed = false,
  approval = true,
  greeting,
  request,
  email = '',
  language = 'en',
}) {
  const t = authText(language);
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  async function resend(event) {
    event.preventDefault();
    setBusy(true);
    try {
      await request(
        '/auth/resend-verification',
        'POST',
        Object.fromEntries(new FormData(event.currentTarget))
      );
      setMessage(
        t(
          'If this account needs verification, check your inbox and spam folder.',
          'إذا حسابك بحاجة تأكيد، تفقّد بريدك والإيميلات المزعجة.'
        )
      );
    } catch (error) {
      setMessage(
        error.status === 429
          ? t('Too many requests. Try again later.', 'في طلبات كتير. جرّب بعدين.')
          : t('We couldn’t send the email. Try again.', 'ما قدرنا نبعت الإيميل. جرّب مرّة تانية.')
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="account-pending">
      <img src="/branding/yawmeh-logo-128.webp" width="80" height="80" alt="" decoding="async" />
      <h1>
        {created && !approval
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
                'Your account was created, but the verification email couldn’t be sent. Try resending it below.',
                'انعمل حسابك بس ما قدرنا نبعت إيميل التأكيد. جرّب تطلبه من جديد من تحت.'
              )}
        </p>
      )}
      {approval && (
        <p>{t('We’ll email you when your account is ready.', 'منبعتلك إيميل بس يجهز حسابك.')}</p>
      )}
      {!verified && request && (
        <details open={created || failed}>
          <summary>{t('Need a verification email?', 'بدّك إيميل تأكيد؟')}</summary>
          <form onSubmit={resend}>
            <label className="field">
              <span>{t('Email address', 'الإيميل')}</span>
              <input name="email" type="email" defaultValue={email} required maxLength={254} />
            </label>
            <button className="secondary" disabled={busy}>
              {busy
                ? t('Sending…', 'عم نبعته…')
                : t('Resend verification email', 'ابعث إيميل التأكيد من جديد')}
            </button>
          </form>
          {message && <p role="status">{message}</p>}
        </details>
      )}
      <button type="button" className="secondary" onClick={onBack}>
        {t('Back to sign in', 'ارجع لتسجيل الدخول')}
      </button>
    </main>
  );
}
export function GoogleSignup({ available, language = 'en' }) {
  if (!available) return null;
  return (
    <a className="google-signup secondary" href="/api/auth/google">
      {authText(language)('Continue with Google', 'كمّل مع Google')}
    </a>
  );
}
export function SignupForm({
  request,
  onCreated,
  onBack,
  google,
  language = 'en',
  signupMode = 'approval',
}) {
  const t = authText(language);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    const input = Object.fromEntries(new FormData(event.currentTarget));
    setError('');
    if (input.password !== input.confirm) {
      setError(t('Passwords do not match.', 'كلمتَي السرّ مش نفس الشي.'));
      return;
    }
    delete input.confirm;
    setBusy(true);
    try {
      const result = await request('/auth/signup', 'POST', input);
      onCreated(input.email, result);
    } catch (failure) {
      setError(
        language === 'ar'
          ? failure.status === 409
            ? 'هالإيميل عنده حساب. سجّل دخول أو غيّر كلمة السرّ.'
            : failure.status === 429
              ? 'في طلبات كتير. جرّب بعدين.'
              : failure.status === 503
                ? failure.message
                : 'ما قدرنا نعمل الحساب. تأكّد من المعلومات وجرّب من جديد.'
          : failure.message
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="signup-panel">
      <h2>{t('Create your account', 'اعمل حسابك')}</h2>
      <p>
        {signupMode === 'open'
          ? t('Verify your email to open your workspace.', 'أكّد إيميلك لتفتح مساحتك.')
          : t(
              'Yawmeh is in early access. After you verify your email, we’ll review your request and email you when your account is ready.',
              'يومِه بعده بمرحلة الدخول المبكر. بس تأكّد إيميلك، منراجع طلبك ومنبعتلك إيميل بس يجهز حسابك.'
            )}
      </p>
      <GoogleSignup available={google} language={language} />
      <form onSubmit={submit}>
        <label className="field">
          <span>{t('Full name', 'الاسم الكامل')}</span>
          <input name="name" autoComplete="name" required maxLength={100} />
        </label>
        <label className="field">
          <span>{t('Email address', 'الإيميل')}</span>
          <input type="email" name="email" autoComplete="email" required maxLength={254} />
        </label>
        <label className="field">
          <span>{t('Password', 'كلمة السرّ')}</span>
          <PasswordInput
            name="password"
            required
            minLength={8}
            maxLength={24}
            autoComplete="new-password"
          />
        </label>
        <label className="field">
          <span>{t('Confirm password', 'أكّد كلمة السرّ')}</span>
          <PasswordInput
            name="confirm"
            required
            minLength={8}
            maxLength={24}
            autoComplete="new-password"
          />
        </label>
        <small>{t('Use 8–24 characters.', 'استعمل بين ٨ و٢٤ حرف أو رمز.')}</small>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy}>
          {busy ? t('Creating account…', 'عم نعمل الحساب…') : t('Create account', 'اعمل حساب')}
        </button>
      </form>
      <button type="button" className="text-button" onClick={onBack}>
        {t('Already have an account? Sign in', 'عندك حساب؟ سجّل دخول')}
      </button>
      <LegalLinks language={language} />
    </section>
  );
}
