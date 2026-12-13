import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../../server/src/app.js';
import { tokenHash } from '../../server/src/modules/auth/passwords.js';

const chat = {
  question: 'weekly report',
  language: 'en',
  avatar: 'sage',
  start: '2026-12-01',
  end: '2026-12-06',
};
const receipt = {
  image: Buffer.from([255, 216, 255, 0, 255, 217]).toString('base64'),
  language: 'ar',
};
const speech = { text: 'Hello', language: 'en' };
const member = (id, options) => ({
  id,
  role: 'user',
  name: 'Member',
  email: 'member' + id + '@example.test',
  permissions: ['money', 'tasks', 'assistant'],
  active: true,
  email_verified: true,
  payment_status: 'unpaid',
  ...options,
});

function paymentDatabase(users) {
  const rows = [];
  let tail = Promise.resolve();
  const stats = { updates: 0 };
  async function query(sql, values = []) {
    if (sql.startsWith('INSERT INTO payment_requests')) {
      const [user_id, plan_length, method, amount_usd, reference, note] = values;
      const id = rows.length + 1;
      rows.push({
        id,
        user_id,
        plan_length,
        method,
        amount_usd,
        reference,
        note,
        status: 'pending',
      });
      return [{ insertId: id }];
    }
    if (sql.includes('FROM payment_requests WHERE user_id=?'))
      return [rows.filter((row) => row.user_id === values[0])];
    if (sql.includes('FROM payment_requests p JOIN users'))
      return [rows.filter((row) => row.status === 'pending')];
    if (sql.startsWith('SELECT user_id FROM payment_requests'))
      return [rows.filter((row) => row.id === +values[0])];
    if (sql.startsWith('SELECT status,plan_length FROM payment_requests'))
      return [rows.filter((row) => row.id === +values[0] && row.user_id === values[1])];
    if (sql.startsWith('SELECT id FROM users WHERE id=?'))
      return [[users.get(+values[0])].filter(Boolean)];
    if (
      sql.startsWith('SELECT id,name,email,role') ||
      sql.startsWith('SELECT plan_expires_at FROM users')
    )
      return [[users.get(+values[0])].filter(Boolean)];
    if (sql.startsWith('UPDATE users SET payment_status=')) {
      const [payment_status, plan_expires_at, id] = sql.includes("'paid'")
        ? ['paid', ...values]
        : values;
      Object.assign(users.get(+id), { payment_status, plan_expires_at });
      stats.updates++;
      return [{ affectedRows: 1 }];
    }
    if (sql.startsWith('UPDATE payment_requests')) {
      const [status, handled_by, id, user] = values;
      const row = rows.find((item) => item.id === +id && item.user_id === user);
      Object.assign(row, { status, handled_by });
      return [{ affectedRows: 1 }];
    }
    throw new Error('Unexpected SQL ' + sql);
  }
  return {
    query,
    stats,
    rows,
    async getConnection() {
      let unlock;
      return {
        query,
        async beginTransaction() {
          const previous = tail;
          tail = new Promise((resolve) => {
            unlock = resolve;
          });
          await previous;
        },
        async commit() {},
        async rollback() {},
        release: () => unlock(),
      };
    },
  };
}

async function fixture(t, enabled = true) {
  const users = new Map(
    [
      member(1),
      member(2, { payment_status: 'paid', plan_expires_at: '2099-01-01 00:00:00' }),
      member(3, { payment_status: 'paid', plan_expires_at: '2000-01-01 00:00:00' }),
      member(4, { role: 'admin', permissions: [] }),
      member(5, { access_expires_at: '2000-01-01 00:00:00' }),
      member(6, { payment_status: 'paid', permissions: ['money'] }),
    ].map((user) => [user.id, user])
  );
  const authStore = {
    session: async (hash) =>
      [...users.values()].find(({ id }) => tokenHash(String(id).repeat(64)) === hash),
  };
  const db = paymentDatabase(users);
  const counts = { gemini: 0, speech: 0, reserve: 0, mail: 0 };
  const env = {
    PLANS_ENABLED: String(enabled),
    COMPANION_AI_ENABLED: 'true',
    GEMINI_API_KEY: 'fixture',
    COMPANION_VOICE_ENABLED: 'true',
    OPENAI_API_KEY: 'fixture',
    PRO_PRICE_MONTH_USD: '4.50',
    PRO_PRICE_YEAR_USD: '39',
    SMTP_HOST: 'mail.example.test',
    SMTP_FROM: 'owner@example.test',
  };
  const server = createApp({
    db,
    authStore,
    recoveryOptions: null,
    paymentOptions: {
      env,
      now: () => Date.parse('2026-12-13T00:00:00Z'),
      mail: async () => {
        counts.mail++;
      },
    },
    companionOptions: {
      env,
      loadData: async () => ({ settings: {}, tasks: [], entries: [] }),
      usage: {
        reserve: async () => {
          counts.reserve++;
          return true;
        },
        refundReceipt: async () => {},
      },
      fetchAI: async () => {
        counts.gemini++;
        return new Response(null, { status: 429 });
      },
    },
    speechOptions: {
      env,
      fetchSpeech: async () => {
        counts.speech++;
        return new Response(new Uint8Array([1, 2, 3]), {
          headers: { 'Content-Type': 'audio/mpeg' },
        });
      },
    },
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const call = (id, path, method = 'GET', body) =>
    fetch('http://127.0.0.1:' + server.address().port + '/api' + path, {
      method,
      headers: {
        Cookie: 'daywell_session=' + String(id).repeat(64),
        'Content-Type': 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  return { call, counts, users, db };
}

test('Free and expired Pro use local reports and AI routes consume no allowance', async (t) => {
  const { call, counts } = await fixture(t);
  for (const id of [1, 3]) {
    const cap = await (await call(id, '/companion/ai')).json();
    assert.equal(cap.reason, 'plan_required');
    assert.equal(cap.plan, 'free');
    assert.equal(cap.aiAllowed, false);
    for (const [route, body, message] of [
      ['receipt', receipt, 'الذكاء الاصطناعي من ضمن يومِه Pro.'],
      ['speech', speech, 'AI is part of Yawmeh Pro.'],
    ]) {
      const response = await call(id, '/companion/' + route, 'POST', body);
      assert.equal(response.status, 402);
      assert.deepEqual(await response.json(), {
        code: 'plan_required',
        plan: 'free',
        error: message,
      });
    }
    for (const body of [
      chat,
      { ...chat, question: 'report', reportArea: 'money', reportFormat: 'analysis' },
    ]) {
      const response = await call(id, '/companion/chat', 'POST', body);
      assert.equal(response.status, 200);
      const plain = await response.json();
      assert.equal(plain.ai, false);
      assert.equal(plain.reason, 'plan_required');
      assert.equal(plain.engine, 'local');
      assert.ok(body.reportArea ? plain.story : plain.answer);
    }
  }
  assert.deepEqual(counts, { gemini: 0, speech: 0, reserve: 0, mail: 0 });
  assert.equal((await call(1, '/auth/me')).status, 200);
  assert.equal((await call(5, '/auth/me')).status, 403);
});

test('Pro with the owner switch and the admin pass plan gating, with the old provider errors', async (t) => {
  const { call, counts } = await fixture(t);
  for (const id of [2, 4]) {
    const caps = await (await call(id, '/companion/ai')).json();
    assert.equal(caps.plan, 'pro');
    assert.equal(caps.available, true);
    assert.equal((await call(id, '/companion/speech', 'POST', speech)).status, 200);
    for (const [path, body] of [
      ['chat', chat],
      ['receipt', receipt],
    ]) {
      const result = await call(id, '/companion/' + path, 'POST', body);
      assert.equal(result.status, 503);
      assert.equal((await result.json()).code, 'provider_quota');
    }
  }
  const response = await call(6, '/companion/receipt', 'POST', receipt);
  assert.equal(response.status, 403);
  assert.equal((await response.json()).code, 'assistant_disabled');
  assert.deepEqual(counts, { gemini: 4, speech: 2, reserve: 4, mail: 0 });
});

test('disabled rollout keeps legacy AI and account access regardless of plan and assistant permission', async (t) => {
  const { call, counts } = await fixture(t, false);
  for (const id of [1, 3, 6]) {
    const caps = await (await call(id, '/companion/ai')).json();
    assert.equal(caps.plansEnabled, false);
    assert.equal(caps.available, true);
    assert.equal((await call(id, '/companion/speech', 'POST', speech)).status, 200);
    for (const [path, body] of [
      ['chat', chat],
      ['receipt', receipt],
    ]) {
      const result = await call(id, '/companion/' + path, 'POST', body);
      assert.equal((await result.json()).code, 'provider_quota');
    }
    assert.equal((await call(id, '/plans/payment-requests')).status, 404);
  }
  assert.equal((await call(5, '/auth/me')).status, 403);
  assert.deepEqual(counts, { gemini: 6, speech: 3, reserve: 6, mail: 0 });
});

test('manual requests are private, priced on the server and extended exactly once under concurrent approval', async (t) => {
  const { call, counts, db, users } = await fixture(t);
  users.get(1).plan_expires_at = '2027-01-31 16:24:00';
  const payment = { plan_length: 'month', method: 'whish', reference: 'Transfer-101' };
  assert.equal(
    (await call(1, '/plans/payment-requests', 'POST', { ...payment, amount_usd: 0 })).status,
    400
  );
  const created = await call(1, '/plans/payment-requests', 'POST', payment);
  assert.equal(created.status, 201);
  const { id } = await created.json();
  const read = (who) => call(who, '/plans/payment-requests').then((r) => r.json());
  assert.equal((await read(1)).requests[0].amount_usd, '4.50');
  assert.deepEqual((await read(2)).requests, []);
  const endpoint = '/admin/payment-requests/' + id;
  assert.equal((await call(2, endpoint, 'PATCH', { status: 'approved' })).status, 403);
  assert.equal((await call(2, '/admin/payment-requests')).status, 403);
  const confirmations = await Promise.all(
    [1, 2].map(() => call(4, endpoint, 'PATCH', { status: 'approved' }))
  );
  assert.deepEqual(
    confirmations.map((response) => response.status),
    [200, 200]
  );
  assert.equal(users.get(1).plan_expires_at, '2027-02-28 16:24:00');
  assert.equal(users.get(1).payment_status, 'paid');
  assert.equal(db.stats.updates, 1);
  assert.equal(db.rows[0].handled_by, 4);
  assert.equal(counts.mail, 1);
  assert.equal((await call(4, endpoint, 'PATCH', { status: 'rejected' })).status, 409);
  const expired = await call(3, '/plans/payment-requests', 'POST', {
    ...payment,
    plan_length: 'year',
  });
  assert.equal(expired.status, 201);
  assert.equal(
    (
      await call(4, '/admin/payment-requests/' + (await expired.json()).id, 'PATCH', {
        status: 'approved',
      })
    ).status,
    200
  );
  assert.equal(users.get(3).plan_expires_at, '2027-12-13 00:00:00');
  assert.equal((await call(4, '/admin/users/3/plan', 'PATCH', { action: 'free' })).status, 200);
  assert.equal((await call(3, '/auth/me')).status, 200);
  assert.equal(users.get(3).plan_expires_at, null);
});

test('payment submissions are limited per member', async (t) => {
  const { call } = await fixture(t);
  const body = { plan_length: 'month', method: 'cash', reference: 'Cash received' };
  for (let i = 0; i < 5; i++)
    assert.equal((await call(1, '/plans/payment-requests', 'POST', body)).status, 201);
  assert.equal((await call(1, '/plans/payment-requests', 'POST', body)).status, 429);
  assert.equal((await call(2, '/plans/payment-requests', 'POST', body)).status, 201);
});
