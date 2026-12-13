import { alertOwner as notifyOwner, databaseCodes } from './alerts.js';

export function launchHealth(db, { alertOwner = notifyOwner } = {}) {
  let probe;
  function monitor(req, res, next) {
    res.on('finish', () => {
      if (res.statusCode >= 500 && (req.path.startsWith('/api/') || req.path === '/health'))
        console.error(
          'Yawmeh server response',
          JSON.stringify({ status: res.statusCode, method: req.method })
        );
    });
    next();
  }
  function check() {
    if (!probe)
      probe = Promise.resolve()
        .then(() => db.query({ sql: 'SELECT id FROM users LIMIT 1', timeout: 3000 }))
        .then(() => true)
        .catch((error) => {
          console.error('Yawmeh health check could not reach the database.');
          void alertOwner({
            kind: 'database',
            code: databaseCodes.has(error?.code) ? error.code : 'DATABASE_UNREACHABLE',
            route: '/health',
          });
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
