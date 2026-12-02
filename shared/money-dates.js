import { addDays } from './planner.js';

export function priorMonthIncomeDate(current, entries) {
  if (Number(current.slice(8, 10)) > 5 || current.startsWith('1000-01-')) return null;
  const start = current.slice(0, 7) + '-01';
  if (
    entries.some(
      (entry) =>
        entry.type === 'income' && !entry.voided_on && entry.date >= start && entry.date <= current
    )
  )
    return null;
  return addDays(start, -1);
}
