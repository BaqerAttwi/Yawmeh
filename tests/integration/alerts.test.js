import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createApp } from '../../server/src/app.js';
import { createAlerts } from '../../server/src/modules/system/alerts.js';

test('a real 5xx alerts without waiting for delivery; client mistakes and rate limits do not', async (t) => {
  const events = [];
  let complete;
  const delivery = new Promise((resolve) => {
    complete = resolve;
  });
  const server = createApp({
    db: {
      async query() {
        throw Object.assign(new Error('private name, email, IP and token'), { status: 500 });
      },
    },
    authStore: {
      async session() {
        return { id: 1, active: true, role: 'admin' };
      },
    },
    recoveryOptions: null,
    alerts: {
      async alertOwner(event) {
        events.push(event);
        return delivery;
      },
    },
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    complete();
    server.closeAllConnections();
    server.close();
  });
  const url = 'http://127.0.0.1:' + server.address().port;
  const badReport = () =>
    fetch(url + '/api/client-errors', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
  for (let i = 0; i < 10; i++) assert.equal((await badReport()).status, 400);
  assert.equal((await badReport()).status, 429);
  const headers = { cookie: 'daywell_session=' + 'a'.repeat(64) };
  assert.equal((await fetch(url + '/api/does-not-exist', { headers })).status, 404);
  assert.equal(events.length, 0);
  const broken = await fetch(url + '/api/data?secret=hidden', {
    headers,
    signal: AbortSignal.timeout(2000),
  });
  assert.equal(broken.status, 500);
  assert.deepEqual(events, [{ kind: 'server_error', code: 'Error', route: '/api/data' }]);
  assert.doesNotMatch(await broken.text(), /private|token|hidden/);
});

test('unhandled rejections and uncaught exceptions attempt an alert and exit with code 1', async () => {
  const module = new URL('../../server/src/modules/system/fatal-alerts.js', import.meta.url).href;
  for (const [program, code] of [
    ["Promise.reject(new Error('private@example.test'))", 'UNHANDLED_REJECTION'],
    ["setImmediate(() => { throw new Error('private@example.test') })", 'UNCAUGHT_EXCEPTION'],
  ]) {
    const script = `import {installFatalAlerts} from ${JSON.stringify(module)};
      installFatalAlerts({notify: async (event) => console.log('Attempt',event.code)}); ${program};`;
    await assert.rejects(
      promisify(execFile)(process.execPath, ['--input-type=module', '-e', script]),
      (error) => {
        assert.equal(error.code, 1);
        assert.match(error.stderr, new RegExp(`\\[alert\\] kind=crash code=${code}`));
        assert.match(error.stdout, new RegExp(`Attempt ${code}`));
        assert.doesNotMatch(error.stdout + error.stderr, /private@example\.test/);
        return true;
      }
    );
  }
});

test('only the owner can read problem counts and send a test alert, with a clear SMTP failure reason', async (t) => {
  const alerts = createAlerts({
    env: { ALERTS_ENABLED: 'true' },
    store: {
      async problems() {
        return [];
      },
    },
  });
  let testAlerts = alerts;
  const server = createApp({
    db: {},
    recoveryOptions: null,
    authStore: {
      async session(hash) {
        return {
          id: 1,
          active: true,
          role: hash === ownerHash ? 'admin' : 'user',
          permissions: ['money'],
        };
      },
    },
    alerts: { alertOwner: (...args) => testAlerts.alertOwner(...args), problems: alerts.problems },
  }).listen(0, '127.0.0.1');
  const { tokenHash } = await import('../../server/src/modules/auth/passwords.js');
  const ownerHash = tokenHash('a'.repeat(64));
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const url = 'http://127.0.0.1:' + server.address().port + '/api/admin/alerts';
  const request = (token, test = false) =>
    fetch(url + (test ? '/test' : ''), {
      method: test ? 'POST' : 'GET',
      headers: {
        cookie: 'daywell_session=' + token.repeat(64),
        'content-type': 'application/json',
      },
      body: test ? '{}' : undefined,
    });
  for (const action of [false, true]) assert.equal((await request('b', action)).status, 403);
  assert.deepEqual(await (await request('a')).json(), { problems: [] });
  const missing = await request('a', true);
  assert.equal(missing.status, 409);
  assert.deepEqual(await missing.json(), {
    code: 'smtp_missing',
    error: 'SMTP is not configured.',
  });
  const delivered = [];
  testAlerts = createAlerts({
    env: { ALERTS_ENABLED: 'true', SMTP_HOST: 'fixture', SMTP_FROM: 'sender@test.local' },
    store: {
      async record(_event, time) {
        return { email: true, count: 1, first: time, last: time };
      },
    },
    spool: {
      async budget() {
        return 'send';
      },
    },
    async send(_to, message) {
      delivered.push(message);
      return true;
    },
  });
  assert.deepEqual(await (await request('a', true)).json(), { status: 'sent' });
  assert.equal(delivered.length, 1);
  assert.match(delivered[0].subject, /Test alert/);
});
