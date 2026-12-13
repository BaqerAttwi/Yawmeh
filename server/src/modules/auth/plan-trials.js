import { plansEnabled } from '../ai/plan-access.js';

function trialDays(env, now = Date.now()) {
  const days = Number(env.PRO_TRIAL_DAYS ?? 0);
  const end = new Date(now + days * 86400000);
  return plansEnabled(env) && Number.isSafeInteger(days) && days > 0 && end.getUTCFullYear() <= 9999
    ? days
    : 0;
}

export function signupPlan({ active, verified }, env = process.env, now = Date.now()) {
  const enabled = plansEnabled(env);
  const ready = active && verified;
  const days = ready ? trialDays(env, now) : 0;
  const expiry = days ? new Date(now + days * 86400000) : null;
  return {
    permissions: enabled ? ['money', 'tasks', 'assistant'] : ['money', 'tasks'],
    payment_status: expiry ? 'paid' : 'unpaid',
    ...(enabled && {
      plan_trial_eligible: !ready,
      plan_expires_at: expiry?.toISOString().slice(0, 19).replace('T', ' ') ?? null,
    }),
  };
}

export async function activateSignupTrial(db, userId, env = process.env) {
  if (!plansEnabled(env)) return;
  const days = trialDays(env);
  await db.query(
    `UPDATE users SET plan_expires_at=IF(? > 0 AND payment_status='unpaid',DATE_ADD(UTC_TIMESTAMP(),INTERVAL ? DAY),plan_expires_at),
       payment_status=IF(? > 0 AND payment_status='unpaid','paid',payment_status),plan_trial_eligible=0
     WHERE id=? AND role='user' AND active=1 AND email_verified=1 AND plan_trial_eligible=1`,
    [days, days, days, userId]
  );
}
