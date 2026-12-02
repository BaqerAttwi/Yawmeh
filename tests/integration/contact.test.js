import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../../server/src/app.js';
import { tokenHash } from '../../server/src/modules/auth/passwords.js';

const draft = {
  name: ' Test Visitor ',
  email: 'visitor@example.test',
  topic: 'help',
  message: ' A sample question ',
};
const accounts = {
  [tokenHash('a'.repeat(64))]: {
    id: 1,
    role: 'admin',
    name: 'Owner',
    active: true,
    email: 'owner@example.test',
  },
  [tokenHash('b'.repeat(64))]: {
    id: 2,
    role: 'user',
    name: 'Member',
    active: true,
    email: 'member@example.test',
    permissions: [],
  },
};

async function start(t, contactOptions = { env: {} }) {
  const messages = [];
  const db = {
    async execute(sql, args) {
      if (sql.startsWith('INSERT INTO contact_messages')) {
        const [name, email, topic, message] = args;
        const id = messages.length + 1;
        messages.unshift({
          id,
          created_at: '2026-12-02T16:00:00Z',
          name,
          email,
          topic,
          message,
          handled: 0,
        });
        return [{ insertId: id }];
      }
      if (sql.startsWith('UPDATE contact_messages')) {
        const row = messages.find(({ id }) => id === Number(args[0]));
        if (row) row.handled = 1;
        return [{ affectedRows: Number(!!row) }];
      }
      assert.fail('Unexpected execute');
    },
    async query(sql) {
      assert.match(sql, /FROM contact_messages ORDER BY created_at DESC,id DESC$/);
      return [messages];
    },
  };
  const server = createApp({
    db,
    authStore: { session: async (hash) => accounts[hash] },
    trustProxy: false,
    recoveryOptions: null,
    contactOptions,
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const request = (path, options) =>
    fetch('http://127.0.0.1:' + server.address().port + path, options);
  const post = (body) =>
    request('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  return { messages, request, post };
}

test('contact rejects invalid public submissions and a filled honeypot', async (t) => {
  const { messages, post } = await start(t);
  for (const body of [
    { ...draft, message: 'x'.repeat(1001) },
    { ...draft, email: 'wrong' },
    { ...draft, website: 'robot' },
  ]) {
    assert.equal((await post(body)).status, 400);
  }
  assert.equal(messages.length, 0);
});

test('contact saves up to three messages per IP and skips mailing without SMTP', async (t) => {
  const { messages, post } = await start(t, {
    env: {},
    deliver: () => assert.fail('SMTP is disabled'),
  });
  for (let i = 0; i < 3; i++) assert.equal((await post({ ...draft, website: '' })).status, 201);
  const limited = await post(draft);
  assert.equal(limited.status, 429);
  assert.equal((await limited.json()).code, 'contact_rate_limit');
  assert.equal(messages.length, 3);
  assert.equal(messages[0].name, 'Test Visitor');
  assert.equal(messages[0].message, 'A sample question');
});

test('the inbox is owner-only and notifications follow successful storage', async (t) => {
  let notified = 0;
  const { messages, post, request } = await start(t, {
    env: {
      SMTP_HOST: 'smtp.example.test',
      SMTP_FROM: 'yawmeh@example.test',
      OWNER_EMAIL: 'owner@example.test',
    },
    deliver: async (to, mail) => {
      assert.equal(to, 'owner@example.test');
      assert.equal(messages.length, ++notified);
      assert.match(mail.subject, /New Yawmeh contact message/);
      assert.doesNotMatch(mail.text, /A sample question|visitor@example/);
      if (notified === 1) throw Error('Simulated SMTP failure');
      return true;
    },
  });
  t.mock.method(console, 'warn', (message) =>
    assert.equal(message, '[contact] owner notification failed')
  );
  assert.equal((await post(draft)).status, 201);
  assert.equal((await post({ ...draft, topic: 'project' })).status, 201);
  assert.equal(notified, 2);
  const path = '/api/admin/contact-messages';
  const owner = { Cookie: 'daywell_session=' + 'a'.repeat(64) };
  const member = { Cookie: 'daywell_session=' + 'b'.repeat(64) };
  const patch = (id, headers) =>
    request(path + '/' + id, {
      method: 'PATCH',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: '{}',
    });
  assert.equal((await request(path)).status, 401);
  assert.equal((await request(path, { headers: member })).status, 403);
  assert.equal((await patch(1, member)).status, 403);
  const list = await request(path, { headers: owner });
  assert.equal(list.status, 200);
  assert.deepEqual(
    (await list.json()).messages.map(({ id }) => id),
    [2, 1]
  );
  assert.equal((await patch(2, owner)).status, 200);
  assert.equal(messages[0].handled, 1);
  assert.equal((await patch(200, owner)).status, 404);
});
