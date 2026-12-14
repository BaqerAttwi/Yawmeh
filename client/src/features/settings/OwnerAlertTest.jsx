import React, { useEffect, useState } from 'react';

const arabic = {
  smtp_missing: 'إعدادات SMTP مش مضافة بعد.',
  smtp_login_refused: 'SMTP رفض تسجيل الدخول. راجع اسم المستخدم والمفتاح.',
  smtp_rejected: 'خدمة الإيميل ما قبلت رسالة التجربة.',
  smtp_failed: 'ما قدرنا نبعت الإيميل. راجع إعدادات SMTP وسجلّ السيرفر.',
  disabled: 'تنبيهات صاحب الحساب مطفّية.',
  limited: 'وصلت لحدّ إيميلات التنبيه لليوم.',
  throttled: 'انطر شوي قبل ما تبعت تنبيه تجربة تاني.',
  test_rate: 'انطر دقيقة قبل ما تبعت تنبيه تجربة تاني.',
};

export function OwnerAlertTest({ api, language }) {
  const ar = language === 'ar';
  const [busy, setBusy] = useState(false),
    [status, setStatus] = useState(null);
  const [mail, setMail] = useState(null);
  useEffect(() => {
    let active = true;
    api('/admin/alerts/mail')
      .then((value) => {
        if (active) setMail(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [api]);
  const time = new Intl.DateTimeFormat(ar ? 'ar-LB' : 'en', {
    timeZone: 'Asia/Beirut',
    hour: 'numeric',
    minute: '2-digit',
  });
  const errorLabels = {
    quota_full: ar ? 'وصلنا لحدّ الإيميلات' : 'quota full',
    smtp_login_refused: ar ? 'رفض تسجيل الدخول' : 'SMTP login refused',
    delivery_failed: ar ? 'تعذّر الإرسال' : 'delivery failed',
  };
  async function send() {
    setBusy(true);
    setStatus(null);
    try {
      await api('/admin/alerts/test', 'POST', {});
      setStatus({ text: ar ? 'انبعت.' : 'Sent.' });
    } catch (error) {
      setStatus({
        error: true,
        text: ar
          ? arabic[error.code] || 'ما قدرنا نبعت تنبيه التجربة. راجع سجلّ السيرفر.'
          : error.message,
      });
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card">
      <header className="card-heading">
        <h3>{ar ? 'تنبيهات صاحب الحساب' : 'Owner alerts'}</h3>
      </header>
      <div className="settings-form">
        {mail && (
          <>
            <p>
              {ar ? 'إيميلات اليوم' : 'Emails today'} {mail.sent}
              {mail.limit !== null && (ar ? ` من ${mail.limit}` : ` of ${mail.limit}`)}
              {ar
                ? ` (بيتجدّد الحدّ الساعة ${time.format(new Date(mail.resetsAt))} بتوقيت بيروت)`
                : ` (resets ${time.format(new Date(mail.resetsAt))} Beirut)`}
            </p>
            {mail.lastErrorAt && (
              <p>
                {ar ? 'آخر مشكلة بالإيميل' : 'Last email problem'} ·{' '}
                {errorLabels[mail.lastErrorCode]} · {time.format(new Date(mail.lastErrorAt))}
              </p>
            )}
            <p>
              {ar ? 'حسابات ناطرة إيميل التأكيد' : 'Accounts waiting for a verification email'} ·{' '}
              {mail.pending}
            </p>
          </>
        )}
        <button type="button" className="secondary" disabled={busy} onClick={send}>
          {busy ? (ar ? 'عم نبعته…' : 'Sending…') : ar ? 'ابعث تنبيه تجربة' : 'Send test alert'}
        </button>
        {status && <p role={status.error ? 'alert' : 'status'}>{status.text}</p>}
      </div>
    </section>
  );
}
