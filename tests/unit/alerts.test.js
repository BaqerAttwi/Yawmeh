import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAlerts } from '../../server/src/modules/system/alerts.js';
import { alertSpool } from '../../server/src/modules/system/alert-spool.js';
import {
  clientErrorMessages,
  clientErrorComponents,
  clientErrorRoutes,
} from '../../shared/client-error-report.js';

test('100 browser fingerprints cannot consume the database alert budget', async (t) => {
  const f = await fixture(t);
  const alerts = f.create();
  const fingerprints = clientErrorMessages.flatMap((message) =>
    clientErrorComponents.flatMap((component) =>
      clientErrorRoutes.map((route) => ({
        kind: 'client_error',
        code: `${message} / ${component}`,
        route,
      }))
    )
  );
  for (const event of fingerprints.slice(0, 100))
    for (let i = 0; i < 5; i++) await alerts.alertOwner(event);
  assert.equal(f.messages.filter(({ text }) => text.includes('same browser error')).length, 5);
  assert.equal(
    f.messages.filter(({ subject }) => subject.includes('limit reached (browser reports)')).length,
    1
  );
  assert.equal(
    (await alerts.alertOwner({ kind: 'database', code: 'ECONNREFUSED', route: '/health' })).status,
    'sent'
  );
});
import { dailyAlertJob } from '../../server/src/modules/system/alert-jobs.js';
import { reportAIAlert } from '../../server/src/modules/system/alerts.js';

function memoryAlerts() {
  const log = new Map();
  return {
    async getConnection() {
      return {
        async beginTransaction() {},
        async commit() {},
        async rollback() {},
        release() {},
        async query(sql, args) {
          if (sql.startsWith('INSERT INTO alert_log')) {
            const [key, , , , first] = args;
            if (!log.has(key)) log.set(key, { first_seen: first, count: 0, recent: '[]' });
            return [{}];
          }
          if (sql.startsWith('SELECT * FROM alert_log')) return [[log.get(args[0])]];
          if (sql.startsWith('UPDATE alert_log')) {
            const [last, recent, email, emailedAt, writeLog, loggedAt, key] = args;
            const row = log.get(key);
            Object.assign(row, { last_seen: last, recent, count: row.count + 1 });
            if (email) row.last_emailed_at = emailedAt;
            if (writeLog) row.last_logged_at = loggedAt;
            return [{}];
          }
          assert.match(sql, /INSERT INTO alert_activity/);
          return [{}];
        },
      };
    },
  };
}

const serverError = { kind: 'server_error', code: 'Error', route: '/api/entries' };

async function fixture(t, extraEnv = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'yawmeh-alerts-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  let clock = Date.parse('2026-12-13T10:00:00Z');
  const messages = [],
    logs = [],
    db = memoryAlerts();
  const env = {
    ALERTS_ENABLED: 'true',
    SMTP_HOST: 'smtp.test',
    SMTP_FROM: 'sender@test.local',
    ALERT_EMAIL: 'owner@test.local',
    ...extraEnv,
  };
  const options = {
    db,
    env,
    now: () => clock,
    version: '1.2.3',
    log: (value) => logs.push(value),
    send: async (to, message) => {
      messages.push({ to, ...message });
      return true;
    },
  };
  const create = (extra = {}) => createAlerts({ ...options, spool: alertSpool(dir), ...extra });
  return {
    create,
    messages,
    logs,
    advance: (ms) => {
      clock += ms;
    },
  };
}

test('the first alert is immediate and repeats survive a restart and report the accumulated count', async (t) => {
  const f = await fixture(t);
  assert.equal((await f.create().alertOwner(serverError)).status, 'sent');
  const restarted = f.create();
  for (let i = 0; i < 50; i++) await restarted.alertOwner(serverError);
  assert.equal(f.messages.length, 1);
  f.advance(3600000);
  assert.equal((await restarted.alertOwner(serverError)).status, 'sent');
  assert.equal(f.messages.length, 2);
  assert.match(f.messages[1].text, /happened 52 times[\s\S]*\(Beirut\)[\s\S]*App version: 1\.2\.3/);
});

test('the daily cap is 20 alerts and one overflow across restarts and database outages', async (t) => {
  const f = await fixture(t);
  const routes = [
    '/api/entries',
    '/api/tasks',
    '/api/items',
    '/api/settings',
    '/api/goals',
    '/api/budgets',
    '/api/subscriptions',
    '/api/daily',
  ];
  for (const route of routes)
    for (const code of ['Error', 'TypeError', 'RangeError'])
      await f.create().alertOwner({ ...serverError, route, code });
  const down = f.create({
    store: {
      async record() {
        throw new Error('unavailable');
      },
    },
  });
  assert.equal(
    (await down.alertOwner({ kind: 'database', code: 'ECONNREFUSED' })).status,
    'limited'
  );
  assert.equal(f.messages.length, 21);
  assert.equal(f.messages.filter(({ text }) => text.startsWith('More problems')).length, 1);
  f.advance(86400000);
  assert.equal((await down.alertOwner({ kind: 'database', code: 'ECONNREFUSED' })).status, 'sent');
});

test('alert messages allow only safe metadata and capture SMTP errors without provider details', async (t) => {
  const f = await fixture(t);
  const unsafe = 'Sam Example private@example.test 203.0.113.16 token=secret body={private}';
  await f.create().alertOwner({
    kind: 'server_error',
    code: unsafe,
    route: '/api/tasks/123?' + unsafe,
    version: unsafe,
    request: unsafe,
  });
  assert.equal(f.messages[0].to, 'owner@test.local');
  assert.doesNotMatch(f.messages[0].text, /Sam|private|203\.0\.113|token|123\?/);
  const failing = f.create({
    send: async () => {
      throw Object.assign(new Error(unsafe), { code: 'EAUTH' });
    },
  });
  assert.equal(
    (await failing.alertOwner({ kind: 'test', code: 'TEST_ALERT', route: 'owner' })).status,
    'smtp_login_refused'
  );
  assert.doesNotMatch(f.logs.join(' '), /Sam|private|203\.0\.113|token/);
});

test('five recent client errors send one alert, and five failed deliveries only log', async (t) => {
  const f = await fixture(t);
  const alerts = f.create();
  const client = { kind: 'client_error', code: 'TypeError / Reports', route: '/' };
  for (let i = 0; i < 4; i++) await alerts.alertOwner(client);
  assert.equal(f.messages.length, 0);
  await alerts.alertOwner(client);
  assert.equal(f.messages.length, 1);
  for (let i = 0; i < 5; i++)
    await alerts.alertOwner({
      kind: 'email_delivery',
      code: 'MAIL_DELIVERY_FAILED',
      route: 'SMTP',
    });
  assert.equal(f.messages.length, 1);
  assert.equal(f.logs.filter((line) => line.includes('MAIL_DELIVERY_FAILED')).length, 1);
});

test('provider permission errors alert immediately while ordinary AI errors aggregate across routes', async (t) => {
  const f = await fixture(t);
  const alerts = f.create();
  const waiting = [];
  const notify = (event) => waiting.push(alerts.alertOwner(event));
  for (let i = 0; i < 9; i++) {
    reportAIAlert(notify, i % 2 ? '/api/companion/chat' : '/api/companion/receipt', '', 503);
    await waiting.at(-1);
  }
  assert.equal(f.messages.length, 0);
  reportAIAlert(notify, '/api/companion/speech', '', 503);
  await waiting.at(-1);
  reportAIAlert(notify, '/api/companion/chat', '', 403);
  await waiting.at(-1);
  assert.equal(f.messages.length, 2);
  assert.match(f.messages[0].text, /happened 10 times/);
  assert.match(f.messages[1].text, /Code: PROVIDER_FORBIDDEN/);
});

test('the 08:00 Beirut job checks for stale backups and sends one opted-in summary', async () => {
  let time = Date.parse('2026-12-13T05:59:00.000Z');
  const stale = [],
    summaries = [];
  let claimed = false;
  const check = dailyAlertJob({
    now: () => time,
    spool: {
      async daily() {
        if (claimed) return false;
        claimed = true;
        return true;
      },
    },
    inspectBackup: async () => ({ stale: true, completed: null }),
    alerts: {
      active: () => true,
      async problems() {
        return [{ kind: 'backup', count: 1 }];
      },
      async alertOwner(event) {
        stale.push(event);
      },
      async sendSummary(make) {
        summaries.push(await make());
      },
      async prune() {},
    },
    db: {
      async query(sql, [from, to]) {
        if (sql.includes('signup_activity')) {
          assert.equal(from, '2026-12-11 22:00:00');
          assert.equal(to, '2026-12-12 22:00:00');
          return [[{ count: 7 }]];
        }
        assert.equal(from, 'day:2026-12-12');
        return [[{ requests: 31 }]];
      },
    },
  });
  await check();
  assert.equal(stale.length, 0);
  time += 60000;
  await check();
  await check();
  assert.deepEqual(stale, [{ kind: 'backup', code: 'BACKUP_STALE', route: 'backup' }]);
  assert.equal(summaries.length, 1);
  assert.match(summaries[0].text, /Sign-ups yesterday \(Beirut\): 7/);
  assert.match(summaries[0].text, /AI uses yesterday \(Beirut\): 31/);
  assert.match(summaries[0].text, /older than 36 hours/);
});
