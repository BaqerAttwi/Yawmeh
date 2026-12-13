import { today } from '../../../../shared/domain.js';
import { planFor } from '../../../../shared/plans.js';
import { plansEnabled } from '../ai/plan-access.js';

export const ownerColumns = {
  last_seen_at: 'DATETIME NULL',
  last_login_at: 'DATETIME NULL',
  login_count: 'BIGINT UNSIGNED NOT NULL DEFAULT 0',
  plan_expires_at: 'DATETIME NULL',
  plan_trial_eligible: 'BOOLEAN NOT NULL DEFAULT FALSE',
};
export async function migrateOwner(db) {
  for (const [column, definition] of Object.entries(ownerColumns)) {
    const [found] = await db.query(
      'SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?',
      ['users', column]
    );
    if (!found.length) await db.query(`ALTER TABLE users ADD COLUMN ${column} ${definition}`);
  }
}

export async function ownerUsage(db, env = process.env) {
  const [[totals]] = await db.query(`SELECT COUNT(*) AS accounts,
  COALESCE(SUM(active=1 AND (role='admin' OR access_expires_at IS NULL OR access_expires_at>UTC_TIMESTAMP())),0) AS enabled,
  COALESCE(SUM(active=1 AND (role='admin' OR access_expires_at IS NULL OR access_expires_at>UTC_TIMESTAMP()) AND last_seen_at>=UTC_TIMESTAMP()-INTERVAL 5 MINUTE),0) AS active_5m,
  COALESCE(SUM(active=1 AND (role='admin' OR access_expires_at IS NULL OR access_expires_at>UTC_TIMESTAMP()) AND last_seen_at>=UTC_TIMESTAMP()-INTERVAL 7 DAY),0) AS active_7d,
  COALESCE(SUM(login_count),0) AS sign_ins FROM users`);
  const [activity] = await db.query(
    'SELECT id,last_seen_at,last_login_at,login_count FROM users ORDER BY id'
  );
  const [[ai]] = await db.query('SELECT requests FROM companion_usage WHERE scope=?', [
    `month:${today(process.env.TIMEZONE || 'Asia/Beirut').slice(0, 7)}`,
  ]);
  const paymentsEnabled = plansEnabled(env);
  if (paymentsEnabled) {
    const [members] = await db.query(
      'SELECT role,payment_status,plan_expires_at FROM users WHERE active=1'
    );
    const now = Date.now();
    const pro = members.map((member) => planFor(member, now)).filter(({ plan }) => plan === 'pro');
    const [[pending]] = await db.query(
      "SELECT COUNT(*) AS count FROM payment_requests WHERE status='pending'"
    );
    Object.assign(totals, {
      pro: pro.length,
      pro_ending: pro.filter(({ daysLeft }) => daysLeft !== null && daysLeft <= 7).length,
      payments_pending: Number(pending.count),
    });
  }
  return {
    mode: 'family',
    paymentsEnabled,
    counts: Object.fromEntries(Object.entries(totals).map(([key, value]) => [key, Number(value)])),
    ai_requests_month: Number(ai?.requests || 0),
    activity: activity.map((row) => ({ ...row, login_count: Number(row.login_count) })),
    generated_at: new Date().toISOString(),
  };
}
