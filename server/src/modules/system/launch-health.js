import { OWNER_EMAIL } from '../../../../shared/account-access.js';
import { bilingualMail, deliverLaunchMail } from '../reminders/launch-mail.js';

export function launchHealth(
  db,
  { env = process.env, send = deliverLaunchMail, now = Date.now } = {}
) {
  const windowMs = 5 * 60000,
    cooldown = 60 * 60000;
  const recent = [];
  const lastAlert = new Map(),
    sending = new Set();
  let probe;
  function alert(key, en, ar) {
    if (
      !env.SMTP_HOST ||
      !env.SMTP_FROM ||
      sending.has(key) ||
      now() - (lastAlert.get(key) ?? -Infinity) < cooldown
    )
      return;
    sending.add(key);
    lastAlert.set(key, now());
    Promise.resolve()
      .then(() =>
        send(
          env.OWNER_EMAIL || OWNER_EMAIL,
          bilingualMail({
            origin: env.APP_ORIGIN,
            subject: 'Yawmeh service alert / تنبيه عن الخدمة',
            en,
            ar,
          }),
          env
        )
      )
      .then((delivered) => {
        if (!delivered) console.error('Launch health alert was not accepted by SMTP.');
      })
      .catch(() => console.error('Launch health alert email failed.'))
      .finally(() => sending.delete(key));
  }
  function monitor(req, res, next) {
    res.on('finish', () => {
      if (res.statusCode < 500 || (!req.path.startsWith('/api/') && req.path !== '/health')) return;
      console.error(
        'Yawmeh server response',
        JSON.stringify({ status: res.statusCode, method: req.method })
      );
      const time = now();
      while (recent.length && recent[0] <= time - windowMs) recent.shift();
      recent.push(time);
      if (recent.length >= 5)
        alert(
          'server',
          'Yawmeh returned at least five server errors in five minutes. Check the service journal.',
          'يومِه رجّع خمس أخطاء عالأقلّ بخمس دقايق. تفقّد سجلّ الخدمة.'
        );
    });
    next();
  }
  function check() {
    if (!probe)
      probe = Promise.resolve()
        .then(() => db.query({ sql: 'SELECT id FROM users LIMIT 1', timeout: 3000 }))
        .then(() => true)
        .catch(() => {
          console.error('Yawmeh health check could not reach the database.');
          alert(
            'database',
            'Yawmeh could not connect to the database. Check the database service and application journal.',
            'يومِه ما قدر يوصل لقاعدة البيانات. تفقّد خدمة قاعدة البيانات وسجلّ التطبيق.'
          );
          return false;
        })
        .finally(() => {
          probe = null;
        });
    return probe;
  }
  async function respond(req, res) {
    res.set('Cache-Control', 'no-store');
    const database = await check();
    res.status(database ? 200 : 503).json({ database });
  }
  return { monitor, check, respond };
}
