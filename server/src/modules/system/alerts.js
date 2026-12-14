import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { OWNER_EMAIL } from '../../../../shared/account-access.js';
import {
  clientErrorMessages,
  clientErrorComponents,
  clientErrorRoutes,
  clientErrorVersion,
} from '../../../../shared/client-error-report.js';
import { pool } from '../../database/connection.js';
import { deliverLaunchMail } from '../reminders/launch-mail.js';
import { mysqlAlertStore } from './alerts-store.js';
import { alertSpool } from './alert-spool.js';

export const journalCommand = 'journalctl -u daywell -n 200 --no-pager';
export const alertKinds = {
  server_error: 'A server request failed',
  crash: 'The application process stopped unexpectedly',
  client_error: 'The same browser error was reported repeatedly',
  ai_failure: 'The AI provider is rejecting requests or repeatedly failing',
  database: 'Yawmeh could not connect to the database',
  backup: 'A database backup failed or is overdue',
  email_delivery: 'Verification or reminder emails repeatedly failed',
  test: 'Test alert from Yawmeh',
};

const routes = [
  '/api/companion/report-feedback',
  '/api/companion/receipt',
  '/api/companion/speech',
  '/api/companion/chat',
  '/api/client-errors',
  '/api/auth',
  '/api/admin',
  '/api/entries',
  '/api/tasks',
  '/api/items',
  '/api/data',
  '/api/settings',
  '/api/goals',
  '/api/budgets',
  '/api/subscriptions',
  '/api/daily',
  '/api/contact',
  '/api/currencies',
  '/api/companion',
  '/api',
];
export const databaseCodes = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'EHOSTUNREACH',
  'ENOTFOUND',
  'PROTOCOL_CONNECTION_LOST',
  'PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR',
  'PROTOCOL_SEQUENCE_TIMEOUT',
  'ER_ACCESS_DENIED_ERROR',
  'ER_BAD_DB_ERROR',
  'ER_CON_COUNT_ERROR',
  'POOL_CLOSED',
  'DATABASE_UNREACHABLE',
]);
const codes = new Set([
  ...databaseCodes,
  'UNKNOWN_ERROR',
  'Error',
  'TypeError',
  'ReferenceError',
  'SyntaxError',
  'RangeError',
  'UNHANDLED_REJECTION',
  'UNCAUGHT_EXCEPTION',
  'ER_NO_SUCH_TABLE',
  'ER_BAD_FIELD_ERROR',
  'ER_LOCK_DEADLOCK',
  'ER_LOCK_WAIT_TIMEOUT',
  'PROVIDER_QUOTA',
  'PROVIDER_FORBIDDEN',
  'PROVIDER_BILLING',
  'PROVIDER_FAILURE',
  'BACKUP_FAILED',
  'BACKUP_STALE',
  'MAIL_DELIVERY_FAILED',
  'TEST_ALERT',
  ...clientErrorMessages.flatMap((message) =>
    clientErrorComponents.map((component) => `${message} / ${component}`)
  ),
]);
const safeRoutes = new Set([
  ...routes,
  ...clientErrorRoutes,
  '/health',
  'service',
  'backup',
  'SMTP',
  'owner',
]);
const utcPlus = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Beirut',
  dateStyle: 'medium',
  timeStyle: 'medium',
});
const eligibleWithoutDB = new Set(['database', 'crash', 'backup']);

export function requestAlertRoute(req) {
  const pattern =
    typeof req.route?.path === 'string' ? `${req.baseUrl || ''}${req.route.path}` : '';
  return routes.find((route) => pattern === route || pattern.startsWith(route + '/')) || '/api';
}

function buildVersion() {
  try {
    const html = readFileSync(new URL('../../../../dist/index.html', import.meta.url), 'utf8');
    const version = html.match(/<meta name="yawmeh-version" content="([^"]+)"\s*\/?>/)?.[1];
    if (version && clientErrorVersion.test(version)) return version;
  } catch {}
  return JSON.parse(readFileSync(new URL('../../../../package.json', import.meta.url), 'utf8'))
    .version;
}

const smtpConfigured = (env) => Boolean(env.SMTP_HOST?.trim() && env.SMTP_FROM?.trim());
const enabled = (env) =>
  env.ALERTS_ENABLED === 'true' ||
  (env.ALERTS_ENABLED !== 'false' && env.NODE_ENV === 'production');

function eventFor(input, version) {
  if (!Object.hasOwn(alertKinds, input.kind)) return null;
  const code = codes.has(input.code) ? input.code : 'UNKNOWN_ERROR';
  const route = safeRoutes.has(input.route) ? input.route : 'service';
  const fingerprint = createHash('sha256')
    .update(JSON.stringify([input.kind, code, route]))
    .digest('hex');
  // Only the version read from the local build is trusted, even for public browser reports.
  return {
    kind: input.kind,
    code,
    route,
    fingerprint,
    version: input.version === version ? input.version : version,
  };
}

function alertMessage(event, record) {
  return {
    subject: `Yawmeh alert: ${alertKinds[event.kind]}`,
    text: [
      alertKinds[event.kind] + '.',
      `Code: ${event.code}`,
      `Route: ${event.route}`,
      `This problem happened ${record.count} ${record.count === 1 ? 'time' : 'times'} since it was first seen.`,
      `First seen: ${utcPlus.format(record.first)} (Beirut)`,
      `Last seen: ${utcPlus.format(record.last)} (Beirut)`,
      `App version: ${event.version}`,
      '',
      journalCommand,
    ].join('\n'),
  };
}

const overflow = {
  subject: 'Yawmeh alert: daily email limit reached',
  text: `More problems today, check the server log.\n\n${journalCommand}`,
};

export function createAlerts({
  db = pool,
  store = mysqlAlertStore(db),
  spool = alertSpool(),
  env = process.env,
  send = deliverLaunchMail,
  now = Date.now,
  log = console.warn,
  version = buildVersion(),
} = {}) {
  const report = (kind, code, route) => log(`[alert] kind=${kind} code=${code} route=${route}`);

  async function deliver(message, time, kind) {
    const budget = kind ? await spool.budget(time, kind) : 'send';
    if (budget === 'limited') return { status: 'limited' };
    try {
      const sent = await send(
        env.ALERT_EMAIL?.trim() || env.OWNER_EMAIL?.trim() || OWNER_EMAIL,
        budget === 'overflow'
          ? {
              ...overflow,
              subject:
                overflow.subject + (kind === 'client_error' ? ' (browser reports)' : ' (critical)'),
            }
          : message,
        env,
        kind ? 'critical' : 'normal',
        { allowDatabaseFallback: eligibleWithoutDB.has(kind) }
      );
      if (!sent) return { status: 'smtp_rejected' };
      return { status: budget === 'overflow' ? 'limited' : 'sent' };
    } catch (error) {
      return { status: error?.code === 'EAUTH' ? 'smtp_login_refused' : 'smtp_failed' };
    }
  }

  async function alertOwner(input = {}, { standalone = false } = {}) {
    const event = eventFor(input, clientErrorVersion.test(version) ? version : 'development');
    if (!event || !enabled(env)) return { status: 'disabled' };
    const time = now();
    const smtp = smtpConfigured(env);
    if (event.kind === 'test' && !smtp) return { status: 'smtp_missing' };
    const mailReady = smtp && event.kind !== 'email_delivery';
    const threshold =
      event.kind === 'client_error' || event.kind === 'email_delivery'
        ? 5
        : event.code === 'PROVIDER_FAILURE'
          ? 10
          : 1;
    let record;
    try {
      let deadline;
      try {
        const save = store.record(event, time, threshold, mailReady);
        record = standalone
          ? await Promise.race([
              save,
              new Promise((resolve) => {
                deadline = setTimeout(resolve, 500, null);
              }),
            ])
          : await save;
      } catch {
        report(event.kind, 'ALERT_STORE_UNAVAILABLE', event.route);
        if (!eligibleWithoutDB.has(event.kind)) return { status: 'store_unavailable' };
      } finally {
        clearTimeout(deadline);
      }
      if (!record)
        record = { email: mailReady, log: !mailReady, count: 1, first: time, last: time };
      if (record.log && (!standalone || (await spool.fallback(event.fingerprint, time)))) {
        report(event.kind, event.code, event.route);
      }
      if (!smtp) return { status: 'smtp_missing' };
      if (
        !record.email ||
        (event.kind !== 'test' && !(await spool.fallback(event.fingerprint, time)))
      )
        return { status: 'throttled' };
      const result = await deliver(alertMessage(event, record), time, event.kind);
      if (result.status !== 'sent' && result.status !== 'limited')
        report(event.kind, result.status, event.route);
      return result;
    } catch {
      report(event.kind, 'ALERT_FAILED', event.route);
      return { status: 'alert_failed' };
    }
  }

  return {
    active: () => enabled(env),
    alertOwner,
    problems: () => store.problems(now()),
    prune: () => Promise.all([store.prune(now()), spool.prune(now())]),
    sendSummary: async (makeMessage) => {
      if (!enabled(env) || !smtpConfigured(env) || env.ALERT_DAILY_SUMMARY !== 'true') return;
      const time = now();
      if (!(await spool.daily(time))) return;
      const result = await deliver(await makeMessage(time), time);
      if (!['sent', 'limited'].includes(result.status)) report('summary', result.status, 'service');
    },
  };
}

export const ownerAlerts = createAlerts();
export const alertOwner = ownerAlerts.alertOwner;

export function reportAIAlert(notify, route, code, status) {
  const provider =
    status === 429 || code === 'provider_quota'
      ? 'PROVIDER_QUOTA'
      : status === 403
        ? 'PROVIDER_FORBIDDEN'
        : code === 'provider_billing' || status === 402
          ? 'PROVIDER_BILLING'
          : 'PROVIDER_FAILURE';
  void notify({
    kind: 'ai_failure',
    code: provider,
    route: provider === 'PROVIDER_FAILURE' ? '/api/companion' : route,
  });
}

export function reportMailFailure(notify) {
  void notify({ kind: 'email_delivery', code: 'MAIL_DELIVERY_FAILED', route: 'SMTP' });
}

export function reportDatabaseError(notify, error) {
  const code = error?.code || (error?.message === 'Pool is closed.' ? 'POOL_CLOSED' : null);
  if (databaseCodes.has(code)) void notify({ kind: 'database', code, route: '/health' });
}
