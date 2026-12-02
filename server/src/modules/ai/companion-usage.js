import { today } from '../../../../shared/domain.js';
export const companionUsageSQL =
  'CREATE TABLE IF NOT EXISTS `companion_usage` (\n `scope` VARCHAR(100) PRIMARY KEY,\n `requests` INT UNSIGNED NOT NULL DEFAULT 0\n) ENGINE=InnoDB';

export async function launchAIStatus(db) {
  const day = today(process.env.TIMEZONE || 'Asia/Beirut');
  const [rows] = await db.query(
    'SELECT scope,requests FROM companion_usage WHERE scope IN (?,?,?)',
    [`day:${day}`, `day:chat:${day}`, `day:receipt:${day}`]
  );
  const counts = Object.fromEntries(rows.map((row) => [row.scope, Number(row.requests)]));
  return {
    day,
    total: counts[`day:${day}`] || 0,
    chat: counts[`day:chat:${day}`] || 0,
    receipt: counts[`day:receipt:${day}`] || 0,
  };
}

const monthScope = (day) => `month:${day.slice(0, 7)}`;
const kindScopes = (userId, day, kind) => [
  `day:${day}`,
  `day:${kind}:${day}`,
  `user:${userId}:${kind}:${day}`,
];

// Reserve before contacting Google to enforce limits on concurrent requests.
export function mysqlCompanionUsage(db) {
  return {
    async reserve(userId, day, { daily, monthly }, kind) {
      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();
        const scopes = [
          [monthScope(day), monthly],
          [`user:${userId}:${day}`, daily],
        ];
        if (kind) {
          const [[settings]] = await connection.query(
            'SELECT chat_daily,receipt_daily,global_daily FROM launch_settings WHERE id=1'
          );
          const [workspace, activity, user] = kindScopes(userId, day, kind);
          scopes.splice(
            1,
            1,
            [workspace, settings?.global_daily ?? 100],
            [activity, 5000],
            [user, settings?.[`${kind}_daily`] ?? daily]
          );
        }
        for (const [scope, limit] of scopes) {
          await connection.query('INSERT IGNORE INTO companion_usage(scope,requests) VALUES(?,0)', [
            scope,
          ]);
          const [[row]] = await connection.query(
            'SELECT requests FROM companion_usage WHERE scope=? FOR UPDATE',
            [scope]
          );
          if (row.requests >= limit) {
            await connection.rollback();
            return kind
              ? {
                  scope: scope.startsWith('month:')
                    ? 'month'
                    : scope.startsWith('user:')
                      ? kind
                      : 'workspace',
                  limit,
                }
              : false;
          }
          await connection.query('UPDATE companion_usage SET requests=requests+1 WHERE scope=?', [
            scope,
          ]);
        }
        await connection.commit();
        return true;
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    },
    async refundReceipt(userId, day) {
      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();
        for (const scope of [monthScope(day), ...kindScopes(userId, day, 'receipt')]) {
          await connection.query(
            'UPDATE companion_usage SET requests=requests-1 WHERE scope=? AND requests>0',
            [scope]
          );
        }
        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    },
  };
}
