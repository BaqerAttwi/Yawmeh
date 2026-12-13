import { today } from '../../../../shared/domain.js';
import { aiUserDailyLimit } from '../system/launch-settings.js';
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
const personScope = (userId, day) => `user:${userId}:ai:${day}`;
const kindScopes = (userId, day, kind) => [
  `day:${day}`,
  `day:${kind}:${day}`,
  `user:${userId}:${kind}:${day}`,
];

function nextMidnight(zone, now, day) {
  const calendar = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  let low = Math.floor(+now / 60000);
  let high = low + 26 * 60;
  while (high - low > 1) {
    const middle = Math.floor((high + low) / 2);
    if (calendar.format(middle * 60000) === day) low = middle;
    else high = middle;
  }
  return new Date(high * 60000).toISOString();
}

// Reserve before contacting Google to enforce limits on concurrent requests.
export function mysqlCompanionUsage(db, env = process.env) {
  return {
    async status(user, zone, now = new Date()) {
      const day = today(zone, now);
      const [[row]] = await db.query(
        'SELECT COALESCE(u.requests,0) AS used,s.ai_user_daily FROM (SELECT 1 AS id) d LEFT JOIN launch_settings s ON s.id=d.id LEFT JOIN companion_usage u ON u.scope=?',
        [personScope(user.id, day)]
      );
      const used = Number(row?.used ?? 0);
      const limit = user.role === 'admin' ? null : (row?.ai_user_daily ?? aiUserDailyLimit(env));
      return {
        used,
        limit,
        remaining: limit === null ? null : Math.max(0, limit - used),
        resetsAt: nextMidnight(zone, now, day),
      };
    },
    async reserve(userId, day, { daily, monthly }, kind, isAdmin = false) {
      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();
        const scopes = [
          [monthScope(day), monthly],
          [`user:${userId}:${day}`, daily],
        ];
        if (kind) {
          const [[settings]] = await connection.query(
            'SELECT ai_user_daily,chat_daily,receipt_daily,global_daily FROM launch_settings WHERE id=1'
          );
          const [workspace, activity, user] = kindScopes(userId, day, kind);
          scopes.splice(
            1,
            1,
            [workspace, settings?.global_daily ?? 100],
            [activity, 5000],
            [
              user,
              settings?.[`${kind}_daily`] ??
                (env.COMPANION_AI_DAILY_LIMIT?.trim() ? daily : Infinity),
            ]
          );
          scopes.unshift([
            personScope(userId, day),
            isAdmin ? Infinity : (settings?.ai_user_daily ?? aiUserDailyLimit(env)),
          ]);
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
                  scope:
                    scope === personScope(userId, day)
                      ? 'person'
                      : scope.startsWith('month:')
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
    async refund(userId, day, kind) {
      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();
        for (const scope of [
          personScope(userId, day),
          monthScope(day),
          ...kindScopes(userId, day, kind),
        ]) {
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
