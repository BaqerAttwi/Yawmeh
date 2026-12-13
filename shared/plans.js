import { hasAccess } from './access.js';
import { accessExpiry } from './account-access.js';

const dayMs = 86400000;

export function planFor(user, now = Date.now()) {
  const admin = user?.role === 'admin';
  const expiresAt = admin ? null : accessExpiry(user?.plan_expires_at);
  const end = expiresAt ? Date.parse(expiresAt) : null;
  const paid = user?.payment_status === 'paid';
  const pro = admin || (paid && (end === null ? !user?.plan_expires_at : end > now));
  return {
    plan: pro ? 'pro' : 'free',
    aiAllowed: pro && hasAccess(user, 'assistant'),
    expiresAt: paid ? expiresAt : null,
    daysLeft: paid && end !== null ? Math.max(0, Math.ceil((end - now) / dayMs)) : null,
  };
}
