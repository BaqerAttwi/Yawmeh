import { PasswordInput } from './PasswordInput.jsx';
import { AuthError, AuthSubmit } from './AuthPresentation.jsx';
import React, { useState } from 'react';

export function PasswordForm({
  kind,
  request,
  token,
  onDone,
  onCancel,
  disabled = false,
  language = document.documentElement.lang,
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState('');
  const t = (en, ar) => (language === 'ar' ? ar : en);
  const forgot = kind === 'forgot',
    change = kind === 'change';
  const title = forgot
    ? t('Forgot password?', 'نسيت كلمة السرّ؟')
    : change
      ? t('Change password', 'غيّر كلمة السرّ')
      : t('Choose a new password', 'اختار كلمة سرّ جديدة');
  const submitLabel = busy
    ? t('Please wait…', 'انطر شوي…')
    : forgot
      ? t('Send reset link', 'ابعث رابط التغيير')
      : change
        ? title
        : t('Reset password', 'غيّر كلمة السرّ');
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setError('');
    setMessage('');
    if (!forgot && values.newPassword !== values.confirm) {
      setError(t('New passwords do not match.', 'كلمتَي السرّ الجداد مش نفس الشي.'));
      return;
    }
    delete values.confirm;
    if (token) values.token = token;
    setBusy(true);
    try {
      const result = await request(
        '/auth/' + (forgot ? 'forgot-password' : change ? 'change-password' : 'reset-password'),
        'POST',
        values
      );
      const translated = forgot
        ? 'إذا الحساب موجود، تفقّد إيميلك وإيميلات البريد المزعج.'
        : 'تغيّرت كلمة السرّ. سجّل دخول من جديد.';
      form.reset();
      setMessage(t(result.message, translated));
      if (!forgot) onDone?.(t(result.message, translated));
    } catch (err) {
      setError(
        t(
          err.message,
          err.status === 429
            ? 'في طلبات كتير. جرّب بعدين.'
            : 'ما قدرنا نكمّل الطلب. تأكّد من المعلومات وجرّب من جديد.'
        )
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className={change ? 'settings-form' : 'auth-content auth-form auth-recovery'}
      onSubmit={submit}
    >
      {change ? <h3>{title}</h3> : <h2>{title}</h2>}
      <p>
        {forgot
          ? t(
              'Enter your account email to request a reset link.',
              'اكتب إيميل حسابك لنرسل رابط تغيير كلمة السرّ.'
            )
          : t(
              'Use 8–24 characters. A long, unique passphrase works well. All devices will be signed out.',
              'استعمل بين ٨ و٢٤ حرف أو رمز. اختار عبارة طويلة وما تستعملها بمحلّ تاني. رح ينسكّر الدخول من كلّ الأجهزة.'
            )}
      </p>
      {disabled && (
        <p>
          {t(
            'Passwords can only be changed in a live account.',
            'فيك تغيّر كلمة السرّ بس من حساب فعلي.'
          )}
        </p>
      )}
      {forgot ? (
        <label className="auth-field">
          <span>{t('Account email', 'إيميل الحساب')}</span>
          <input
            dir="ltr"
            required
            type="email"
            name="email"
            autoComplete="email"
            maxLength={254}
            aria-describedby={error ? 'recovery-error' : undefined}
          />
        </label>
      ) : (
        <>
          {change && (
            <label className="field">
              <span>{t('Current password', 'كلمة السرّ الحاليّة')}</span>
              <PasswordInput
                required
                name="currentPassword"
                autoComplete="current-password"
                maxLength={128}
                disabled={disabled}
              />
            </label>
          )}
          <label className={change ? 'field' : 'auth-field'}>
            <span>{t('New password', 'كلمة السرّ الجديدة')}</span>
            <PasswordInput
              required
              name="newPassword"
              autoComplete="new-password"
              minLength={8}
              maxLength={24}
              disabled={disabled}
            />
          </label>
          <label className={change ? 'field' : 'auth-field'}>
            <span>{t('Confirm new password', 'أكّد كلمة السرّ الجديدة')}</span>
            <PasswordInput
              required
              name="confirm"
              autoComplete="new-password"
              minLength={8}
              maxLength={24}
              disabled={disabled}
              aria-describedby={!change && error ? 'recovery-error' : undefined}
            />
          </label>
        </>
      )}
      {error &&
        (change ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : (
          <AuthError id="recovery-error">{error}</AuthError>
        ))}
      {message && <p role="status">{message}</p>}
      {change ? (
        <button className="primary" disabled={busy || disabled}>
          {submitLabel}
        </button>
      ) : (
        <AuthSubmit busy={busy || disabled}>{submitLabel}</AuthSubmit>
      )}
      {onCancel && (
        <button
          type="button"
          className={change ? 'text-button' : 'auth-text-button'}
          onClick={onCancel}
        >
          {t('Back to sign in', 'ارجع لتسجيل الدخول')}
        </button>
      )}
    </form>
  );
}
