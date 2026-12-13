import React, { useEffect, useState } from 'react';
import { paymentLengthText, paymentMethodText, paymentMoney } from '../plans/PaymentForm.jsx';

export function PaymentInbox({ api, language, onUpdated }) {
  const index = language === 'ar' ? 1 : 0;
  const t = (en, ar) => (index ? ar : en);
  const [rows, setRows] = useState(null);
  const [working, setWorking] = useState(null);
  const [error, setError] = useState(false);
  async function refresh() {
    setError(false);
    try {
      setRows((await api('/admin/payment-requests')).requests);
    } catch {
      setError(true);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);

  async function decide(id, status) {
    if (working !== null) return;
    setWorking(id);
    setError(false);
    try {
      await api('/admin/payment-requests/' + id, 'PATCH', { status });
      setRows((previous) => previous.filter((entry) => entry.id !== id));
      await onUpdated();
    } catch {
      setError(true);
    } finally {
      setWorking(null);
    }
  }

  return (
    <section
      className="card plan-card"
      aria-label={t('Pending payment requests', 'طلبات الدفع الناطرة')}
    >
      <h3>{t('Pending payment requests', 'طلبات الدفع الناطرة')}</h3>
      <button type="button" className="secondary" disabled={working !== null} onClick={refresh}>
        {t('Refresh requests', 'حدّث الطلبات')}
      </button>
      {rows?.length === 0 && <p>{t('No pending payments.', 'ما في دفعات ناطرة.')}</p>}
      {rows?.map((row) => (
        <article className="plan-payment-row" key={row.id}>
          <strong dir="auto">{row.name}</strong> · <bdi>{row.email}</bdi>
          <p>
            {paymentLengthText[row.plan_length][index]} · {paymentMethodText[row.method][index]} ·{' '}
            <bdi dir="ltr">{paymentMoney(row.amount_usd, language)}</bdi>
          </p>
          <p>
            {t('Reference', 'المرجع')} · <bdi>{row.reference}</bdi>
          </p>
          {row.note && <p dir="auto">{row.note}</p>}
          <div className="button-row">
            <button
              type="button"
              className="primary"
              disabled={working !== null}
              onClick={() => decide(row.id, 'approved')}
            >
              {t('Approve', 'وافق')}
            </button>
            <button
              type="button"
              className="secondary"
              disabled={working !== null}
              onClick={() => decide(row.id, 'rejected')}
            >
              {t('Reject', 'ارفض')}
            </button>
          </div>
        </article>
      ))}
      {error && (
        <p role="alert">
          {t(
            'Couldn’t update payment requests. Refresh and try again.',
            'ما قدرنا نحدّث طلبات الدفع. حدّث وجرّب من جديد.'
          )}
        </p>
      )}
    </section>
  );
}
