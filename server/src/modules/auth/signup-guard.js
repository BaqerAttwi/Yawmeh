import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { readLaunchSettings } from '../system/launch-settings.js';
import { signupMessage } from '../../../../shared/signup-messages.js';
import { trackSignup } from './signup-activity.js';

export const signupGuardSQL = `CREATE TABLE IF NOT EXISTS signup_guard (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 kind ENUM('ip','device') NOT NULL,
 key_hash CHAR(64) NOT NULL,
 user_id INT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX signup_guard_key (kind,key_hash,created_at),
 INDEX signup_guard_age (created_at),
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB`;

export async function pruneSignupGuard(db) {
  await db.query('DELETE FROM signup_guard WHERE created_at<=UTC_TIMESTAMP()-INTERVAL 30 DAY');
  await db.query('DELETE FROM signup_activity WHERE bucket<=UTC_TIMESTAMP()-INTERVAL 30 DAY');
  await db.query('DELETE FROM oauth_states WHERE expires_at<=UTC_TIMESTAMP()');
}

const developmentSecret = randomBytes(32).toString('hex');
const secretFor = (env) =>
  env.SIGNUP_GUARD_SECRET?.trim() || (env.NODE_ENV === 'production' ? null : developmentSecret);
const hash = (secret, domain, value) =>
  createHmac('sha256', secret).update(`${domain}:${value}`).digest('hex');
const cookieName = 'yw_device';

export function deviceHash(req, res, env = process.env) {
  const secret = secretFor(env);
  if (!secret) return null;
  const token = (req.headers.cookie || '')
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(cookieName + '='))
    ?.slice(cookieName.length + 1);
  const match = token?.match(/^([a-f0-9]{32})\.([a-f0-9]{64})$/);
  if (
    match &&
    timingSafeEqual(
      Buffer.from(match[2], 'hex'),
      Buffer.from(hash(secret, 'cookie', match[1]), 'hex')
    )
  )
    return hash(secret, 'device', match[1]);
  const id = randomBytes(16).toString('hex');
  res.cookie(cookieName, `${id}.${hash(secret, 'cookie', id)}`, {
    httpOnly: true,
    secure: true,
    sameSite: 'strict',
    path: '/',
    maxAge: 180 * 86400000,
  });
  return hash(secret, 'device', id);
}

export function signupError(res, code, language, status) {
  return res
    .status(status)
    .json({ code, error: signupMessage(code, language), contact: '/contact' });
}

export async function publicSignup(store, req, res, user, proof, env = process.env, savedDevice) {
  const secret = secretFor(env);
  if (!store.createPublic) {
    const id = await store.create(user);
    if (proof) await store.issueVerification(id, proof);
    return { id, active: user.active };
  }
  if (!secret) return { blocked: 'signup_unavailable' };
  const device = savedDevice || deviceHash(req, res, env);
  const address = req.ip.replace(/^::ffff:(?=\d+\.)/i, '');
  const result = await store.createPublic(user, proof, {
    device,
    ip: hash(secret, 'ip', address),
  });
  if (result.blocked) {
    const kind = result.blocked === 'signup_device' ? 'device' : 'ip';
    console.warn(`[signup-guard] blocked kind=${kind}`);
    await trackSignup(store, kind, env);
  }
  return result;
}

export async function createGuardedSignup(db, user, proof, keys, insertMember, issueVerification) {
  const cx = await db.getConnection();
  try {
    await cx.beginTransaction();
    // Serialize account creation around one persistent row. Hold the lock only for database writes.
    await cx.query(
      'INSERT INTO launch_settings (id) VALUES (1) ON DUPLICATE KEY UPDATE id=VALUES(id)'
    );
    const settings = await readLaunchSettings(cx, true);
    for (const [kind, period, setting] of [
      ['device', '30 DAY', 'signup_device_limit'],
      ['ip', '1 DAY', 'signup_ip_limit'],
    ]) {
      const [[row]] = await cx.query(
        `SELECT COUNT(*) AS total FROM signup_guard WHERE kind=? AND key_hash=? AND created_at>UTC_TIMESTAMP()-INTERVAL ${period}`,
        [kind, keys[kind]]
      );
      if (Number(row.total) >= settings[setting]) {
        await cx.rollback();
        return { blocked: `signup_${kind}` };
      }
    }
    const active = settings.signup_mode === 'open';
    const id = await insertMember(cx, { ...user, active });
    if (proof) await issueVerification(cx, id, proof);
    await cx.query(
      "INSERT INTO signup_guard(kind,key_hash,user_id,created_at) VALUES ('device',?,?,UTC_TIMESTAMP()),('ip',?,?,UTC_TIMESTAMP())",
      [keys.device, id, keys.ip, id]
    );
    await cx.commit();
    return { id, active };
  } catch (error) {
    await cx.rollback();
    throw error;
  } finally {
    cx.release();
  }
}
