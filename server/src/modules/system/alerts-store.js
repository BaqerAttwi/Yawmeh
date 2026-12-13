export const alertSchema = [
  `CREATE TABLE IF NOT EXISTS alert_log (
    fingerprint CHAR(64) PRIMARY KEY, kind VARCHAR(24) NOT NULL, code VARCHAR(80) NOT NULL,
    route VARCHAR(80) NOT NULL, first_seen DATETIME(3) NOT NULL, last_seen DATETIME(3) NOT NULL,
    count BIGINT UNSIGNED NOT NULL DEFAULT 0, last_emailed_at DATETIME(3) NULL,
    last_logged_at DATETIME(3) NULL, recent JSON NOT NULL
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS alert_activity (
    bucket DATETIME NOT NULL, kind VARCHAR(24) NOT NULL, count BIGINT UNSIGNED NOT NULL,
    last_seen DATETIME(3) NOT NULL, PRIMARY KEY (bucket,kind)
  ) ENGINE=InnoDB`,
];

const hour = 3600000;
const utc = (time) => new Date(time).toISOString().slice(0, 23).replace('T', ' ');
const fromSql = (date) => (date ? Date.parse(String(date).replace(' ', 'T') + 'Z') : -Infinity);

export function mysqlAlertStore(db) {
  return {
    async record(event, time, threshold, mailReady) {
      const cx = await db.getConnection();
      try {
        await cx.beginTransaction();
        const stamp = utc(time);
        await cx.query(
          `INSERT INTO alert_log (fingerprint,kind,code,route,first_seen,last_seen,recent)
           VALUES (?,?,?,?,?,?,'[]') ON DUPLICATE KEY UPDATE fingerprint=VALUES(fingerprint)`,
          [event.fingerprint, event.kind, event.code, event.route, stamp, stamp]
        );
        const [[row]] = await cx.query('SELECT * FROM alert_log WHERE fingerprint=? FOR UPDATE', [
          event.fingerprint,
        ]);
        const previous = typeof row.recent === 'string' ? JSON.parse(row.recent) : row.recent;
        const recent = [...(previous || []).filter((seen) => seen > time - hour), time].slice(-10);
        const due = recent.length >= threshold;
        const count = Number(row.count) + 1;
        const email =
          mailReady &&
          due &&
          (event.kind === 'test' || time - fromSql(row.last_emailed_at) >= hour);
        const log = !mailReady && due && time - fromSql(row.last_logged_at) >= hour;
        await cx.query(
          `UPDATE alert_log SET count=count+1, last_seen=?, recent=?,
           last_emailed_at=IF(?,?,last_emailed_at), last_logged_at=IF(?,?,last_logged_at) WHERE fingerprint=?`,
          [stamp, JSON.stringify(recent), email, stamp, log, stamp, event.fingerprint]
        );
        await cx.query(
          `INSERT INTO alert_activity (bucket,kind,count,last_seen) VALUES (?,?,1,?)
           ON DUPLICATE KEY UPDATE count=count+1,last_seen=GREATEST(last_seen,VALUES(last_seen))`,
          [utc(Math.floor(time / 60000) * 60000), event.kind, stamp]
        );
        await cx.commit();
        return {
          email,
          log,
          count,
          first: fromSql(row.first_seen),
          last: time,
        };
      } catch (error) {
        await cx.rollback().catch(() => {});
        throw error;
      } finally {
        cx.release();
      }
    },
    async problems(time) {
      const cutoff = utc(time - 86400000);
      const [rows] = await db.query(
        `SELECT kind,SUM(count) AS count,MAX(last_seen) AS last FROM alert_activity
         WHERE bucket>=? AND kind<>'test' GROUP BY kind ORDER BY last DESC`,
        [cutoff]
      );
      return rows.map((row) => ({
        kind: row.kind,
        count: Number(row.count),
        last: new Date(fromSql(row.last)).toISOString(),
      }));
    },
    async prune(time) {
      await db.query('DELETE FROM alert_activity WHERE bucket<?', [utc(time - 45 * 86400000)]);
    },
  };
}
