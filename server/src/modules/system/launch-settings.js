import { z } from 'zod';

export const launchSettingsSQL = `CREATE TABLE IF NOT EXISTS launch_settings (
 id TINYINT UNSIGNED PRIMARY KEY,
 signup_mode ENUM('approval','open') NOT NULL DEFAULT 'approval',
 chat_daily SMALLINT UNSIGNED NULL,
 receipt_daily SMALLINT UNSIGNED NULL,
 global_daily SMALLINT UNSIGNED NULL
) ENGINE=InnoDB`;

export const launchSettingsSchema = z
  .object({
    signup_mode: z.enum(['approval', 'open']),
    chat_daily: z.number().int().min(0).max(100),
    receipt_daily: z.number().int().min(0).max(100),
    global_daily: z.number().int().min(0).max(5000),
  })
  .strict();

export async function readLaunchSettings(db) {
  const [[row]] = await db.query(
    'SELECT signup_mode,chat_daily,receipt_daily,global_daily FROM launch_settings WHERE id=1'
  );
  return (
    row || { signup_mode: 'approval', chat_daily: null, receipt_daily: null, global_daily: null }
  );
}

export async function writeLaunchSettings(db, value) {
  await db.query(
    `INSERT INTO launch_settings (id,signup_mode,chat_daily,receipt_daily,global_daily) VALUES (1,?,?,?,?)
  ON DUPLICATE KEY UPDATE signup_mode=VALUES(signup_mode),chat_daily=VALUES(chat_daily),receipt_daily=VALUES(receipt_daily),global_daily=VALUES(global_daily)`,
    [value.signup_mode, value.chat_daily, value.receipt_daily, value.global_daily]
  );
}
