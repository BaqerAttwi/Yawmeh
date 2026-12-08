import assert from 'node:assert/strict';
import test from 'node:test';
import { priorMonthIncomeDate } from '../../shared/money-dates.js';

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
