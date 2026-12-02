import assert from 'node:assert/strict';
import test from 'node:test';
import { priorMonthIncomeDate } from '../../shared/money-dates.js';
import { reportEvidence } from '../../server/src/modules/ai/report-evidence.js';
import { reportNumberFilter } from '../../server/src/modules/ai/report-numbers.js';

test('the salary hint covers the first five days and uses the real previous month end', () => {
  assert.equal(priorMonthIncomeDate('2026-12-01', []), '2026-11-30');
  assert.equal(priorMonthIncomeDate('2024-03-05', []), '2024-02-29');
  assert.equal(priorMonthIncomeDate('2026-12-06', []), null);
  assert.equal(priorMonthIncomeDate('2026-12-05', [{ type: 'income', date: '2026-12-03' }]), null);
  assert.equal(
    priorMonthIncomeDate('2026-12-05', [
      { type: 'income', date: '2026-12-03', voided_on: '2026-12-04' },
    ]),
    '2026-11-30'
  );
  assert.equal(
    priorMonthIncomeDate('2026-12-05', [{ type: 'income', date: '2026-12-06' }]),
    '2026-11-30'
  );
});

test('report evidence compares equal periods and includes saved income, budget pace, bills and category shares', () => {
  const entries = [
    { type: 'income', date: '2026-11-29', amount: 100, saved: 20 },
    { type: 'income', date: '2026-12-01', amount: 200, saved: 50 },
    { type: 'expense', date: '2026-11-30', amount: 20, category: 'Groceries' },
    { type: 'expense', date: '2026-12-01', amount: 30, category: 'Groceries' },
    { type: 'expense', date: '2026-12-02', amount: 15, category: 'Transport' },
    {
      type: 'expense',
      date: '2026-12-02',
      amount: 5,
      category: 'Other',
      category_review_requested: true,
    },
  ];
  const data = {
    entries,
    budgets: [{ title: 'Monthly budget', start: '2026-12-01', end: '2026-12-31', amount: 100 }],
    subscriptions: [
      { id: 1, title: 'Phone', active: true, cycle: 'monthly', amount: 10, renewal: '2026-12-16' },
      {
        id: 2,
        title: 'Outside window',
        active: true,
        cycle: 'monthly',
        amount: 20,
        renewal: '2026-12-17',
      },
    ],
  };
  const rows = Object.fromEntries(
    reportEvidence(
      'money',
      data,
      { role: 'user', permissions: ['money'] },
      { start: '2026-12-01', end: '2026-12-02' },
      '2026-12-03'
    ).map((row) => [row.id, row.detail])
  );
  assert.match(rows.previous, /2026-11-29 to 2026-11-30.*\$100\.00.*\$20\.00.*100%.*150%/);
  assert.match(rows['income-dates'], /2026-12-01/);
  assert.match(rows['savings-rate'], /\$50\.00.*25%/);
  assert.match(rows.budgets, /\$50\.00 of \$100\.00.*50%.*28 days left/);
  assert.match(rows.bills, /Phone.*2026-12-16/);
  assert.doesNotMatch(rows.bills, /Outside window/);
  assert.match(rows.drivers, /Transport.*Groceries.*\$30\.00.*\$20\.00.*50%/);
  assert.match(rows['category-3'], /Other/);
  assert.match(rows.uncategorized, /\$5\.00.*10%/);
});

test('income recorded on the next day suggests checking the date without moving income between months', () => {
  const data = {
    entries: [
      { type: 'expense', date: '2026-11-28', amount: 15, category: 'Other' },
      { type: 'income', date: '2026-12-01', amount: 300 },
    ],
  };
  const evidence = reportEvidence(
    'money',
    data,
    { role: 'user', permissions: ['money'] },
    { start: '2026-11-01', end: '2026-11-30' },
    '2026-12-03'
  );
  assert.match(evidence.find((row) => row.id === 'totals').detail, /income \$0\.00/);
  assert.match(
    evidence.find((row) => row.id === 'implications').detail,
    /income recorded on 2026-12-01.*Check the receipt date/
  );
  assert.match(evidence.find((row) => row.id === 'uncategorized').detail, /\$0\.00.*0%/);
});

test('numeric filtering drops only unsupported sentences, compares units and ignores numbers embedded in record names', () => {
  const filter = reportNumberFilter([
    {
      detail:
        'On 2026-12-01, “Studio 909” spent $1,250.00, or 25%. Another amount was LBP 800,000.00.',
    },
  ]);
  assert.equal(
    filter('Spending was $1,250.00. Next time it will cost $1,300.00. The share was 25%.'),
    'Spending was $1,250.00. The share was 25%.'
  );
  assert.equal(
    filter('المصروف ١٬٢٥٠٫٠٠ دولار. النسبة ٢٥٪. المصروف ٥٠٠ دولار.'),
    'المصروف ١٬٢٥٠٫٠٠ دولار. النسبة ٢٥٪.'
  );
  for (const value of [
    '909',
    '25 USD',
    '25.1%',
    '2026-12-02',
    '1e3',
    'twenty percent',
    '1,250.0001 USD',
  ]) {
    assert.equal(filter(`Estimate: ${value}.`), '', value);
  }
  assert.equal(filter('Recorded on 2026-12-01.'), 'Recorded on 2026-12-01.');
});
