import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../../server/src/app.js';
import { launchHealth } from '../../server/src/modules/system/launch-health.js';
import { once } from 'node:events';
import { cleanupSignups } from '../../server/src/modules/auth/signup-cleanup.js';
import { tokenHash } from '../../server/src/modules/auth/passwords.js';
import {
  recordSignupActivity,
  signupOverview,
} from '../../server/src/modules/auth/signup-activity.js';

test('signup milestones and attack thresholds alert once without changing signup mode', async () => {
  const counts = new Map(),
    claimed = new Set(),
    messages = [];
  const db = {
    async query(sql, args = []) {
      if (sql.startsWith('INSERT INTO signup_activity')) {
        for (const reason of args.length === 3 ? [args[1], 'blocked'] : [args[1]])
          counts.set(reason, (counts.get(reason) || 0) + 1);
        return [{}];
      }
      if (sql.startsWith('UPDATE signup_activity')) {
        const [, reason, limit] = args;
        if ((counts.get(reason) || 0) <= limit || claimed.has(reason)) return [{ affectedRows: 0 }];
        claimed.add(reason);
        return [{ affectedRows: 1 }];
      }
      if (sql.includes('FROM launch_settings'))
        return [[{ signup_mode: 'open', signup_blocked_alert: 200 }]];
      if (sql.startsWith('SELECT email FROM users')) return [[{ email: 'owner@test.local' }]];
      if (sql.startsWith('SELECT reason,SUM'))
        return [
          [...counts.entries()].map(([reason, value]) => ({
            reason,
            today: value,
            week: value,
            hour: value,
          })),
        ];
      if (sql.startsWith('SELECT DISTINCT')) return [[{ id: 3, kind: 'ip' }]];
      assert.fail('Unexpected query, including any attempt to change signup mode');
    },
  };
  const now = new Date('2026-12-13T18:30:00.000Z');
  const options = {
    now,
    env: { SMTP_FROM: 'sender@test.local', SMTP_HOST: 'smtp.test' },
    send: async (to, message) => {
      messages.push({ to, message });
      return true;
    },
  };
  for (let i = 0; i < 500; i++) await recordSignupActivity(db, 'success', options);
  assert.equal(messages.length, 1);
  assert.equal((await signupOverview(db, now)).attack, false);
  for (let i = 0; i < 200; i++) await recordSignupActivity(db, 'bot', options);
  assert.equal(messages.length, 1);
  await recordSignupActivity(db, 'ip', options);
  await recordSignupActivity(db, 'honeypot', options);
  assert.equal(messages.length, 2);
  const result = await signupOverview(db, now);
  assert.equal(result.signupMode, 'open');
  assert.equal(result.attack, true);
  assert.equal(result.today, 500);
  assert.deepEqual(result.blockedToday, { bot: 200, device: 0, ip: 1, disposable: 0, honeypot: 1 });
  assert.deepEqual(result.suspicious, [{ id: 3, kind: 'ip' }]);
});

test('signup and resend validate Turnstile before writing; a honeypot receives the normal response', async (t) => {
  let created = 0,
    verified = 0,
    calls = 0;
  const store = {
    findByEmail: async () => null,
    create: async () => ++created,
    issueVerification: async () => {
      verified++;
    },
  };
  const server = createApp({
    db: {},
    authStore: store,
    recoveryOptions: null,
    signupOptions: {
      env: {
        TURNSTILE_SITE_KEY: 'site-fixture',
        TURNSTILE_SECRET_KEY: 'secret-fixture',
        APP_ORIGIN: 'https://yawmeh.test',
      },
      fetchTurnstile: async (url, options) => {
        calls++;
        assert.equal(url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
        const body = JSON.parse(options.body);
        assert.equal(body.secret, 'secret-fixture');
        if (body.response === 'unreachable') throw new Error('network');
        return Response.json({
          success: body.response === 'valid',
          action: 'signup',
          hostname: 'yawmeh.test',
        });
      },
      sendGreeting: async () => true,
      notifyOwner: async () => {},
    },
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const url = 'http://127.0.0.1:' + server.address().port;
  const send = (path, input) =>
    fetch(url + '/api/auth/' + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
    });
  const input = { name: 'Example', email: 'sample@test.local', password: 'LocalExample123!' };
  assert.equal((await send('signup', { ...input, website: 'bot' })).status, 201);
  assert.equal(calls, 0);
  assert.equal(created, 0);
  for (const [i, token] of [undefined, 'bad'].entries()) {
    const response = await send('signup', {
      ...input,
      email: `example${i}@test.local`,
      turnstileToken: token,
      language: 'ar',
    });
    assert.equal(response.status, 400);
    assert.match((await response.json()).error, /روبوت/);
  }
  assert.equal(created, 0);
  assert.equal(
    (await send('resend-verification', { email: input.email, turnstileToken: 'valid' })).status,
    400,
    'signup tokens cannot be used to resend'
  );
  const frame = await fetch(url + '/api/auth/human-check?action=signup');
  assert.match(
    frame.headers.get('content-security-policy'),
    /frame-src https:\/\/challenges\.cloudflare\.com/
  );
  assert.doesNotMatch(await frame.text(), /secret-fixture/);
  assert.doesNotMatch(
    (await fetch(url + '/sign-in')).headers.get('content-security-policy'),
    /cloudflare/
  );
  assert.equal((await send('signup', { ...input, turnstileToken: 'valid' })).status, 201);
  assert.equal(created, 1);
  assert.equal(verified, 1);
  const disposable = await send('signup', {
    ...input,
    email: 'temp@mailinator.com',
    turnstileToken: 'valid',
    language: 'ar',
  });
  assert.equal(disposable.status, 400);
  assert.deepEqual(await disposable.json(), {
    code: 'signup_disposable',
    error: 'استعمل إيميلك الشخصي من فضلك.',
    contact: '/contact',
  });
});

test('unverified account cleanup sends one fresh reminder and releases expired addresses', async () => {
  let hours = 23;
  const users = new Map([[1, { name: 'Member', email: 'remind@test.local' }]]);
  const mail = [];
  let proof;
  const store = {
    async listUnverified(forRemoval) {
      return (forRemoval ? hours >= 48 : hours >= 24 && hours < 48 && !proof) && users.has(1)
        ? [{ id: 1, email: users.get(1).email }]
        : [];
    },
    async claimSignupReminder(id, hash) {
      proof = hash;
      return users.get(id);
    },
    async remove(id, email, _unused, expired) {
      assert.equal(expired, true);
      assert.equal(email, 'remind@test.local');
      return users.delete(id);
    },
  };
  const run = () =>
    cleanupSignups(store, {
      env: {
        APP_ORIGIN: 'https://yawmeh.test',
        SMTP_HOST: 'smtp.test',
        SMTP_FROM: 'sender@test.local',
      },
      send: async (...args) => {
        mail.push(args);
        return true;
      },
    });
  assert.deepEqual(await run(), { removed: 0, reminded: 0 });
  hours = 24;
  assert.deepEqual(await run(), { removed: 0, reminded: 1 });
  assert.match(mail[0][1].text, /removed tomorrow/);
  assert.equal(tokenHash(mail[0][1].text.match(/#verify=([0-9a-f]{64})/)[1]), proof);
  assert.deepEqual(await run(), { removed: 0, reminded: 0 });
  hours = 48;
  assert.deepEqual(await run(), { removed: 1, reminded: 0 });
  assert.equal(users.size, 0);
});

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
  const unverified = await call('/login', 'POST', { ...credentials, language: 'ar' });
  assert.equal(unverified.status, 403);
  assert.equal((await unverified.json()).code, 'email_not_verified');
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
    signupOverview: async () => ({ signupMode: settings.signup_mode }),
    setSignupMode: async (mode) => {
      settings.signup_mode = mode;
    },
    disable: async (id) => id === pending.id,
    remove: async (id, email) => id === pending.id && email === pending.email,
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
  assert.equal((await call('/signup-mode', 'PUT', { mode: 'open' }, memberToken)).status, 403);
  for (const mode of ['open', 'approval']) {
    assert.deepEqual(await (await call('/signup-mode', 'PUT', { mode })).json(), {
      signupMode: mode,
    });
    assert.equal((await (await call('/signup-overview')).json()).signupMode, mode);
  }
  assert.equal((await call('/users/bulk', 'POST', { action: 'delete', ids: [1, 3] })).status, 400);
  assert.equal(
    (await call('/users/bulk', 'POST', { action: 'delete', ids: [3] }, memberToken)).status,
    403
  );
  for (const action of ['disable', 'delete'])
    assert.deepEqual(await (await call('/users/bulk', 'POST', { action, ids: [3] })).json(), {
      changed: [3],
      failed: [],
    });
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
