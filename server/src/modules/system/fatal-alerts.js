import { alertOwner } from './alerts.js';

export function installFatalAlerts({
  target = process,
  notify = alertOwner,
  log = console.error,
  timeout = 3000,
} = {}) {
  let exiting = false;
  function fail(code) {
    if (exiting) return;
    exiting = true;
    log(`[alert] kind=crash code=${code} route=service`);
    const deadline = setTimeout(() => target.exit(1), timeout);
    Promise.resolve()
      .then(() => notify({ kind: 'crash', code, route: 'service' }, { standalone: true }))
      .catch(() => log('[alert] kind=crash code=ALERT_FAILED route=service'))
      .finally(() => {
        clearTimeout(deadline);
        target.exit(1);
      });
  }
  target.on('unhandledRejection', () => fail('UNHANDLED_REJECTION'));
  target.on('uncaughtException', () => fail('UNCAUGHT_EXCEPTION'));
}
