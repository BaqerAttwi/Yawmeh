import { today } from '../../../../shared/local-date.js';
import { addDays } from '../../../../shared/planner.js';
import { OWNER_EMAIL } from '../../../../shared/account-access.js';
import { bilingualMail, deliverLaunchMail } from '../reminders/launch-mail.js';

export const signupActivitySQL = `CREATE TABLE IF NOT EXISTS signup_activity (
 bucket DATETIME NOT NULL,
 reason ENUM('success','blocked','bot','device','ip','disposable','honeypot') NOT NULL,
 attempts INT UNSIGNED NOT NULL DEFAULT 0,
 alerted BOOLEAN NOT NULL DEFAULT FALSE,
 PRIMARY KEY (bucket,reason)
) ENGINE=InnoDB`;

export function localDayStart(day, zone) {
  const date = Date.parse(day + 'T00:00:00Z');
  const calendar = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  let before = date / 60000 - 24 * 60,
    after = date / 60000 + 24 * 60;
  while (after - before > 1) {
    const mid = Math.floor((after + before) / 2);
    if (calendar.format(mid * 60000) < day) before = mid;
    else after = mid;
  }
  return new Date(after * 60000).toISOString().slice(0, 19).replace('T', ' ');
}

const hourBucket = (now = new Date()) =>
  now.toISOString().slice(0, 13).replace('T', ' ') + ':00:00';
const defaultBlockedAlert = 200;

export async function recordSignupActivity(
  db,
  reason,
  { env = process.env, now = new Date(), send = deliverLaunchMail } = {}
) {
  const bucket = hourBucket(now);
  const success = reason === 'success';
  await db.query(
    `INSERT INTO signup_activity (bucket,reason,attempts) VALUES ${success ? '(?,?,1)' : "(?,?,1),(?,'blocked',1)"} ON DUPLICATE KEY UPDATE attempts=attempts+1`,
    success ? [bucket, reason] : [bucket, reason, bucket]
  );
  if (!env.SMTP_HOST || !env.SMTP_FROM) return;
  const [[settings]] = success
    ? [[]]
    : await db.query('SELECT signup_blocked_alert FROM launch_settings WHERE id=1');
  const threshold = success ? 50 : (settings?.signup_blocked_alert ?? defaultBlockedAlert);
  const [claim] = await db.query(
    'UPDATE signup_activity SET alerted=TRUE WHERE bucket=? AND reason=? AND attempts>? AND alerted=FALSE',
    [bucket, success ? 'success' : 'blocked', threshold]
  );
  if (!claim.affectedRows) return;
  const [[owner]] = await db.query(
    "SELECT email FROM users WHERE role='admin' ORDER BY id LIMIT 1"
  );
  await send(
    env.OWNER_EMAIL || owner?.email || OWNER_EMAIL,
    bilingualMail({
      origin: env.APP_ORIGIN,
      subject: success
        ? 'Yawmeh signup milestone / دفعة تسجيلات بيومِه'
        : 'Yawmeh signup alert / تنبيه تسجيلات بيومِه',
      en: success
        ? 'More than 50 accounts signed up this hour. Signup mode has not changed.'
        : `More than ${threshold} signup attempts were blocked this hour. Review the owner dashboard.`,
      ar: success
        ? 'أكتر من ٥٠ حساب تسجّلوا بهالساعة. إعدادات التسجيل ما تغيّرت.'
        : `توقّفت أكتر من ${threshold} محاولة تسجيل بهالساعة. راجع لوحة الإدارة.`,
      link: env.APP_ORIGIN && new URL('/#view=users', env.APP_ORIGIN).href,
    }),
    env
  );
}

export async function signupOverview(
  db,
  now = new Date(),
  zone = process.env.TIMEZONE || 'Asia/Beirut'
) {
  const day = today(zone, now);
  const week = addDays(day, -((new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7));
  const start = localDayStart(day, zone);
  const [rows] = await db.query(
    'SELECT reason,SUM(IF(bucket>=?,attempts,0)) AS today,SUM(attempts) AS week,SUM(IF(bucket=?,attempts,0)) AS hour FROM signup_activity WHERE bucket>=? GROUP BY reason',
    [start, hourBucket(now), localDayStart(week, zone)]
  );
  const counts = Object.fromEntries(rows.map((row) => [row.reason, row]));
  const [[settings]] = await db.query(
    'SELECT signup_mode,signup_blocked_alert FROM launch_settings WHERE id=1'
  );
  const [suspicious] =
    await db.query(`SELECT DISTINCT u.id,u.name,u.email,g.kind FROM signup_guard g
    JOIN (SELECT kind,key_hash FROM signup_guard WHERE created_at>UTC_TIMESTAMP()-INTERVAL 7 DAY GROUP BY kind,key_hash HAVING COUNT(DISTINCT user_id)>=3) linked ON linked.kind=g.kind AND linked.key_hash=g.key_hash
    JOIN users u ON u.id=g.user_id WHERE g.created_at>UTC_TIMESTAMP()-INTERVAL 7 DAY AND u.role='user' ORDER BY u.id DESC,g.kind LIMIT 100`);
  const blockedHour = Number(counts.blocked?.hour ?? 0);
  return {
    signupMode: settings?.signup_mode ?? 'approval',
    today: Number(counts.success?.today ?? 0),
    week: Number(counts.success?.week ?? 0),
    blockedToday: Object.fromEntries(
      ['bot', 'device', 'ip', 'disposable', 'honeypot'].map((reason) => [
        reason,
        Number(counts[reason]?.today ?? 0),
      ])
    ),
    blockedHour,
    attack: blockedHour > (settings?.signup_blocked_alert ?? defaultBlockedAlert),
    suspicious,
  };
}

export async function trackSignup(store, reason, env) {
  try {
    await store.recordSignup?.(reason, env);
  } catch {
    console.warn('Signup activity could not be recorded.');
  }
}
