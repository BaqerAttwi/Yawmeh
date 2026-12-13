import { z } from 'zod';

export const signupLimitDefaults = { signup_device_limit: 2, signup_ip_limit: 5 };

export function aiUserDailyLimit(env) {
  const value = String(env.COMPANION_AI_USER_DAILY ?? '').trim();
  return /^\d+$/.test(value) ? Math.min(Number(value), 100) : 5;
}

export const launchSettingsSQL = `CREATE TABLE IF NOT EXISTS launch_settings (
 id TINYINT UNSIGNED PRIMARY KEY,
 signup_mode ENUM('approval','open') NOT NULL DEFAULT 'approval',
 signup_device_limit SMALLINT UNSIGNED NULL,
 signup_ip_limit SMALLINT UNSIGNED NULL,
 signup_blocked_alert SMALLINT UNSIGNED NULL,
 ai_user_daily SMALLINT UNSIGNED NULL,
 chat_daily SMALLINT UNSIGNED NULL,
 receipt_daily SMALLINT UNSIGNED NULL,
 global_daily SMALLINT UNSIGNED NULL
) ENGINE=InnoDB`;

export const launchSettingsSchema = z
  .object({
    signup_mode: z.enum(['approval', 'open']),
    signup_device_limit: z.number().int().min(1).max(100).optional(),
    signup_ip_limit: z.number().int().min(1).max(1000).optional(),
    signup_blocked_alert: z.number().int().min(1).max(50000).optional(),
    ai_user_daily: z.number().int().min(0).max(100).nullable().optional(),
    chat_daily: z.number().int().min(0).max(100).nullable(),
    receipt_daily: z.number().int().min(0).max(100).nullable(),
    global_daily: z.number().int().min(0).max(5000),
  })
  .strict();

export async function readLaunchSettings(db, locked = false) {
  const [[row]] = await db.query(
    'SELECT signup_mode,signup_device_limit,signup_ip_limit,signup_blocked_alert,ai_user_daily,chat_daily,receipt_daily,global_daily FROM launch_settings WHERE id=1' +
      (locked ? ' FOR UPDATE' : '')
  );
  return {
    signup_mode: row?.signup_mode ?? 'approval',
    signup_device_limit: row?.signup_device_limit ?? signupLimitDefaults.signup_device_limit,
    signup_ip_limit: row?.signup_ip_limit ?? signupLimitDefaults.signup_ip_limit,
    signup_blocked_alert: row?.signup_blocked_alert ?? 200,
    ai_user_daily: row?.ai_user_daily ?? null,
    chat_daily: row?.chat_daily ?? null,
    receipt_daily: row?.receipt_daily ?? null,
    global_daily: row?.global_daily ?? null,
  };
}

export async function writeLaunchSettings(db, value) {
  await db.query(
    `INSERT INTO launch_settings (id,signup_mode,chat_daily,receipt_daily,global_daily,ai_user_daily,signup_device_limit,signup_ip_limit,signup_blocked_alert) VALUES (1,?,?,?,?,?,?,?,?)
  ON DUPLICATE KEY UPDATE signup_mode=VALUES(signup_mode),chat_daily=VALUES(chat_daily),receipt_daily=VALUES(receipt_daily),global_daily=VALUES(global_daily),ai_user_daily=IF(?,VALUES(ai_user_daily),ai_user_daily),signup_device_limit=COALESCE(VALUES(signup_device_limit),signup_device_limit),signup_ip_limit=COALESCE(VALUES(signup_ip_limit),signup_ip_limit),signup_blocked_alert=COALESCE(VALUES(signup_blocked_alert),signup_blocked_alert)`,
    [
      value.signup_mode,
      value.chat_daily,
      value.receipt_daily,
      value.global_daily,
      value.ai_user_daily ?? null,
      value.signup_device_limit ?? null,
      value.signup_ip_limit ?? null,
      value.signup_blocked_alert ?? null,
      value.ai_user_daily !== undefined,
    ]
  );
}
