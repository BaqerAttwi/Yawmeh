import { pool } from '../../database/connection.js';

export const mailUsageSQL = `CREATE TABLE IF NOT EXISTS mail_usage (
  day DATE PRIMARY KEY, sent INT UNSIGNED NOT NULL DEFAULT 0, failed INT UNSIGNED NOT NULL DEFAULT 0,
  consecutive_failures INT UNSIGNED NOT NULL DEFAULT 0, quota_full_until DATETIME NULL,
  last_error_code VARCHAR(32) NULL, last_error_at DATETIME NULL, normal_logged BOOLEAN NOT NULL DEFAULT FALSE
) ENGINE=InnoDB`;

export function mailDailyLimit(env = process.env) {
  const value = env.MAIL_DAILY_LIMIT?.trim();
  return /^\d+$/.test(value || '') && Number.isSafeInteger(Number(value)) ? Number(value) : null;
}

export async function mailStatus(db = pool, env = process.env) {
  const [[row]] = await db.query(
    'SELECT IF(day=UTC_DATE(),sent,0) AS sent, consecutive_failures, quota_full_until>UTC_TIMESTAMP() AS quota_full FROM mail_usage ORDER BY day DESC LIMIT 1'
  );
  const limit = mailDailyLimit(env);
  const [[lastError]] = await db.query(
    'SELECT last_error_code,last_error_at FROM mail_usage WHERE last_error_at IS NOT NULL ORDER BY day DESC LIMIT 1'
  );
  const sent = Number(row?.sent ?? 0);
  const next = new Date();
  next.setUTCHours(24, 0, 0, 0);
  const busy = Boolean(row?.quota_full) || (limit !== null && sent >= limit);
  return {
    sent,
    limit,
    busy,
    ok: !busy && Number(row?.consecutive_failures ?? 0) < 5,
    resetsAt: next.toISOString(),
    lastErrorCode: lastError?.last_error_code ?? null,
    lastErrorAt: lastError?.last_error_at ? lastError.last_error_at.replace(' ', 'T') + 'Z' : null,
  };
}

export function isProviderQuota(error) {
  const code = Number(error?.responseCode);
  return (
    code === 429 ||
    (code >= 400 &&
      code < 600 &&
      /quota|rate[ _-]?limit/i.test(String(error?.response ?? error?.message ?? '')))
  );
}

export async function sendQuotaMail(
  send,
  { db = pool, env = process.env, priority = 'normal' } = {}
) {
  const cx = await db.getConnection();
  let locked = false;
  try {
    const [[lock]] = await cx.query("SELECT GET_LOCK('daywell_mail_usage', 30) AS acquired");
    if (!lock.acquired) return { status: 'unavailable' };
    locked = true;
    const [[clock]] = await cx.query('SELECT UTC_DATE() AS day');
    const [[previous]] = await cx.query(
      'SELECT consecutive_failures FROM mail_usage WHERE day<? ORDER BY day DESC LIMIT 1',
      [clock.day]
    );
    await cx.query('INSERT IGNORE INTO mail_usage(day,consecutive_failures) VALUES(?,?)', [
      clock.day,
      previous?.consecutive_failures ?? 0,
    ]);
    const [[row]] = await cx.query(
      'SELECT sent, normal_logged, quota_full_until>UTC_TIMESTAMP() AS quota_full FROM mail_usage WHERE day=?',
      [clock.day]
    );
    const limit = mailDailyLimit(env);
    if (row.quota_full || (limit !== null && row.sent >= limit)) return { status: 'quota_full' };
    if (priority === 'normal' && limit !== null && row.sent >= Math.ceil(limit * 0.8)) {
      if (!row.normal_logged) {
        await cx.query('UPDATE mail_usage SET normal_logged=1 WHERE day=?', [clock.day]);
        console.warn('[mail] Normal email paused until the next UTC day.');
      }
      return { status: 'reserved_for_critical' };
    }
    let result;
    try {
      result = await send();
      if (!result?.accepted?.length) throw new Error('Mail not accepted');
    } catch (error) {
      const quota = isProviderQuota(error);
      await cx.query(
        'UPDATE mail_usage SET failed=failed+1, consecutive_failures=consecutive_failures+1, last_error_code=?, last_error_at=UTC_TIMESTAMP(), quota_full_until=IF(?,UTC_DATE()+INTERVAL 1 DAY,quota_full_until) WHERE day=?',
        [
          quota ? 'quota_full' : error?.code === 'EAUTH' ? 'smtp_login_refused' : 'delivery_failed',
          quota,
          clock.day,
        ]
      );
      if (!quota) throw error;
      return { status: 'quota_full' };
    }
    await cx.query('UPDATE mail_usage SET sent=sent+1, consecutive_failures=0 WHERE day=?', [
      clock.day,
    ]);
    return { status: 'sent', result };
  } finally {
    if (locked) await cx.query("SELECT RELEASE_LOCK('daywell_mail_usage')").catch(() => {});
    cx.release();
  }
}
