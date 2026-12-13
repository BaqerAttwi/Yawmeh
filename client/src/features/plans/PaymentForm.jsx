import React, { useEffect, useState } from 'react';
import { request } from '../../lib/request.js';
import { whatsAppContact } from '../help/contact-text.js';

export const paymentMethodText = {
  whish: ['Whish', 'Whish'],
  omt: ['OMT', 'OMT'],
  cash: ['Cash', 'كاش'],
  other: ['Other', 'طريقة تانية'],
};
export const paymentLengthText = { month: ['One month', 'شهر'], year: ['One year', 'سنة'] };
const statusText = {
  pending: ['In review', 'قيد المراجعة'],
  approved: ['Approved', 'مقبول'],
  rejected: ['Rejected', 'مرفوض'],
};
const path = '/plans/payment-requests';
export const paymentMoney = (amount, language) =>
  new Intl.NumberFormat(language === 'ar' ? 'ar-LB' : 'en', {
    style: 'currency',
    currency: 'USD',
  }).format(Number(amount));

export function PaymentForm({ language }) {
  const index = language === 'ar' ? 1 : 0;
  const t = (en, ar) => (index ? ar : en);
  const [config, setConfig] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    request(path, 'GET', undefined, { signal: controller.signal })
      .then(setConfig)
      .catch(() => {
        if (!controller.signal.aborted) setError('load');
      });
    return () => controller.abort();
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    setBusy(true);
    setError(null);
    setSent(false);
    try {
      await request(path, 'POST', Object.fromEntries(new FormData(form)));
      form.reset();
      setSent(true);
      const latest = await request(path).catch(() => null);
      if (latest) setConfig(latest);
    } catch (failure) {
      setError(failure.status === 429 ? 'limit' : 'submit');
    } finally {
      setBusy(false);
    }
  }

  if (!config)
    return (
      <p role="status">
        {error
          ? t(
              'Payment details are unavailable. Close this sheet and try again.',
              'تفاصيل الدفع مش متاحة. سكّر هالنافذة وجرّب من جديد.'
            )
          : t('Loading payment details…', 'عم نحمّل تفاصيل الدفع…')}
      </p>
    );
  const lengths = Object.entries(config.prices).filter(([, amount]) => amount);
  const link = whatsAppContact(
    t('I paid for Yawmeh Pro, reference ', 'دفعت لـ يومِه Pro، المرجع ') + config.referenceCode,
    config.whatsappNumber || undefined
  );
  return (
    <section className="plan-payment">
      {config.whishNumber && (
        <p>
          {t('Whish number', 'رقم Whish')} · <bdi dir="ltr">{config.whishNumber}</bdi>
        </p>
      )}
      <p>
        {t('Put this code in your transfer note', 'حطّ هالرمز بملاحظة التحويل')} ·{' '}
        <bdi dir="ltr">
          <strong>{config.referenceCode}</strong>
        </bdi>
      </p>
      {(config.note[language] || config.note.en) && (
        <p dir="auto">{config.note[language] || config.note.en}</p>
      )}
      {link && (
        <p>
          <a className="secondary" href={link.href} target="_blank" rel="noopener noreferrer">
            {t('Send reference on WhatsApp', 'ابعت المرجع عَ واتساب')}
          </a>
        </p>
      )}
      {!lengths.length ? (
        <p>
          {t(
            'Prices are not set yet. Contact the owner before paying.',
            'الأسعار بعدها مش محدّدة. احكي مع صاحب التطبيق قبل ما تدفع.'
          )}
        </p>
      ) : (
        <form className="plan-payment-fields" onSubmit={submit}>
          <h3>{t('I paid', 'دفعت')}</h3>
          <label className="field">
            <span>{t('Plan length', 'مدّة الخطّة')}</span>
            <select name="plan_length">
              {lengths.map(([length, amount]) => (
                <option key={length} value={length}>
                  {paymentLengthText[length][index]} · {paymentMoney(amount, language)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{t('Payment method', 'طريقة الدفع')}</span>
            <select name="method">
              {Object.entries(paymentMethodText).map(([method, label]) => (
                <option key={method} value={method}>
                  {label[index]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{t('Payment reference', 'مرجع الدفعة')}</span>
            <input name="reference" required maxLength={120} dir="auto" />
          </label>
          <label className="field">
            <span>{t('Note (optional)', 'ملاحظة (اختياريّة)')}</span>
            <textarea name="note" maxLength={500} rows={2} dir="auto" />
          </label>
          <button type="submit" className="primary" disabled={busy}>
            {busy ? t('Sending…', 'عم نبعت…') : t('Send payment request', 'ابعت طلب تفعيل الخطة')}
          </button>
        </form>
      )}
      {error && (
        <p role="alert">
          {error === 'limit'
            ? t('You’ve sent too many requests. Try again tomorrow.', 'بعت كتير طلبات. جرّب بكرا.')
            : t(
                'Couldn’t send the payment request. Try again.',
                'ما قدرنا نبعت طلب الدفع. جرّب من جديد.'
              )}
        </p>
      )}
      {sent && (
        <p role="status">
          {t('Payment request sent for owner review.', 'انبعت طلب الدفع لصاحب التطبيق ليراجعه.')}
        </p>
      )}
      {config.requests.length > 0 && (
        <section>
          <h3>{t('Your payment requests', 'طلبات الدفع تبعك')}</h3>
          <ul>
            {config.requests.map((item) => (
              <li key={item.id}>
                <bdi>{item.reference}</bdi> ·{' '}
                <bdi dir="ltr">{paymentMoney(item.amount_usd, language)}</bdi> ·{' '}
                {statusText[item.status][index]}
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}
