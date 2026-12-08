import { collectReportFacts } from '../../server/src/modules/ai/report-facts.js';

export const reportFixtureDate = '2026-12-06';
const selected = { start: '2026-11-30', end: reportFixtureDate };
const entireAccount = { id: 1, role: 'user', permissions: ['money', 'tasks'] };
const expense = (date, title, category, amount, currency = 'USD') => ({
  type: 'expense',
  date,
  title,
  category,
  amount,
  currency,
  exchange_rate: 89500,
});
const income = (date, amount, saved = 0) => ({
  type: 'income',
  date,
  title: 'Sample pay',
  amount,
  saved,
  exchange_rate: 89500,
});
const task = (title, due, options) => ({ title, due, completed: false, ...options });
const grocery = expense('2026-12-01', 'Corner market', 'Groceries', 27);
const cafe = expense('2026-12-03', 'Neighbourhood cafe', 'Coffee', 8);
const previousCafe = expense('2026-11-24', 'Neighbourhood cafe', 'Coffee', 9);
const pay = income('2026-12-01', 600, 120);

const cases = [
  {
    name: 'Empty',
    report: { kind: 'review', command: 'report', format: 'weekly' },
    data: {},
  },
  {
    name: 'Three records',
    report: { kind: 'review', command: 'report', area: 'money', format: 'short' },
    data: { entries: [pay, grocery, cafe] },
  },
  {
    name: 'A normal week',
    report: { kind: 'review', command: 'report', format: 'weekly' },
    data: {
      entries: [
        previousCafe,
        income('2026-11-25', 600, 120),
        pay,
        grocery,
        cafe,
        expense('2026-12-05', 'Taxi', 'Transport', 14),
      ],
      tasks: [
        task('Work through invoices', '2026-12-02', {
          completed: true,
          completed_on: '2026-12-02',
        }),
        task('Check next week', '2026-12-03', { completed: true, completed_on: '2026-12-03' }),
        task('Call the pharmacy', '2026-12-06'),
      ],
      subscriptions: [
        {
          title: 'Internet bill',
          amount: 15,
          active: true,
          cycle: 'monthly',
          renewal: '2026-12-13',
        },
      ],
    },
  },
  {
    name: 'Food spike',
    report: { kind: 'review', command: 'report', area: 'money', format: 'analysis' },
    data: {
      entries: [
        expense('2026-11-24', 'Takeaway lunch', 'Food & drinks', 12),
        expense('2026-12-01', 'Takeaway lunch', 'Food & drinks', 18),
        expense('2026-12-03', 'Takeaway lunch', 'Food & drinks', 20),
        expense('2026-12-04', 'Takeaway lunch', 'Food & drinks', 22),
        expense('2026-12-04', 'Train ticket', 'Transport', 5),
        {
          ...expense('2026-12-04', 'Reversed fixture', 'Food & drinks', 99),
          voided_on: '2026-12-05',
        },
        expense('2026-12-07', 'Future fixture', 'Food & drinks', 123),
      ],
      budgets: [
        {
          title: 'Food limit',
          category: 'Food & drinks',
          amount: 190,
          start: '2026-12-01',
          end: '2026-12-31',
        },
      ],
    },
  },
  {
    name: 'Mostly LBP',
    report: { kind: 'review', command: 'report', area: 'money', format: 'detailed' },
    data: {
      settings: { home_currency: 'LBP' },
      entries: [
        pay,
        {
          ...expense('2026-12-02', 'Market receipt', 'Groceries', 895000, 'LBP'),
          splits: [
            { title: 'Fresh fruit', category: 'Groceries', amount: 537000 },
            { title: 'Soap', category: 'Home', amount: 358000 },
          ],
        },
        expense('2026-12-04', 'Water', 'Groceries', 450000, 'LBP'),
        expense('2026-12-06', 'Ride', 'Transport', 2),
      ],
    },
  },
  {
    name: 'Many overdue tasks',
    report: { kind: 'day_plan', command: 'plan my day' },
    data: {
      tasks: [
        task('Call the pharmacy', '2026-11-30', { postponements: 3, estimate_minutes: 15 }),
        task('Finish the quote', '2026-12-01', { postponements: 1, estimate_minutes: 30 }),
        task('Book the service', '2026-12-02'),
        task('Check the calendar', '2026-12-05', { completed: true, completed_on: '2026-12-06' }),
        task('Send the documents', '2026-12-08'),
        task('Pick up supplies', '2026-12-08'),
      ],
    },
  },
];

export function fixtureReports(language) {
  return cases.map(({ name, report, data }) => ({
    name,
    report,
    ...collectReportFacts(report, data, entireAccount, selected, reportFixtureDate, language),
  }));
}
