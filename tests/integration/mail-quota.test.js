import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../../server/src/app.js';
import { mysqlAuthStore } from '../../server/src/modules/auth/auth.js';
import { cleanupSignups } from '../../server/src/modules/auth/signup-cleanup.js';
import { signupMessage } from '../../shared/signup-messages.js';
import { mailStatus, sendQuotaMail } from '../../server/src/modules/reminders/mail-usage.js';

function mailFixture() {
  const row = { sent: 0, consecutive_failures: 0, quota_full: 0, normal_logged: 0 };
  const db = {
    async query(sql, params) {
      if (sql.includes('GET_LOCK')) return [[{ acquired: 1 }]];
      if (sql.includes('UTC_DATE() AS day')) return [[{ day: '2026-12-14' }]];
      if (sql.includes('last_error_at IS NOT NULL')) return [[row.last_error_at ? row : undefined]];
      if (sql.startsWith('SELECT')) return [[row]];
      if (sql.includes('sent=sent+1')) {
        row.sent++;
        row.consecutive_failures = 0;
      }
      if (sql.includes('failed=failed+1')) {
        row.consecutive_failures++;
        row.last_error_code = params[0];
        row.last_error_at = '2026-12-14 10:00:00';
        if (params[1]) row.quota_full = 1;
      }
      if (sql.includes('normal_logged=1')) row.normal_logged = 1;
      return [];
    },
    async getConnection() {
      return { query: db.query, release() {} };
    },
  };
  return { db, row };
}

const accept = async () => ({ accepted: ['test@example.com'] });

test('normal mail stops at 80 percent while critical mail can use the rest', async () => {
  const { db, row } = mailFixture();
  const options = { db, env: { MAIL_DAILY_LIMIT: '5' } };
  for (let i = 0; i < 4; i++) assert.equal((await sendQuotaMail(accept, options)).status, 'sent');
  const skipped = () => assert.fail('SMTP should not be called');
  assert.equal((await sendQuotaMail(skipped, options)).status, 'reserved_for_critical');
  assert.equal((await sendQuotaMail(accept, { ...options, priority: 'critical' })).status, 'sent');
  assert.equal(
    (await sendQuotaMail(skipped, { ...options, priority: 'critical' })).status,
    'quota_full'
  );
  assert.equal(row.sent, 5);
});

test('SMTP quota keeps signup pending, hides address existence on resend, and retries after reset', async (t) => {
  const { db, row } = mailFixture();
  const env = {
    SMTP_HOST: 'smtp.test',
    SMTP_FROM: 'sender@test.local',
    APP_ORIGIN: 'https://yawmeh.test',
  };
  let member,
    attempts = 0,
    issued = 0;
  const status = () => mailStatus(db, env);
  const store = {
    async create(value) {
      member = { ...value, id: 1 };
      return member.id;
    },
    async findByEmail(email) {
      return member?.email === email ? member : null;
    },
    async issueVerification() {
      issued++;
    },
    async recordVerificationDelivery(_id, sent) {
      member.verification_pending = !sent;
    },
    async pendingVerifications() {
      return member.verification_pending ? [member] : [];
    },
    async listUnverified() {
      return [];
    },
    mailStatus: status,
  };
  const sendGreeting = async () =>
    (
      await sendQuotaMail(
        async () => {
          attempts++;
          if (attempts === 1)
            throw Object.assign(new Error('daily_quota_exceeded'), { responseCode: 429 });
          return accept();
        },
        { db, env, priority: 'critical' }
      )
    ).status === 'sent';
  const server = createApp({
    db,
    authStore: store,
    recoveryOptions: null,
    signupOptions: { env, sendGreeting, notifyOwner: async () => {} },
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  const post = (path, input) =>
    fetch(base + '/api/auth/' + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
    });
  const email = 'new@test.local';
  const signup = await post('signup', { email, name: 'Member', password: 'LocalExample123!' });
  assert.equal(signup.status, 201);
  assert.notEqual((await signup.json()).greeting, 'sent');
  assert.equal(member.verification_pending, true);
  assert.equal((await (await fetch(base + '/api/auth/options')).json()).mailBusy, true);
  const health = await fetch(base + '/health/mail');
  assert.equal(health.status, 503);
  assert.deepEqual(await health.json(), { ok: false });
  for (const address of [email, 'unknown@test.local']) {
    const response = await post('resend-verification', { email: address });
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      code: 'mail_busy',
      error: signupMessage('mail_busy', 'en'),
      contact: '/contact',
    });
  }
  const run = () => cleanupSignups(store, { env, status, sendGreeting });
  await run();
  assert.equal(attempts, 1);
  row.quota_full = 0;
  await run();
  assert.equal(attempts, 2);
  assert.equal(issued, 2);
  assert.equal(member.verification_pending, false);
  assert.deepEqual(await (await fetch(base + '/health/mail')).json(), { ok: true });
});

test('mail becomes unhealthy after five failed sends and recovers after one success', async () => {
  const { db } = mailFixture();
  const options = { db, env: {} };
  const reject = async () => {
    throw Object.assign(new Error('Connection refused'), { code: 'ECONNECTION' });
  };
  for (let i = 0; i < 5; i++) {
    assert.equal((await mailStatus(db, options.env)).ok, true);
    await assert.rejects(sendQuotaMail(reject, options), /Connection refused/);
  }
  assert.equal((await mailStatus(db, options.env)).ok, false);
  await sendQuotaMail(accept, options);
  assert.equal((await mailStatus(db, options.env)).ok, true);
});

test('cleanup uses the seven-day retention window for never-sent mail', async () => {
  let hours = 48;
  const db = {
    async query(sql) {
      assert.match(sql, /verification_sent_at IS NOT NULL.+INTERVAL 48 HOUR/);
      const days = Number(
        sql.match(
          /verification_sent_at IS NULL AND created_at<=CURRENT_TIMESTAMP-INTERVAL (\d+) DAY/
        )[1]
      );
      return [hours >= days * 24 ? [{ id: 1, email: 'pending@test.local' }] : []];
    },
  };
  const store = mysqlAuthStore(db);
  store.remove = async () => true;
  assert.equal((await cleanupSignups(store, { env: {} })).removed, 0);
  hours = 7 * 24;
  assert.equal((await cleanupSignups(store, { env: {} })).removed, 1);
});
