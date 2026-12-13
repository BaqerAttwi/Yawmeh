import { planFor } from '../../../../shared/plans.js';
import { companionStatusMessage } from '../../../../shared/companion-status.js';

export const plansEnabled = (env = process.env) => env.PLANS_ENABLED === 'true';

export function aiPlanFor(user, env) {
  const plan = planFor(user);
  const enabled = plansEnabled(env);
  const aiAllowed = !enabled || plan.aiAllowed;
  return {
    plan: plan.plan,
    aiAllowed,
    planExpiresAt: plan.expiresAt,
    plansEnabled: enabled,
    reason: aiAllowed ? null : plan.plan === 'free' ? 'plan_required' : 'assistant_disabled',
  };
}

export function requireAIPlan(env, onDenied) {
  return (req, res, next) => {
    const { reason: code, plan } = aiPlanFor(req.user, env);
    if (!code) return next();
    if (onDenied) return onDenied(req, res, code);
    return res.status(code === 'plan_required' ? 402 : 403).json({
      code,
      plan,
      error: companionStatusMessage(code, req.body?.language),
    });
  };
}
