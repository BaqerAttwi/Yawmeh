import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { planFor } from '../../../../shared/plans.js';
import { companionStatusMessage } from '../../../../shared/companion-status.js';
import { hasAccess } from '../../../../shared/access.js';
import { planRequiredEvent, request } from '../../lib/request.js';
import { friendlyDate } from '../../lib/friendly-date.js';
import './plans.css';
import { PaymentForm } from './PaymentForm.jsx';

const PlanContext = createContext({ guardAI: () => true });
export const usePlan = () => useContext(PlanContext);

export function PlanProvider({ user, mode, children }) {
  const [capability, setCapability] = useState(null);
  const [upgrade, setUpgrade] = useState(false);
  const [revision, refresh] = useState(0);
  const live =
    mode === 'live' && (user.plans_enabled || hasAccess(user, 'money') || hasAccess(user, 'tasks'));
  useEffect(() => {
    const open = () => {
      setUpgrade(true);
      refresh((count) => count + 1);
    };
    window.addEventListener(planRequiredEvent, open);
    return () => window.removeEventListener(planRequiredEvent, open);
  }, []);
  useEffect(() => {
    if (!live) return;
    const controller = new AbortController();
    const load = () => {
      request('/companion/ai', 'GET', undefined, { signal: controller.signal })
        .then(setCapability)
        .catch(() => {});
    };
    load();
    window.addEventListener('focus', load);
    window.addEventListener('online', load);
    const interval = setInterval(load, 60000);
    return () => {
      clearInterval(interval);
      controller.abort();
      window.removeEventListener('focus', load);
      window.removeEventListener('online', load);
    };
  }, [live, revision]);
  const current = planFor(
    capability
      ? {
          ...user,
          payment_status: capability.plan === 'pro' || capability.planExpiresAt ? 'paid' : 'unpaid',
          plan_expires_at: capability.planExpiresAt,
        }
      : user
  );
  const proRequired = capability?.plansEnabled && current.plan === 'free';
  function guardAI() {
    if (!proRequired) return true;
    setUpgrade(true);
    return false;
  }
  return (
    <PlanContext.Provider
      value={{
        ...current,
        capability,
        proRequired,
        guardAI,
        upgrade,
        openUpgrade: () => setUpgrade(true),
        closeUpgrade: () => setUpgrade(false),
      }}
    >
      {children}
    </PlanContext.Provider>
  );
}

export function ProBadge() {
  return usePlan().proRequired ? (
    <small className="plan-badge" translate="no">
      Pro
    </small>
  ) : null;
}

const copy = (language) => (en, ar) => (language === 'ar' ? ar : en);

export function PlanCard({ language, current }) {
  const { capability, plan, daysLeft, expiresAt, openUpgrade } = usePlan();
  const t = copy(language);
  if (!capability?.plansEnabled) return null;
  const pro = plan === 'pro';
  const date = expiresAt ? friendlyDate(expiresAt.slice(0, 10), current, language) : '';
  const days = new Intl.NumberFormat(language === 'ar' ? 'ar-LB' : 'en').format(daysLeft ?? 0);
  return (
    <section className="card plan-card" aria-label={t('Your plan', 'خطّتك')}>
      <h3>{t('Your plan', 'خطّتك')}</h3>
      <strong>{pro ? 'Pro' : t('Free', 'مجّاني')}</strong>
      {pro && date && (
        <p>
          {t('Ends on', 'بتخلص بـ')} <bdi>{date}</bdi> ·{' '}
          {t(daysLeft === 1 ? 'One day left' : days + ' days left', 'الأيام الباقية: ' + days)}
        </p>
      )}
      {pro && daysLeft !== null && daysLeft <= 3 && (
        <p role="status">
          {t(
            'Pro ends soon. You can renew whenever you’re ready.',
            'Pro قربت تخلص. فيك تجدّد وقت ما بدّك.'
          )}
        </p>
      )}
      {(!pro || date) && (
        <button className="secondary" type="button" onClick={openUpgrade}>
          {pro ? t('Renew', 'جدّد') : t('Upgrade', 'رقّي خطّتك')}
        </button>
      )}
    </section>
  );
}

export function UpgradeSheet({ language }) {
  const { upgrade, closeUpgrade } = usePlan();
  const dialog = useRef(null);
  const t = copy(language);
  useEffect(() => {
    if (upgrade && !dialog.current.open) dialog.current.showModal();
  }, [upgrade]);
  if (!upgrade) return null;
  return (
    <dialog
      className="upgrade-sheet"
      ref={dialog}
      dir={language === 'ar' ? 'rtl' : 'ltr'}
      aria-labelledby="plan-upgrade-title"
      onClose={closeUpgrade}
    >
      <div className="modal-heading">
        <h2 id="plan-upgrade-title">Yawmeh Pro</h2>
        <button type="button" className="secondary" onClick={closeUpgrade}>
          {t('Close', 'سكّر')}
        </button>
      </div>
      <p>{companionStatusMessage('plan_required', language)}</p>
      <ul>
        <li>
          {t(
            'AI explanations in Reports, Weekly review and Companion',
            'شرح بالذكاء الاصطناعي بالتقارير والمراجعة الأسبوعيّة والرفيق'
          )}
        </li>
        <li>
          {t(
            'Scan receipts and review the items before saving',
            'امسح الإيصالات وراجع الأغراض قبل الحفظ'
          )}
        </li>
        <li>{t('Listen to Companion replies', 'اسمع ردود الرفيق')}</li>
      </ul>
      <p>
        {t(
          'Pay by Whish, OMT or cash and send the owner your payment reference.',
          'ادفع بـ Whish أو OMT أو كاش وابعت مرجع الدفعة لصاحب التطبيق.'
        )}
      </p>
      <PaymentForm language={language} />
    </dialog>
  );
}
