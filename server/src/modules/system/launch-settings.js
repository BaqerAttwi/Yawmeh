import { z } from 'zod';

export function aiUserDailyLimit(env) {
  const value = String(env.COMPANION_AI_USER_DAILY ?? '').trim();
  return /^\d+$/.test(value) ? Math.min(Number(value), 100) : 5;
}

export const launchSettingsSQL = `CREATE TABLE IF NOT EXISTS launch_settings (
 id TINYINT UNSIGNED PRIMARY KEY,
 signup_mode ENUM('approval','open') NOT NULL DEFAULT 'approval',
 ai_user_daily SMALLINT UNSIGNED NULL,
 chat_daily SMALLINT UNSIGNED NULL,
 receipt_daily SMALLINT UNSIGNED NULL,
 global_daily SMALLINT UNSIGNED NULL
) ENGINE=InnoDB`;

export const launchSettingsSchema = z
  .object({
    signup_mode: z.enum(['approval', 'open']),
    ai_user_daily: z.number().int().min(0).max(100).nullable().optional(),
    chat_daily: z.number().int().min(0).max(100).nullable(),
    receipt_daily: z.number().int().min(0).max(100).nullable(),
    global_daily: z.number().int().min(0).max(5000),
  })
  .strict();

export async function readLaunchSettings(db) {
  const [[row]] = await db.query(
    'SELECT signup_mode,ai_user_daily,chat_daily,receipt_daily,global_daily FROM launch_settings WHERE id=1'
  );
  return (
    row || {
      signup_mode: 'approval',
      ai_user_daily: null,
      chat_daily: null,
      receipt_daily: null,
      global_daily: null,
    }
  );
}

export async function writeLaunchSettings(db, value) {
  await db.query(
    `INSERT INTO launch_settings (id,signup_mode,chat_daily,receipt_daily,global_daily,ai_user_daily) VALUES (1,?,?,?,?,?)
  ON DUPLICATE KEY UPDATE signup_mode=VALUES(signup_mode),chat_daily=VALUES(chat_daily),receipt_daily=VALUES(receipt_daily),global_daily=VALUES(global_daily),ai_user_daily=IF(?,VALUES(ai_user_daily),ai_user_daily)`,
    [
      value.signup_mode,
      value.chat_daily,
      value.receipt_daily,
      value.global_daily,
      value.ai_user_daily ?? null,
      value.ai_user_daily !== undefined,
    ]
  );
}
