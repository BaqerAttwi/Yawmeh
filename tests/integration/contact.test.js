import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../../server/src/app.js';
import { migrateContactMessages } from '../../server/src/modules/system/contact.js';
import { contactDatabase } from '../helpers/contact-db.js';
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
  const { db, rows: messages } = contactDatabase();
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
  const post = (body, headers = {}) =>
    request('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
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
  assert.equal(messages[0].handled, true);
  assert.equal((await patch(200, owner)).status, 404);
});

test('workspace messages authenticate, rate-limit per account, and never expose another account’s messages', async (t) => {
  const { post, request, messages } = await start(t);
  const owner = { Cookie: 'daywell_session=' + 'a'.repeat(64) };
  const member = { Cookie: 'daywell_session=' + 'b'.repeat(64) };
  const workspace = { workspace: true, topic: 'bug', message: 'Only the member should see this' };
  const context = { page: 'money', appBuild: '2026-12-03', lang: 'ar' };
  assert.equal((await post(workspace)).status, 401);
  assert.equal(
    (await post({ ...workspace, context: { ...context, amount: 20 } }, owner)).status,
    400
  );
  assert.equal(
    (await post({ ...workspace, name: 'Someone else', email: 'fake@example.test' }, owner)).status,
    400
  );
  assert.equal((await post({ ...workspace, context }, member)).status, 201);
  assert.equal(
    (await post({ ...workspace, topic: 'idea', message: 'Only the owner should see this' }, owner))
      .status,
    201
  );
  assert.equal((await post(draft)).status, 201);

  const mine = async (headers, path = '/api/contact/mine') =>
    (await request(path, { headers })).json();
  const memberRecord = messages.find((row) => row.user_id === 2);
  assert.deepEqual(
    [
      memberRecord.name,
      memberRecord.email,
      memberRecord.page,
      memberRecord.app_build,
      memberRecord.lang,
    ],
    ['Member', 'member@example.test', 'money', '2026-12-03', 'ar']
  );
  assert.equal(messages.find((row) => row.user_id === 1).page, null);
  const memberMessages = await mine(member, '/api/contact/mine?user_id=1');
  assert.deepEqual(
    memberMessages.messages.map(({ id }) => id),
    [memberRecord.id]
  );
  assert.deepEqual(
    (await mine(owner)).messages.map(({ message }) => message),
    ['Only the owner should see this']
  );
  assert.equal((await request('/api/contact/mine')).status, 401);
  assert.equal(
    (await request('/api/admin/contact-messages/count', { headers: member })).status,
    403
  );

  const patch = (value) =>
    request('/api/admin/contact-messages/' + memberRecord.id, {
      method: 'PATCH',
      headers: { ...owner, 'Content-Type': 'application/json' },
      body: JSON.stringify(value),
    });
  assert.equal((await patch({ received: true })).status, 200);
  assert.ok((await mine(member)).messages[0].received_at);
  assert.equal((await patch({ handled: true, reply: 'We’re looking into it.' })).status, 200);
  assert.equal(memberRecord.handled, true);
  assert.deepEqual(await mine(owner, '/api/admin/contact-messages/count'), { count: 2 });
  assert.equal((await mine(member)).messages[0].reply, 'We’re looking into it.');
  assert.equal((await patch({ handled: false })).status, 200);
  assert.equal(memberRecord.handled, false);
  assert.equal((await post(workspace, owner)).status, 429);
  assert.equal((await post(workspace, member)).status, 201);
});

test('contact migration adds the account link and message details once to a legacy table', async () => {
  const columns = new Map([['topic', "enum('help','project','other')"]]);
  const alter = [];
  const db = {
    async query(sql) {
      if (sql.includes('information_schema.COLUMNS')) {
        return [[...columns].map(([name, type]) => ({ name, type }))];
      }
      if (sql.includes('information_schema.REFERENTIAL_CONSTRAINTS'))
        return [alter.length ? [{}] : []];
      if (sql.trim().startsWith('CREATE TABLE IF NOT EXISTS contact_messages')) return [{}];
      assert.match(sql, /^ALTER TABLE contact_messages/);
      alter.push(sql);
      for (const match of sql.matchAll(/ADD COLUMN ([a-z_]+)/g)) columns.set(match[1], 'added');
      columns.set('topic', "enum('help','project','other','bug','question','idea')");
      return [{}];
    },
  };
  await migrateContactMessages(db);
  await migrateContactMessages(db);
  assert.equal(alter.length, 1);
  assert.match(alter[0], /ADD COLUMN user_id INT NULL/);
  assert.match(alter[0], /ADD COLUMN received_at TIMESTAMP NULL/);
  assert.match(alter[0], /FOREIGN KEY \(user_id\) REFERENCES users\(id\) ON DELETE CASCADE/);
});
