import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../../server/src/app.js';
import { launchHealth } from '../../server/src/modules/system/launch-health.js';
import { once } from 'node:events';

test('open signup requires verification and password confirmation deletes all sessions', async (t) => {
  const users = [],
    sessions = new Map(),
    notifications = [];
  let proof;
  const store = {
    launchSettings: async () => ({ signup_mode: 'open' }),
    create: async (values) => {
      users.push({ ...values, id: 1, role: 'user' });
      return 1;
    },
    issueVerification: async (id, hash) => {
      proof = hash;
    },
    verifyEmail: async (hash) => {
      if (hash !== proof) return false;
      proof = null;
      users[0].email_verified = true;
      return { active: true };
    },
    findByEmail: async (email) => users.find((user) => user.email === email),
    session: async (hash) => (sessions.has(hash) ? users[0] : null),
    createSession: async (hash) => {
      sessions.set(hash, 1);
      return true;
    },
    deleteSession: async (hash) => sessions.delete(hash),
    remove: async (id, email, expected) => {
      assert.equal(id, 1);
      assert.equal(email, 'member@test.local');
      assert.equal(expected.password_hash, users[0].password_hash);
      sessions.clear();
      users.length = 0;
      return true;
    },
  };
  let token;
  const server = createApp({
    db: {},
    authStore: store,
    recoveryOptions: null,
    signupOptions: {
      notifyOwner: async (name) => notifications.push(name),
      sendGreeting: async (email, name, value) => {
        token = value;
        return true;
      },
    },
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const base = 'http://127.0.0.1:' + server.address().port + '/api/auth';
  function call(path, method = 'GET', body, cookie) {
    return fetch(base + path, {
      method,
      headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: body && JSON.stringify(body),
    });
  }
  const credentials = { email: 'member@test.local', password: 'OnlyLocal123!' };
  const created = await call('/signup', 'POST', { name: 'Test Member', ...credentials });
  assert.equal(created.status, 201);
  assert.equal((await created.json()).approvalRequired, false);
  assert.deepEqual(notifications, ['Test Member']);
  assert.equal((await call('/login', 'POST', credentials)).status, 403);
  assert.deepEqual(await (await call('/verify-email', 'POST', { token })).json(), {
    verified: true,
    active: true,
  });
  async function login() {
    const response = await call('/login', 'POST', credentials);
    assert.equal(response.status, 200);
    return response.headers.get('set-cookie').split(';')[0];
  }
  const first = await login(),
    second = await login();
  assert.equal((await call('/account', 'DELETE', { password: 'wrong' }, first)).status, 400);
  assert.equal(
    (await call('/account', 'DELETE', { password: credentials.password }, first)).status,
    200
  );
  assert.equal((await call('/me', 'GET', null, second)).status, 401);
});

test('health exposes reachability and throttles database and repeated server alerts separately', async (t) => {
  let failed = false;
  const mail = [],
    db = {
      query: async () => {
        if (failed) throw new Error('private details');
        return [[]];
      },
    };
  const health = launchHealth(db, {
    env: {
      SMTP_HOST: 'smtp.test',
      SMTP_FROM: 'sender@test.local',
      OWNER_EMAIL: 'owner@test.local',
    },
    send: async (to, message) => {
      mail.push({ to, message });
      return true;
    },
  });
  const store = { session: async () => ({ id: 1, role: 'admin', active: true }) };
  const server = createApp({ db, authStore: store, recoveryOptions: null, health }).listen(
    0,
    '127.0.0.1'
  );
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const url = 'http://127.0.0.1:' + server.address().port + '/health';
  assert.deepEqual(await (await fetch(url)).json(), { database: true });
  failed = true;
  for (let i = 0; i < 7; i++) {
    const response = await fetch(url);
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { database: false });
  }
  assert.equal(mail.length, 2);
  assert.ok(mail.every((entry) => entry.to === 'owner@test.local'));
  assert.doesNotMatch(JSON.stringify(mail), /private details/);
});
test('owner settings and verified-member approval are restricted to the owner with one approval email', async (t) => {
  const owner = {
    id: 1,
    name: 'Owner',
    email: 'owner@test.local',
    role: 'admin',
    active: true,
    permissions: [],
  };
  const member = {
    id: 2,
    name: 'Member',
    email: 'member@test.local',
    role: 'user',
    active: true,
    permissions: ['money'],
    email_verified: true,
  };
  const pending = {
    ...member,
    id: 3,
    name: 'Pending',
    email: 'pending@test.local',
    active: false,
    email_verified: false,
  };
  const { tokenHash } = await import('../../server/src/modules/auth/passwords.js');
  const ownerToken = 'a'.repeat(64),
    memberToken = 'b'.repeat(64);
  let settings = { signup_mode: 'approval', chat_daily: 10, receipt_daily: 10, global_daily: 100 };
  const mail = [];
  const store = {
    session: async (hash) =>
      hash === tokenHash(ownerToken) ? owner : hash === tokenHash(memberToken) ? member : null,
    findById: async (id) => (id === pending.id ? pending : null),
    launchSettings: async () => settings,
    saveLaunchSettings: async (value) => {
      settings = value;
    },
    launchAIStatus: async () => ({ total: 5, chat: 3, receipt: 2 }),
    update: async (id, update) => {
      if (id !== pending.id) return false;
      const approval = !pending.active && update.active ? { ...pending } : null;
      Object.assign(pending, update);
      return { approval };
    },
  };
  const server = createApp({
    db: {},
    authStore: store,
    recoveryOptions: null,
    signupOptions: {
      sendApproval: async (...args) => {
        mail.push(args);
        return true;
      },
    },
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  function call(path, method = 'GET', body, token = ownerToken) {
    return fetch('http://127.0.0.1:' + server.address().port + '/api/admin' + path, {
      method,
      headers: { 'content-type': 'application/json', cookie: 'daywell_session=' + token },
      body: body && JSON.stringify(body),
    });
  }
  assert.equal((await call('/launch-settings', 'GET', null, memberToken)).status, 403);
  assert.deepEqual(await (await call('/launch-settings')).json(), {
    settings,
    ai: { total: 5, chat: 3, receipt: 2 },
  });
  const open = {
    signup_mode: 'open',
    ai_user_daily: 7,
    chat_daily: 1,
    receipt_daily: 2,
    global_daily: 3,
  };
  assert.equal(
    (await call('/launch-settings', 'PUT', { ...open, ai_user_daily: 101 })).status,
    400
  );
  assert.equal((await call('/launch-settings', 'PUT', open, memberToken)).status, 403);
  assert.equal((await call('/launch-settings', 'PUT', { ...open, chat_daily: -1 })).status, 400);
  assert.deepEqual((await (await call('/launch-settings', 'PUT', open)).json()).settings, open);
  const grant = { permissions: ['money'], active: true };
  assert.equal((await call('/users/3', 'PATCH', grant)).status, 400);
  pending.email_verified = true;
  assert.equal((await (await call('/users/3', 'PATCH', grant)).json()).approval, 'sent');
  assert.equal((await (await call('/users/3', 'PATCH', grant)).json()).approval, undefined);
  assert.deepEqual(mail, [[pending.email, pending.name]]);
});
