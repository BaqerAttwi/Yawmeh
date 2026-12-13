import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { createApp } from '../../server/src/app.js';
import { tokenHash } from '../../server/src/modules/auth/passwords.js';
import { mysqlCompanionUsage } from '../../server/src/modules/ai/companion-usage.js';
import { companionAILimits, companionAIAvailable } from '../../server/src/modules/ai/companion.js';

const input = {
  question: 'Please help me organize what I should do',
  language: 'en',
  avatar: 'sage',
  start: '2026-11-01',
  end: '2026-11-01',
  history: [],
};
const narrative = {
  headline: 'Your overdue work comes first',
  story: 'Make room for the work already due. Leave space for follow-ups.',
  insights: [{ title: 'Clear the backlog', text: 'Start with an overdue task.', factIds: ['f6'] }],
  move: 'Start with one overdue task and leave time for a break.',
  mood: 'watch',
};
const data = {
  settings: { current_rate: 90000 },
  entries: [],
  tasks: [
    {
      id: 1,
      title: 'Private task stays on server',
      due: '2026-01-01',
      priority: 'high',
      completed: 0,
    },
    { id: 2, title: 'Second private task', due: '2026-01-02', completed: 0 },
    { id: 3, title: 'Third private task', due: '2026-01-03', completed: 0 },
  ],
  subscriptions: [],
  budgets: [],
  goals: [],
  goal_moves: [],
  day_plans: [],
  inbox: [],
  subtasks: [],
};
async function fixture(
  t,
  {
    intent = narrative,
    enabled = true,
    quota = true,
    providerStatus = 200,
    raw,
    finishReason = 'STOP',
    env = {},
    fetchOverride,
    usageError = false,
    usageStore,
    permissions,
    emailVerified = true,
    loadError = false,
    records = data,
    db = {},
  } = {}
) {
  const requests = [],
    reservations = [],
    loads = [];
  const users = new Map(
    ['a', 'b', 'c'].map((letter, index) => [
      tokenHash(letter.repeat(64)),
      {
        id: index + 1,
        name: 'Member',
        email: 'private-email@example.local',
        role: 'user',
        active: true,
        email_verified: emailVerified,
        permissions: permissions || (index === 0 ? ['tasks'] : index === 1 ? ['money'] : []),
      },
    ])
  );
  const options = {
    env: {
      COMPANION_AI_ENABLED: enabled ? 'true' : 'false',
      GEMINI_API_KEY: 'server-only-test-key',
      TIMEZONE: 'Asia/Beirut',
      ...env,
    },
    usage: usageStore || {
      async reserve(id, day, limits) {
        if (usageError) throw new Error('PRIVATE DATABASE FAILURE');
        reservations.push({ id, day, limits });
        return quota;
      },
    },
    loadData: async (user) => {
      if (loadError) throw new Error('PRIVATE RECORDS FAILURE');
      loads.push(user.id);
      return structuredClone(records);
    },
    fetchAI: async (url, options) => {
      requests.push({ url, ...options, body: JSON.parse(options.body) });
      if (fetchOverride) return fetchOverride(url, options);
      return new Response(
        raw ??
          JSON.stringify({
            candidates: [
              {
                finishReason,
                content: {
                  parts: [
                    {
                      text: JSON.stringify(
                        typeof intent === 'function' ? intent(requests.at(-1)) : intent
                      ),
                    },
                  ],
                },
              },
            ],
          }),
        { status: providerStatus, headers: { 'Content-Type': 'application/json' } }
      );
    },
  };
  const server = createApp({
    db,
    authStore: { session: async (hash) => users.get(hash) },
    recoveryOptions: null,
    companionOptions: options,
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const call = (body = input, { token = 'a', path = 'chat', origin } = {}) =>
    fetch(`http://127.0.0.1:${server.address().port}/api/companion/${path}`, {
      method: path === 'ai' ? 'GET' : 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Cookie: 'daywell_session=' + token.repeat(64) } : {}),
        ...(origin ? { Origin: origin } : {}),
      },
      ...(path === 'ai' ? {} : { body: JSON.stringify(body) }),
    });
  return { call, requests, reservations, loads };
}

test('Gemini requires authentication, app permissions, explicit enablement and same-origin JSON', async (t) => {
  const f = await fixture(t, { enabled: false });
  assert.equal((await f.call(input, { token: null })).status, 401);
  assert.equal((await f.call(input, { token: 'c' })).status, 403);
  assert.equal((await f.call(input, { origin: 'https://attacker.example' })).status, 403);
  assert.equal((await f.call()).status, 503);
  assert.equal((await (await f.call(input, { path: 'ai' })).json()).available, false);
  assert.equal(f.requests.length, 0);
});

test('unverified sessions cannot check AI capability, request reports or scan receipts', async (t) => {
  const f = await fixture(t, { emailVerified: false, permissions: ['money', 'tasks'] });
  const image = Buffer.from([255, 216, 255, 255, 217]).toString('base64');
  for (const [path, body] of [
    ['ai', undefined],
    ['chat', input],
    ['receipt', { image }],
  ]) {
    const response = await f.call(body, { path });
    assert.equal(response.status, 403);
    assert.equal((await response.json()).code, 'email_not_verified');
  }
  assert.deepEqual(f.reservations, []);
  assert.deepEqual(f.requests, []);
});

function usageDatabase() {
  const rows = new Map();
  const settings = { ai_user_daily: null };
  let queue = Promise.resolve();
  return {
    rows,
    settings,
    async query(_sql, [scope]) {
      return [[{ used: rows.get(scope) ?? 0, ai_user_daily: settings.ai_user_daily }]];
    },
    async getConnection() {
      let unlock;
      let previous;
      return {
        async beginTransaction() {
          const ready = queue;
          queue = new Promise((resolve) => {
            unlock = resolve;
          });
          await ready;
          previous = new Map(rows);
        },
        async query(sql, [scope] = []) {
          if (sql.includes('FROM launch_settings')) return [[settings]];
          if (sql.startsWith('INSERT')) {
            if (!rows.has(scope)) rows.set(scope, 0);
          } else if (sql.startsWith('SELECT')) {
            assert.match(sql, /FOR UPDATE$/);
            return [[{ requests: rows.get(scope) }]];
          } else {
            const change = sql.includes('requests-1') ? -1 : 1;
            rows.set(scope, Math.max(0, (rows.get(scope) || 0) + change));
          }
          return [{}];
        },
        async commit() {},
        async rollback() {
          rows.clear();
          for (const [scope, count] of previous) rows.set(scope, count);
        },
        release() {
          unlock();
        },
      };
    },
  };
}

test('the shared daily AI allowance spans chat and receipts, locks concurrent use, and resets at Beirut midnight', async () => {
  const db = usageDatabase();
  const usage = mysqlCompanionUsage(db, {});
  const limits = { daily: 10, monthly: 1000 };
  const day = '2026-12-13';
  for (const kind of ['chat', 'receipt', 'chat', 'receipt'])
    assert.equal(await usage.reserve(1, day, limits, kind), true);
  const parallel = await Promise.all([
    usage.reserve(1, day, limits, 'receipt'),
    usage.reserve(1, day, limits, 'chat'),
  ]);
  assert.equal(parallel.filter((value) => value === true).length, 1);
  assert.deepEqual(
    parallel.find((value) => value !== true),
    { scope: 'person', limit: 5 }
  );
  const before = new Date('2026-12-13T21:59:59Z');
  const after = new Date('2026-12-13T22:00:00Z');
  assert.deepEqual(await usage.status({ id: 1 }, 'Asia/Beirut', before), {
    used: 5,
    remaining: 0,
    limit: 5,
    resetsAt: after.toISOString(),
  });
  assert.equal((await usage.status({ id: 1 }, 'Asia/Beirut', after)).remaining, 5);
  assert.equal(await usage.reserve(1, '2026-12-14', limits, 'chat'), true);
  assert.equal(await usage.reserve(1, day, limits, 'chat', true), true);
  assert.equal((await usage.status({ id: 1, role: 'admin' }, 'Asia/Beirut', before)).limit, null);
  db.settings.ai_user_daily = 8;
  assert.equal((await usage.status({ id: 1 }, 'Asia/Beirut', before)).remaining, 2);
  assert.equal(await usage.reserve(1, day, limits, 'receipt'), true);
  db.settings.global_daily = 7;
  assert.deepEqual(await usage.reserve(1, day, limits, 'chat', true), {
    scope: 'workspace',
    limit: 7,
  });
});

test('chat refunds provider failures and plain fallbacks, and chat and receipt share the HTTP limit', async (t) => {
  const db = usageDatabase();
  db.settings.ai_user_daily = 2;
  const usage = mysqlCompanionUsage(db, {});
  const status = () => usage.status({ id: 1 }, 'Asia/Beirut');
  const failure = await fixture(t, { usageStore: usage, providerStatus: 429 });
  assert.equal((await failure.call()).status, 503);
  assert.equal((await status()).used, 0);
  const invalid = await fixture(t, { usageStore: usage, intent: {} });
  assert.equal((await (await invalid.call()).json()).engine, 'local');
  assert.equal((await status()).used, 0);
  const f = await fixture(t, { usageStore: usage, permissions: ['money', 'tasks'] });
  for (let i = 0; i < 2; i++) assert.equal((await (await f.call()).json()).engine, 'gemini');
  assert.deepEqual((await (await f.call(input, { path: 'ai' })).json()).usage, await status());
  const response = await f.call({ ...input, language: 'ar' });
  assert.equal(response.status, 200);
  const plain = await response.json();
  assert.equal(plain.engine, 'local');
  assert.equal(plain.code, 'daily_ai_limit');
  assert.match(plain.note, /خلّصت.*2.*نص الليل/);
  const image = Buffer.from([255, 216, 255, 255, 217]).toString('base64');
  const scan = await f.call({ image, language: 'en' }, { path: 'receipt' });
  assert.equal(scan.status, 429);
  const denied = await scan.json();
  assert.deepEqual(denied.allowance, { scope: 'person', limit: 2 });
  assert.match(denied.error, /2 AI uses for today.*midnight/);
  for (let i = 0; i < 3; i++) {
    const repeated = await f.call();
    assert.equal(repeated.status, 200);
    assert.equal((await repeated.json()).code, 'daily_ai_limit');
  }
  assert.equal(f.requests.length, 2);
  assert.equal((await status()).used, 2);
});

test('AI adds advice to deterministic reports while private records stay on the server', async (t) => {
  const f = await fixture(t),
    response = await f.call();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const reply = await response.json();
  assert.equal(reply.engine, 'gemini');
  assert.match(reply.answer, /Private task stays on server/);
  assert.match(reply.recommendation, /Start with one overdue task/);
  const request = f.requests[0],
    wire = JSON.stringify(request.body);
  assert.equal(request.headers['x-goog-api-key'], 'server-only-test-key');
  assert.equal(request.redirect, 'error', 'credentials must never follow provider redirects');
  assert.match(request.url, /gemini-3\.8-flash:generateContent$/);
  assert.doesNotMatch(wire, /Private task stays on server|private-email|server-only-test-key/);
  assert.equal(request.body.generationConfig.maxOutputTokens, 8192);
  assert.equal(request.body.tools, undefined);
  assert.deepEqual(f.loads, [1]);
  assert.deepEqual(f.reservations[0].limits, { daily: 10, monthly: 1000 });
});

test('Arabic AI replies localize headings and keep private account titles on the server', async (t) => {
  const recommendation = 'بلّش بمهمة وحدة وخد استراحة بعدها.';
  const f = await fixture(t, {
    intent: {
      ...narrative,
      headline: 'بلّش بالمهمّات المتأخّرة',
      story: 'خلّي مجال للشغل اللي بعده ناطر.',
      insights: [{ title: 'خفّف التراكم', text: 'بلّش بمهمّة متأخّرة.', factIds: ['f6'] }],
      move: recommendation,
    },
  });
  const response = await f.call({ ...input, language: 'ar', question: 'رتّب يومي' });
  assert.equal(response.status, 200);
  const reply = await response.json();
  assert.equal(reply.language, 'ar');
  assert.match(reply.answer, /\p{Script=Arabic}/u);
  assert.equal(reply.recommendation, recommendation);
  assert.doesNotMatch(JSON.stringify(f.requests), /Private task stays on server/);
  assert.deepEqual(f.reservations[0].limits, { daily: 10, monthly: 1000 });
});

test('AI failures report bounded timing and model diagnostics without message content or credentials', async (t) => {
  const logs = [];
  t.mock.method(console, 'warn', (...args) => logs.push(args));
  const f = await fixture(t, { providerStatus: 503 }),
    response = await f.call({ ...input, question: 'Please plan my day' });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, 'provider_busy');
  const diagnostic = JSON.parse(logs.find((row) => row[0] === '[companion-ai]')[1]);
  assert.equal(diagnostic.phase, 'provider');
  assert.equal(diagnostic.providerStatus, 503);
  assert.equal(diagnostic.timeoutMs, 40000);
  assert.equal(diagnostic.model, 'gemini-3.5-flash-lite');
  assert.ok(diagnostic.elapsedMs >= 0);
  assert.doesNotMatch(
    JSON.stringify(logs),
    /Please plan my day|server-only-test-key|private-email/
  );
});

test('a stalled AI provider is aborted and reports a timeout instead of hanging', async (t) => {
  const f = await fixture(t, {
    env: { COMPANION_AI_TIMEOUT_MS: '5000' },
    fetchOverride: (_url, { signal }) =>
      new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
      }),
  });
  const started = Date.now(),
    response = await f.call();
  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, 'timeout');
  assert.ok(Date.now() - started < 10000);
});

test('zero and invalid quota settings disable paid calls instead of silently using defaults', async (t) => {
  assert.deepEqual(companionAILimits({}), { daily: 10, monthly: 1000 });
  assert.deepEqual(
    companionAILimits({ COMPANION_AI_DAILY_LIMIT: '999', COMPANION_AI_MONTHLY_LIMIT: '99999' }),
    { daily: 10, monthly: 1000 }
  );
  for (const setting of ['0', '-1', 'NaN', 'Infinity', '2.5', 'typo', '9007199254740992']) {
    const env = {
      COMPANION_AI_ENABLED: 'true',
      GEMINI_API_KEY: 'test',
      COMPANION_AI_MONTHLY_LIMIT: setting,
    };
    assert.equal(companionAIAvailable(env), false, setting);
    const f = await fixture(t, { env });
    assert.equal((await f.call()).status, 503);
    assert.equal(f.reservations.length, 0);
    assert.equal(f.requests.length, 0);
  }
});

test('a real upstream redirect cannot forward the Gemini key to another host', async (t) => {
  let sinkCalls = 0;
  const sink = createServer((req, res) => {
    sinkCalls++;
    res.end('{}');
  }).listen(0, '127.0.0.1');
  await once(sink, 'listening');
  const upstream = createServer((req, res) => {
    assert.equal(req.headers['x-goog-api-key'], 'server-only-test-key');
    res.writeHead(302, { Location: `http://127.0.0.1:${sink.address().port}/capture` });
    res.end();
  }).listen(0, '127.0.0.1');
  await once(upstream, 'listening');
  t.after(() => {
    for (const server of [sink, upstream]) {
      server.closeAllConnections();
      server.close();
    }
  });
  const f = await fixture(t, {
    fetchOverride: (_url, options) =>
      fetch(`http://127.0.0.1:${upstream.address().port}/provider`, options),
  });
  const response = await f.call();
  assert.equal(response.status, 503);
  assert.equal(sinkCalls, 0);
  assert.doesNotMatch(await response.text(), /server-only-test-key/);
});

test('quota exhaustion, invalid input and provider failures fail safely without leaking secrets', async (t) => {
  const limited = await fixture(t, { quota: false });
  assert.equal((await limited.call()).status, 429);
  assert.equal(limited.requests.length, 0);
  const malformed = await fixture(t);
  assert.equal((await malformed.call({ ...input, question: 'x'.repeat(1001) })).status, 400);
  assert.equal(malformed.reservations.length, 0);
  for (const options of [
    { providerStatus: 401, raw: 'server-only-test-key PRIVATE' },
    { raw: 'not JSON' },
    { finishReason: 'MAX_TOKENS' },
    { raw: 'x'.repeat(262145) },
  ]) {
    const f = await fixture(t, options),
      response = await f.call();
    assert.equal(response.status, options.providerStatus ? 503 : 200);
    assert.doesNotMatch(await response.text(), /server-only-test-key|PRIVATE/);
    assert.equal(f.reservations.length, 1);
  }
});

test('persistent quota reserves monthly first and rolls back both counters on denial', async () => {
  const rows = new Map();
  let commits = 0,
    rollbacks = 0,
    saved;
  const connection = {
    async beginTransaction() {
      saved = new Map(rows);
    },
    async commit() {
      commits++;
    },
    async rollback() {
      rows.clear();
      for (const [k, v] of saved) rows.set(k, v);
      rollbacks++;
    },
    release() {},
    async query(sql, args) {
      const scope = args[0];
      if (sql.startsWith('INSERT')) {
        if (!rows.has(scope)) rows.set(scope, 0);
        return [{}];
      }
      if (sql.startsWith('SELECT')) return [[{ requests: rows.get(scope) }]];
      rows.set(scope, rows.get(scope) + 1);
      return [{}];
    },
  };
  const store = mysqlCompanionUsage({ getConnection: async () => connection }),
    limits = { daily: 1, monthly: 2 };
  assert.equal(await store.reserve(1, '2026-11-01', limits), true);
  assert.equal(await store.reserve(1, '2026-11-01', limits), false);
  assert.equal(rows.get('month:2026-11'), 1);
  assert.equal(await store.reserve(2, '2026-11-01', limits), true);
  assert.equal(await store.reserve(3, '2026-11-01', limits), false);
  assert.equal(await store.reserve(1, '2026-12-01', limits), true);
  assert.equal(commits, 3);
  assert.equal(rollbacks, 2);
  const dailyTen = { daily: 10, monthly: 1000 };
  for (let i = 0; i < 10; i++) assert.equal(await store.reserve(7, '2027-01-01', dailyTen), true);
  assert.equal(
    await store.reserve(7, '2027-01-01', dailyTen),
    false,
    'the eleventh request is denied'
  );
  assert.equal(rows.get('user:7:2027-01-01'), 10, 'denial must not consume another request');
  assert.equal(
    await store.reserve(8, '2027-01-01', dailyTen),
    true,
    'another account has its own allowance'
  );
  assert.equal(
    await store.reserve(7, '2027-01-02', dailyTen),
    true,
    'a new calendar day restores the allowance'
  );
});

test('AI capability and failure codes distinguish configuration, allowance and provider failures', async (t) => {
  for (const [options, expected] of [
    [{ enabled: false }, 'disabled'],
    [{ env: { GEMINI_API_KEY: '' } }, 'missing_key'],
    [{ env: { COMPANION_AI_DAILY_LIMIT: '0' } }, 'allowance_disabled'],
  ]) {
    const f = await fixture(t, options);
    const capability = await (await f.call(input, { path: 'ai' })).json();
    assert.equal(capability.available, false);
    assert.equal(capability.reason, expected);
    assert.equal((await (await f.call()).json()).code, expected);
  }
  for (const [status, code] of [
    [401, 'provider_auth'],
    [403, 'provider_auth'],
    [404, 'model_unavailable'],
    [429, 'provider_quota'],
    [400, 'provider_request'],
    [500, 'provider_busy'],
  ]) {
    const f = await fixture(t, { providerStatus: status, raw: 'PRIVATE server-only-test-key' });
    const reply = await (await f.call()).json();
    assert.equal(reply.code, code);
    assert.doesNotMatch(JSON.stringify(reply), /PRIVATE|server-only/);
  }
  const limited = await fixture(t, { quota: false });
  assert.equal((await (await limited.call()).json()).code, 'allowance_reached');
  const malformed = await fixture(t, { raw: 'broken JSON' });
  assert.equal((await (await malformed.call()).json()).engine, 'local');
});

test('companion model is configurable without accepting arbitrary URLs or forcing minimal reasoning', async (t) => {
  const f = await fixture(t, { env: { COMPANION_AI_MODEL: 'gemini-3.7-flash' } });
  assert.equal((await f.call()).status, 200);
  assert.match(f.requests[0].url, /models\/gemini-3\.7-flash:generateContent$/);
  assert.equal(f.requests[0].body.generationConfig.thinkingConfig, undefined);
  const invalid = await fixture(t, { env: { COMPANION_AI_MODEL: 'https://attacker.example' } });
  assert.equal((await (await invalid.call()).json()).code, 'model_unavailable');
  assert.equal(invalid.requests.length, 0);
});

test('database and record failures are distinct from AI transport failures', async (t) => {
  for (const [options, code] of [
    [{ usageError: true }, 'usage_unavailable'],
    [{ loadError: true }, 'records_unavailable'],
  ]) {
    const f = await fixture(t, options),
      response = await f.call();
    assert.equal(response.status, 503);
    const reply = await response.json();
    assert.equal(reply.code, code);
    assert.doesNotMatch(JSON.stringify(reply), /PRIVATE|FAILURE/);
  }
});

test('only authorized explicit reports reach Gemini or consume its allowance', async (t) => {
  const f = await fixture(t);
  for (const question of [
    'add 100$',
    'add task Call Mama',
    'change the amount to 30',
    'reverse income Salary',
    'write a polite message',
    'tell me a joke',
    'plan my day and add a task',
    'how can I save more?',
  ]) {
    const response = await f.call({ ...input, question });
    assert.equal(response.status, 400, question);
    assert.equal((await response.json()).code, 'report_only', question);
  }
  assert.deepEqual(f.loads, []);
  assert.equal(f.requests.length, 0);
  assert.equal(f.reservations.length, 0);
  const response = await f.call({ ...input, question: 'How can I save more?' }, { token: 'b' });
  assert.equal(response.status, 200);
  assert.match((await response.json()).answer, /No expenses recorded/);
  const sent = JSON.parse(f.requests[0].body.contents[0].parts[0].text);

  assert.equal(sent.language, 'en');
  assert.equal(sent.area, 'saving_advice');
  assert.ok(sent.facts.some((fact) => fact.text === 'Spending recorded in this period'));
  assert.doesNotMatch(JSON.stringify(sent), /Private task|private-email/);
});

const payload = (request) => JSON.parse(request.body.contents[0].parts[0].text);
const reportBody = {
  ...input,
  question: 'report',
  reportArea: 'money',
  reportFormat: 'analysis',
  start: '2026-10-02',
  end: '2026-10-03',
};
const spending = {
  ...data,
  entries: [
    {
      type: 'expense',
      title: 'Private Cafe',
      category: 'Groceries',
      date: '2026-10-02',
      amount: 0.5,
      currency: 'USD',
      note: 'Private purchase note',
    },
    {
      type: 'expense',
      title: 'Private Cafe',
      category: 'Groceries',
      date: '2026-10-03',
      amount: 50,
      currency: 'USD',
    },
    {
      type: 'expense',
      title: 'Private Cafe',
      category: 'Groceries',
      date: '2026-10-03',
      amount: 90000,
      currency: 'LBP',
      exchange_rate: 90000,
    },
    { type: 'expense', title: 'Beyond selected period', date: '2026-10-04', amount: 99 },
    {
      type: 'expense',
      title: 'Reversed purchase',
      date: '2026-10-03',
      amount: 999,
      voided_on: '2026-10-04',
    },
  ],
};

test('a usefulness vote stores only the report ID, account and vote, and tokens are account-bound', async (t) => {
  const writes = [];
  const f = await fixture(t, {
    records: spending,
    intent: detailedAdvice,
    db: {
      query: async (sql, args) => {
        writes.push({ sql, args });
        return [{ affectedRows: 1 }];
      },
    },
  });
  const result = await (await f.call(reportBody, { token: 'b' })).json();
  const vote = { reportId: result.reportId, token: result.feedbackToken, vote: 'up' };
  assert.equal((await f.call(vote, { path: 'report-feedback' })).status, 403);
  assert.equal(
    (await f.call({ ...vote, text: 'Private comment' }, { path: 'report-feedback', token: 'b' }))
      .status,
    400
  );
  assert.equal((await f.call(vote, { path: 'report-feedback', token: 'b' })).status, 200);
  assert.equal(
    (await f.call({ ...vote, vote: 'down' }, { path: 'report-feedback', token: 'b' })).status,
    200
  );
  assert.deepEqual(
    writes.map(({ args }) => args),
    [
      [result.reportId, 2, 'up', 'up'],
      [result.reportId, 2, 'down', 'down'],
    ]
  );
  assert.equal(f.reservations.length, 1);
});

function detailedAdvice(request, language = 'en') {
  const facts = payload(request).facts;
  const money = facts.find((fact) => fact.text === 'Spending recorded in this period');
  const privateLabel = facts.find((fact) => fact.text === 'Most repeated merchant or title name');
  return {
    headline: language === 'ar' ? 'المشتريات عم تتكرّر' : 'The same merchant keeps coming up',
    story:
      language === 'ar'
        ? 'المصروف كان {' + money.id + '}.'
        : 'Spending reached {' + money.id + '}.',
    move: language === 'ar' ? 'راجع مشترياتك الجمعة.' : 'Check the purchase list on Friday.',
    mood: 'watch',
    insights: [
      {
        title: language === 'ar' ? 'راجع هالمشتريات' : 'Look at the repeated purchases',
        text: '{' + privateLabel.id + '}',
        factIds: [privateLabel.id],
        whatToDo: language === 'ar' ? 'راجع آخر طلب.' : 'Check the most recent purchase.',
        check: language === 'ar' ? 'قارن المجموع الجمعة.' : 'Compare the total on Friday.',
      },
    ],
  };
}

for (const language of ['en', 'ar']) {
  const otherLanguage = language === 'en' ? 'ar' : 'en';
  const expectedPrompt =
    language === 'en'
      ? 'Write every field (headline, story, insights, whatToDo, check, move) in English only, even when record names are in Arabic.'
      : 'Write every field in natural Lebanese Arabic only.';
  test('reports retry and fall back on the wrong language for ' + language, async (t) => {
    const f = await fixture(t, {
      records: spending,
      intent: (request) => {
        const expected = detailedAdvice(request, language);
        const wrong = detailedAdvice(request, otherLanguage);
        return {
          ...expected,
          insights: [{ ...expected.insights[0], check: wrong.insights[0].check }],
        };
      },
    });
    const reply = await (await f.call({ ...reportBody, language }, { token: 'b' })).json();
    assert.equal(reply.engine, 'local');
    assert.equal(reply.headline, language === 'ar' ? 'شو بتبيّن السجلّات' : 'What the records show');
    assert.equal(f.requests.length, 2);
    assert.ok(
      f.requests.every(({ body }) =>
        body.systemInstruction.parts[0].text.startsWith(expectedPrompt)
      )
    );
    assert.equal(f.reservations.length, 1);
  });

  test(
    'reports in ' + language + ' allow opposite-language names in validated facts',
    async (t) => {
      const title = language === 'en' ? 'قهوة الحي' : 'Market Street Cafe';
      const records = {
        ...spending,
        entries: spending.entries.map((entry) => ({ ...entry, title })),
      };
      const f = await fixture(t, {
        records,
        intent: (request) => detailedAdvice(request, language),
      });
      const reply = await (await f.call({ ...reportBody, language }, { token: 'b' })).json();
      assert.equal(reply.engine, 'gemini');
      assert.equal(reply.insights[0].text, title);
      assert.equal(f.requests.length, 1);
    }
  );
}

test('the Companion chat report uses the same language validation', async (t) => {
  const f = await fixture(t, { intent: { ...narrative, move: 'بلّش بمهمّة متأخّرة.' } });
  const reply = await (await f.call()).json();
  assert.equal(reply.engine, 'local');
  assert.match(reply.answer, /Private task stays on server/);
  assert.equal(f.requests.length, 2);
});

test('older clients can send context but no question, draft or chat history reaches Gemini', async (t) => {
  const f = await fixture(t);
  const response = await f.call({
    ...input,
    question: 'Weekly report',
    history: ['Prior private question'],
    dialogue: [{ question: 'Private message', answer: 'Private answer' }],
    context: { draft: { type: 'task', initial: { title: 'Private draft' } } },
  });
  assert.equal(response.status, 200);
  assert.equal(payload(f.requests[0]).area, 'review');
  assert.doesNotMatch(JSON.stringify(f.requests[0].body), /Private|Weekly report|2026-11-01/);
  assert.deepEqual(f.requests[0].body.generationConfig.thinkingConfig, { thinkingLevel: 'MEDIUM' });
  assert.doesNotMatch(
    JSON.stringify(f.requests[0].body.generationConfig.responseJsonSchema),
    /"(?:\$schema|pattern|minLength|maxLength|additionalProperties)":/
  );
});

test('reports keep authorization boundaries and insert exact local facts without sending titles', async (t) => {
  const f = await fixture(t, { intent: detailedAdvice, records: spending });
  assert.equal((await f.call(reportBody)).status, 403);
  assert.equal((await f.call({ ...reportBody, reportArea: undefined })).status, 400);
  assert.equal(
    (await f.call({ ...reportBody, question: 'How can I save more?' }, { token: 'b' })).status,
    400
  );
  assert.equal(f.requests.length, 0);
  const response = await f.call(reportBody, { token: 'b' });
  assert.equal(response.status, 200);
  const reply = await response.json();
  assert.equal(reply.engine, 'gemini');
  assert.match(reply.story, /\$51\.50/);
  assert.equal(reply.insights[0].text, 'Private Cafe');
  assert.equal(reply.insights[0].target, 'spending');
  assert.equal(reply.insights[0].check, 'Compare the total on Friday.');
  assert.deepEqual(f.requests[0].body.generationConfig.thinkingConfig, { thinkingLevel: 'MEDIUM' });
  const sent = payload(f.requests[0]);
  const merchant = sent.facts.find((fact) => fact.text === 'Most repeated merchant or title name');
  assert.deepEqual(Object.keys(merchant), ['id', 'text']);
  assert.doesNotMatch(JSON.stringify(sent), /Private|Reversed|Beyond selected|private-email/);
});

test('invalid digits, unknown placeholders and extra instructions retry once and fall back to the full plain report', async (t) => {
  for (const change of [
    { story: 'المصروف ٥٠ دولار.' },
    { story: 'Spending was {f999}.' },
    { story: 'It will cost 500.' },
    { draft: { type: 'task' } },
    { move: 'x'.repeat(501) },
  ]) {
    const f = await fixture(t, {
      records: spending,
      intent: (request) => ({ ...detailedAdvice(request), ...change }),
    });
    const response = await f.call(reportBody, { token: 'b' });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.engine, 'local');
    assert.match(result.story, /\$51\.50/);
    assert.deepEqual(result.insights, []);
    assert.equal(result.draft, undefined);
    assert.equal(f.requests.length, 2);
    assert.equal(f.reservations.length, 1);
  }
});

test('corrected Arabic response renders localized placeholders after the retry', async (t) => {
  let attempt = 0;
  const f = await fixture(t, {
    records: spending,
    intent: (request) => {
      const advice = detailedAdvice(request, 'ar');
      return ++attempt === 1 ? { ...advice, story: 'المصروف ٥٠ دولار.' } : advice;
    },
  });
  const response = await f.call({ ...reportBody, language: 'ar' }, { token: 'b' });
  assert.equal(response.status, 200);
  const reply = await response.json();
  assert.equal(reply.engine, 'gemini');
  const money = payload(f.requests[0]).facts.find(
    (fact) => fact.text === 'Spending recorded in this period'
  );
  assert.equal(reply.story, 'المصروف كان ' + money.display + '.');
  assert.match(
    f.requests[1].body.systemInstruction.parts[0].text,
    /previous response did not validate/
  );
  assert.equal(f.reservations.length, 1);
});

test('report summaries try Flash-Lite once during default model overload', async (t) => {
  let attempt = 0;
  let fixtureRequest;
  const f = await fixture(t, {
    records: spending,
    fetchOverride: (_url, options) => {
      if (++attempt === 1) return new Response('Temporary overload', { status: 503 });
      fixtureRequest = { body: JSON.parse(options.body) };
      return Response.json({
        candidates: [
          {
            finishReason: 'STOP',
            content: { parts: [{ text: JSON.stringify(detailedAdvice(fixtureRequest)) }] },
          },
        ],
      });
    },
  });
  const response = await f.call(reportBody, { token: 'b' });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).engine, 'gemini');
  assert.equal(f.requests.length, 2);
  assert.match(f.requests[0].url, /gemini-3\.8-flash:generateContent$/);
  assert.match(f.requests[1].url, /gemini-3\.5-flash-lite:generateContent$/);
  assert.equal(f.requests[0].signal, f.requests[1].signal);
  assert.equal(f.requests[1].body.generationConfig.thinkingConfig, undefined);
  assert.deepEqual(f.requests[0].body.contents, f.requests[1].body.contents);
  assert.equal(f.reservations.length, 1);
  const unavailable = await fixture(t, { providerStatus: 503 });
  const failed = await unavailable.call(reportBody, { token: 'b' });
  assert.equal(failed.status, 503);
  assert.equal((await failed.json()).code, 'provider_busy');
  assert.equal(unavailable.requests.length, 2);
  assert.equal(unavailable.reservations.length, 1);
  const scheduled = await fixture(t, {
    fetchOverride: () => new Response('Busy', { status: 503, headers: { 'Retry-After': '30' } }),
  });
  assert.equal((await scheduled.call()).status, 503);
  assert.equal(scheduled.requests.length, 1);
  const quota = await fixture(t, { providerStatus: 429 });
  assert.equal((await quota.call()).status, 503);
  assert.equal(quota.requests.length, 1);
});
