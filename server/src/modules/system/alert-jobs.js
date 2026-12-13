import { today } from '../../../../shared/local-date.js';
import { addDays } from '../../../../shared/planner.js';
import { localDayStart } from '../auth/signup-activity.js';
import { backupStatus } from './backup-status.js';
import { alertSpool } from './alert-spool.js';
import { alertKinds, journalCommand } from './alerts.js';

const zone = 'Asia/Beirut';
const clock = new Intl.DateTimeFormat('en', { timeZone: zone, hour: '2-digit', hourCycle: 'h23' });

export function dailyAlertJob({
  db,
  alerts,
  spool = alertSpool(),
  inspectBackup = backupStatus,
  now = Date.now,
}) {
  return async function check() {
    const time = now();
    if (!alerts.active() || clock.format(time) !== '08') return;
    if (!(await spool.daily(time, 'backup'))) return;
    const backup = await inspectBackup({ now: time }).catch(() => ({
      stale: true,
      completed: null,
    }));
    if (backup.stale)
      await alerts.alertOwner({ kind: 'backup', code: 'BACKUP_STALE', route: 'backup' });
    await alerts.sendSummary(async () => {
      const day = today(zone, new Date(time));
      const previous = addDays(day, -1);
      const todayStart = localDayStart(day, zone);
      const values = await Promise.allSettled([
        alerts.problems(),
        db.query(
          "SELECT COALESCE(SUM(attempts),0) AS count FROM signup_activity WHERE reason='success' AND bucket>=? AND bucket<?",
          [localDayStart(previous, zone), todayStart]
        ),
        db.query('SELECT requests FROM companion_usage WHERE scope=?', [`day:${previous}`]),
      ]);
      const [problems, signups, requests] = values.map((result) =>
        result.status === 'fulfilled' ? result.value : null
      );
      const successful =
        backup.completed >= Date.parse(todayStart.replace(' ', 'T') + 'Z') + 3.25 * 3600000;
      return {
        subject: 'Yawmeh daily health summary',
        text: [
          'Problems in the last 24 hours',
          ...(problems?.map(({ kind, count }) => `${alertKinds[kind]}: ${count}`) || [
            'Problem counts unavailable.',
          ]),
          ...(problems?.length === 0 ? ['No problems reported.'] : []),
          '',
          `Sign-ups yesterday (Beirut): ${signups ? Number(signups[0][0]?.count || 0) : 'unavailable'}`,
          `AI uses yesterday (Beirut): ${requests ? Number(requests[0][0]?.requests || 0) : 'unavailable'}`,
          successful
            ? 'Scheduled backup: completed this morning.'
            : 'Scheduled backup: no completion recorded for this morning.',
          ...(backup.stale ? ['Newest backup file is missing or older than 36 hours.'] : []),
          '',
          journalCommand,
        ].join('\n'),
      };
    });
    await alerts.prune();
  };
}
