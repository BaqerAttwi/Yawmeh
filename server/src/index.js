import { createApp } from './app.js';
import { sendReminders } from './modules/reminders/reminders.js';
import { validateProductionSecurity } from './config/security.js';
import { pool } from './database/connection.js';
import { existsSync } from 'node:fs';
import { launchHealth } from './modules/system/launch-health.js';
import { turnstileConfigured } from './modules/auth/turnstile.js';
import { pruneSignupGuard } from './modules/auth/signup-guard.js';
import { cleanupSignups } from './modules/auth/signup-cleanup.js';
import { mysqlAuthStore } from './modules/auth/auth.js';
import { ownerAlerts } from './modules/system/alerts.js';
import { installFatalAlerts } from './modules/system/fatal-alerts.js';
import { dailyAlertJob } from './modules/system/alert-jobs.js';

installFatalAlerts({ notify: ownerAlerts.alertOwner });

try {
  validateProductionSecurity();
} catch (error) {
  console.error(`Yawmeh startup refused: ${error.message}`);
  process.exit(1);
}
if (
  process.env.NODE_ENV === 'production' &&
  !existsSync(new URL('../../dist/index.html', import.meta.url))
)
  throw new Error('Production frontend is missing. Run npm run build before starting.');
if (
  process.env.NODE_ENV === 'production' &&
  !process.env.WHATSAPP_NUMBER_INTERNATIONAL_NO_PLUS?.trim()
) {
  console.warn(
    'Yawmeh startup: WHATSAPP_NUMBER_INTERNATIONAL_NO_PLUS is empty. WhatsApp links are hidden.'
  );
}
const host = process.env.HOST || '127.0.0.1';
if (process.env.NODE_ENV === 'production' && !turnstileConfigured())
  console.warn(
    'Yawmeh startup: Turnstile keys are incomplete. Signup and verification resend skip the bot check.'
  );
if (process.env.NODE_ENV === 'production' && !process.env.SIGNUP_GUARD_SECRET?.trim())
  console.warn('Yawmeh startup: SIGNUP_GUARD_SECRET is missing. New accounts cannot be created.');
const port = Number(process.env.PORT || 3001);
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error('PORT must be between 1 and 65535.');
const health = launchHealth(pool, ownerAlerts);
const server = createApp({ alerts: ownerAlerts, health }).listen(port, host, () =>
  console.log(`Daywell: http://${host}:${port}`)
);
let reminderJob = Promise.resolve(),
  reminderActive = false,
  stopping = false;
function runReminders() {
  if (stopping || reminderActive) return;
  reminderActive = true;
  reminderJob = sendReminders().finally(() => {
    reminderActive = false;
  });
}
runReminders();
const timer = setInterval(runReminders, 60000);
timer.unref();
const healthTimer = setInterval(() => void health.check(), 60000);
const checkAlerts = dailyAlertJob({ db: pool, alerts: ownerAlerts });
let alertJob = Promise.resolve(),
  alertJobActive = false;
function runAlertJob() {
  if (stopping || alertJobActive) return;
  alertJobActive = true;
  alertJob = checkAlerts()
    .catch(() => console.warn('[alert] daily health check failed'))
    .finally(() => {
      alertJobActive = false;
    });
}
runAlertJob();
const alertTimer = setInterval(runAlertJob, 60000);
alertTimer.unref();
let signupCleanup = Promise.resolve(),
  signupCleanupActive = false;
function runSignupCleanup() {
  if (stopping || signupCleanupActive) return;
  signupCleanupActive = true;
  signupCleanup = Promise.all([
    pruneSignupGuard(pool),
    cleanupSignups(mysqlAuthStore(pool), ownerAlerts),
  ])
    .then(([, { removed, reminded }]) =>
      console.info(`[signup-cleanup] removed=${removed} reminded=${reminded}`)
    )
    .catch(() => console.error('Signup cleanup failed.'))
    .finally(() => {
      signupCleanupActive = false;
    });
}
runSignupCleanup();
const signupTimer = setInterval(runSignupCleanup, 3600000);
signupTimer.unref();
healthTimer.unref();
void health.check();
async function shutdown() {
  if (stopping) return;
  stopping = true;
  clearInterval(timer);
  clearInterval(healthTimer);
  clearInterval(signupTimer);
  clearInterval(alertTimer);
  const deadline = setTimeout(() => {
    server.closeAllConnections();
    process.exit(1);
  }, 30000);
  deadline.unref();
  try {
    await Promise.all([
      new Promise((resolve) => server.close(resolve)),
      reminderJob,
      signupCleanup,
      alertJob,
    ]);
    await pool.end();
    clearTimeout(deadline);
  } catch {
    process.exitCode = 1;
  }
}
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
