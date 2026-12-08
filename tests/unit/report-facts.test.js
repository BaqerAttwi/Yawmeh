import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { fixtureReports } from '../fixtures/report-accounts.js';
import { collectReportFacts } from '../../server/src/modules/ai/report-facts.js';
import {
  localizeReportText,
  providerReportFacts,
} from '../../server/src/modules/ai/report-placeholders.js';

test('the six fixture accounts produce stable localized fact snapshots', async () => {
  const expected = JSON.parse(
    await readFile(new URL('../fixtures/report-facts.json', import.meta.url), 'utf8')
  );
  const snapshots = Object.fromEntries(
    ['en', 'ar'].map((language) => [language, fixtureReports(language)])
  );
  assert.deepEqual(snapshots, expected);
  for (const reports of Object.values(snapshots))
    for (const { facts } of reports)
      assert.ok(
        facts.every(({ display, isPrivate }) => isPrivate || !/\d{4}-\d{2}-\d{2}/.test(display))
      );
});

test('fact values reconcile splits and prior window, count repeated purchases, and project budget pace only with recorded spending', () => {
  const reports = new Map(fixtureReports('en').map((entry) => [entry.name, entry]));
  const values = (name) =>
    Object.fromEntries(reports.get(name).facts.map(({ key, value }) => [key, value]));
  const food = values('Food spike');
  assert.equal(food.expense, 6500);
  assert.equal(food['expense-previous'], 1200);
  assert.equal(food['category-1-change'], 4800);
  assert.equal(food['repeat-count'], 3);
  assert.equal(food['budget-1-projection'], '2026-12-19');
  const lbp = values('Mostly LBP');
  assert.equal(lbp.expense, 152400000);
  assert.equal(lbp['category-1'], 98700000);
  assert.ok(lbp['LBP-share'] > 0.8);
  const task = values('Many overdue tasks');
  assert.equal(task.overdue, 3);
  assert.equal(task['oldest-name'], 'Call the pharmacy');
  assert.equal(task.postponements, 3);
  assert.equal(task['busiest-day'], '2026-12-08');
  assert.equal(values('A normal week').streak, 2);
});

test('missing saved rates suppress affected combined totals and report facts obey account permissions', () => {
  const data = {
    entries: [
      {
        type: 'expense',
        date: '2026-12-01',
        title: 'Missing-rate item',
        amount: 10000,
        currency: 'LBP',
      },
    ],
    tasks: [{ title: 'Private task', due: '2026-12-01' }],
  };
  const report = { kind: 'review', command: 'report' };
  const current = '2026-12-03';
  const range = { start: '2026-12-01', end: current };
  const { facts } = collectReportFacts(
    report,
    data,
    { permissions: ['money'] },
    range,
    current,
    'en'
  );
  assert.ok(
    !facts.some(({ key }) => ['expense', 'LBP-share', 'open', 'oldest-name'].includes(key))
  );
});

test('fact references can insert private labels and localized values without exposing names to the model', () => {
  const privateLabel = {
    id: 'f12',
    text: 'Merchant name',
    value: 'Shop 42',
    display: 'Shop 42',
    isPrivate: true,
  };
  const count = { id: 'f13', text: 'Purchase count', value: 2, display: '٢' };
  const facts = new Map([privateLabel, count].map((fact) => [fact.id, fact]));
  assert.equal(localizeReportText('{f12} ظهر {f13} مرّات.', facts), 'Shop 42 ظهر ٢ مرّات.');
  assert.equal(localizeReportText('It came up twice.', facts), 'It came up twice.');
  for (const invalid of ['42', '٤٢', '۴۲', '４２', '①', '{f99}', '{bad}', '{{f12}}'])
    assert.throws(() => localizeReportText('Reported ' + invalid, facts), /invalid_report_facts/);
  assert.deepEqual(providerReportFacts([privateLabel, count]), [
    { id: 'f12', text: 'Merchant name' },
    count,
  ]);
});
