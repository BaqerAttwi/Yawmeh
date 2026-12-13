import assert from 'node:assert/strict';
import test from 'node:test';
import mysql from 'mysql2/promise';
import { planFor } from '../../shared/plans.js';
import { accountEnabled } from '../../shared/account-access.js';
import { migrateOwner, ownerColumns } from '../../server/src/modules/auth/owner.js';
import { paymentRequestsSQL } from '../../server/src/modules/system/plan-payments.js';
import { activateSignupTrial, signupPlan } from '../../server/src/modules/auth/plan-trials.js';
import { grantPlans } from '../../server/scripts/plans-grant.js';
import {
  newOfflineEntry,
  pendingEntries,
  storeOfflineEntry,
  syncOfflineEntries,
} from '../../client/src/lib/offline-entries.js';

const now = Date.parse('2026-12-13T12:00:00Z');
const env = { PLANS_ENABLED: 'true', PRO_TRIAL_DAYS: '7' };

test('plan dates use UTC and AI requires both Pro and the owner switch', () => {
  const member = { active: true, permissions: ['assistant'], payment_status: 'paid' };
  assert.equal(planFor({ ...member, plan_expires_at: '2026-12-13 12:00:00' }, now).plan, 'free');
  assert.equal(planFor({ ...member, plan_expires_at: '2026-12-13 12:00:01' }, now).daysLeft, 1);
  assert.equal(planFor(member, now).aiAllowed, true);
  assert.equal(planFor({ ...member, permissions: [] }, now).aiAllowed, false);
  assert.equal(planFor({ role: 'admin' }, now).aiAllowed, true);
  assert.equal(accountEnabled({ ...member, payment_status: 'unpaid' }, now), true);
  assert.equal(accountEnabled({ ...member, access_expires_at: '2026-12-12 01:00:00' }, now), false);
});

test('pending signup trials grant once, preserve paid Pro, and give eligible open signups a trial', async () => {
  const pending = signupPlan({ active: false, verified: true }, env, now);
  assert.equal(pending.plan_trial_eligible, true);
  assert.equal(pending.payment_status, 'unpaid');
  const open = signupPlan({ active: true, verified: true }, env, now);
  assert.equal(open.plan_trial_eligible, false);
  assert.equal(open.payment_status, 'paid');
  assert.equal(open.plan_expires_at, '2026-12-20 12:00:00');
  assert.equal(
    signupPlan({ active: true, verified: true }, { ...env, PLANS_ENABLED: 'false' }, now)
      .payment_status,
    'unpaid'
  );
  const row = { ...pending, active: true, email_verified: true };
  const db = {
    async query(sql, [days, , , id]) {
      assert.match(
        sql,
        /WHERE id=\? AND role='user' AND active=1 AND email_verified=1 AND plan_trial_eligible=1/
      );
      assert.equal(id, 1);
      if (!row.plan_trial_eligible) return;
      if (row.payment_status === 'unpaid' && days > 0) {
        row.payment_status = 'paid';
        row.plan_expires_at = days;
      }
      row.plan_trial_eligible = false;
    },
  };
  await activateSignupTrial(db, 1, env);
  await activateSignupTrial(db, 1, { ...env, PRO_TRIAL_DAYS: '30' });
  assert.equal(row.payment_status, 'paid');
  assert.equal(row.plan_expires_at, 7);
  Object.assign(row, { plan_trial_eligible: true, plan_expires_at: '2027-03-01' });
  await activateSignupTrial(db, 1, env);
  assert.equal(row.plan_expires_at, '2027-03-01');
});

test('the bulk grant preserves a longer or indefinite plan and is safe to rerun', async () => {
  const rows = [
    { id: 1, payment_status: 'unpaid' },
    { id: 2, payment_status: 'paid', plan_expires_at: '2027-03-01 00:00:00' },
    { id: 3, payment_status: 'paid', plan_expires_at: '2027-01-01 00:00:00' },
    { id: 4, payment_status: 'paid', plan_expires_at: null },
  ];
  const conn = {
    async query(sql, params) {
      if (sql.startsWith('SELECT')) {
        assert.match(sql, /WHERE active=1 AND role='user'.*FOR UPDATE/);
        return [rows];
      }
      const [expiry, ids] = params;
      assert.deepEqual(ids, [1, 3]);
      for (const item of rows.filter((entry) => ids.includes(entry.id)))
        Object.assign(item, { payment_status: 'paid', plan_expires_at: expiry });
    },
    async beginTransaction() {},
    async commit() {},
    async rollback() {},
    release() {},
  };
  const db = { getConnection: async () => conn };
  assert.equal(await grantPlans(db, '2027-02-01', now), 2);
  assert.equal(await grantPlans(db, '2027-02-01', now), 0);
  await assert.rejects(() => grantPlans(db, '2026-12-12', now), /future UTC/);
});

test('an offline AI payment response preserves the payload and stops automatic retry', async (t) => {
  const map = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      get length() {
        return map.size;
      },
      key: (index) => [...map.keys()][index],
      setItem: (key, value) => map.set(key, value),
      getItem: (key) => map.get(key),
      removeItem: (key) => map.delete(key),
    },
  });
  Object.defineProperty(globalThis, 'window', { configurable: true, value: new EventTarget() });
  t.after(() => {
    delete globalThis.localStorage;
    delete globalThis.window;
  });
  const record = newOfflineEntry(8, { title: 'Saved offline', amount: 12 });
  storeOfflineEntry(record);
  let attempts = 0;
  const send = async () => {
    attempts++;
    throw Object.assign(new Error('AI is part of Yawmeh Pro.'), {
      status: 402,
      code: 'plan_required',
    });
  };
  const failIfSaved = () => assert.fail('the server did not save the entry');
  await syncOfflineEntries(8, send, failIfSaved);
  await syncOfflineEntries(8, send, failIfSaved);
  assert.equal(attempts, 1);
  assert.equal(pendingEntries(8)[0].needsPro, true);
  assert.deepEqual(pendingEntries(8)[0].value, record.value);
});

test('plan schema changes can be applied twice to a legacy schema fixture', async () => {
  const columns = new Set(['last_seen_at', 'last_login_at', 'login_count']);
  let tablesCreated = 0;
  const db = {
    async query(sql, args) {
      if (sql.startsWith('SELECT')) return [columns.has(args[1]) ? [{}] : []];
      if (sql.startsWith('ALTER')) {
        const name = sql.split(' ')[5];
        assert.equal(columns.has(name), false);
        columns.add(name);
      } else {
        assert.match(sql, /CREATE TABLE IF NOT EXISTS payment_requests/);
        tablesCreated = 1;
      }
    },
  };
  for (let i = 0; i < 2; i++) {
    await migrateOwner(db);
    await db.query(paymentRequestsSQL);
  }
  assert.deepEqual(columns, new Set(Object.keys(ownerColumns)));
  assert.equal(tablesCreated, 1);
});

test(
  'plan migration can rerun on an isolated existing MySQL schema',
  {
    skip: !process.env.YAWMEH_SCHEMA_TEST_URL,
  },
  async () => {
    const url = new URL(process.env.YAWMEH_SCHEMA_TEST_URL);
    assert.match(url.pathname, /^\/yawmeh_plan_test(?:_[a-z0-9_]+)?$/i);
    const db = await mysql.createConnection(url.toString());
    try {
      for (let i = 0; i < 2; i++) {
        await migrateOwner(db);
        await db.query(paymentRequestsSQL);
      }
      const [fields] = await db.query("SHOW COLUMNS FROM users LIKE 'plan_expires_at'");
      assert.equal(fields.length, 1);
      const [tables] = await db.query("SHOW TABLES LIKE 'payment_requests'");
      assert.equal(tables.length, 1);
    } finally {
      await db.end();
    }
  }
);
