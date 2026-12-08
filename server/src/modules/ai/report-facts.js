import { hasAccess } from '../../../../shared/access.js';
import { chatReportRange } from '../../../../shared/companion-chat.js';
import { currencyCatalog, entryCents, originalCurrency } from '../../../../shared/currency.js';
import { cents, daysUntil } from '../../../../shared/domain.js';
import { budgetSpending, expenseAllocations } from '../../../../shared/expense-splits.js';
import { addDays } from '../../../../shared/planner.js';
import { buildWorkspaceReport } from '../../../../shared/workspace-reports.js';

const inRange = (date, start, end) => date >= start && date <= end;
const through = (a, b) => (a < b ? a : b);
const sum = (entries, currency, field) =>
  entries.reduce((total, row) => total + entryCents(row, currency, field), 0);
const byDate = (a, b) => a.date.localeCompare(b.date);
const rank = (rows, score) => [...rows].sort((a, b) => score(b) - score(a));
const cleanName = (name) =>
  String(name || '')
    .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
    .trim()
    .slice(0, 120);
const parseDay = (day) => new Date(day + 'T12:00:00Z');

function reportFactsBuilder(language, current, catalog) {
  const ar = language === 'ar';
  const locale = ar ? 'ar-LB' : 'en-GB';
  const count = new Intl.NumberFormat(locale);
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
  const day = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
  const fullDay = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const moneyFormats = new Map();
  const facts = [];
  function add(key, text, value, display, target, isPrivate = false) {
    if ((typeof value === 'number' && !Number.isFinite(value)) || !display) return;
    facts.push({ id: 'f' + (facts.length + 1), key, text, value, display, target, isPrivate });
  }
  function money(key, text, value, target, currency) {
    if (!Number.isFinite(value)) return;
    const iso = /^[A-Z]{3}$/.test(currency);
    if (!moneyFormats.has(currency)) {
      moneyFormats.set(
        currency,
        new Intl.NumberFormat(locale, {
          ...(iso && { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }),
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      );
    }
    const symbol = catalog.find((item) => item.code === currency)?.symbol || currency;
    const number = moneyFormats.get(currency).format(value / 100);
    add(key, text, value, iso ? number : symbol + ' ' + number, target);
  }
  function date(key, text, value, target) {
    const parsed = parseDay(value);
    if (!Number.isFinite(+parsed)) return;
    const display =
      value === current
        ? ar
          ? 'اليوم'
          : 'Today'
        : value === addDays(current, 1)
          ? ar
            ? 'بكرا'
            : 'Tomorrow'
          : (value.slice(0, 4) === current.slice(0, 4) ? day : fullDay)
              .format(parsed)
              .replace(',', '');
    add(key, text, value, display, target);
  }
  return {
    facts,
    money,
    date,
    add,
    language,
    count: (key, text, value, target) => add(key, text, value, count.format(value), target),
    share: (key, text, value, target) => add(key, text, value, percent.format(value), target),
    name: (key, text, value, target) => {
      const name = cleanName(value);
      add(key, text, name, name, target, true);
    },
  };
}

function addMoneyFacts(out, data, user, range, current, currency) {
  const { start, end, previous } = range;
  const entries = (data.entries || []).filter((row) => !row.voided_on && row.date <= current);
  const rows = entries.filter((row) => inRange(row.date, start, end));
  const before = previous
    ? entries.filter((row) => inRange(row.date, previous.start, previous.end))
    : [];
  const purchases = rows.filter((row) => row.type === 'expense');
  const income = rows.filter((row) => row.type === 'income');
  if (!income.length && end < current) {
    const next = addDays(end, 1);
    if (next.endsWith('-01') && entries.some((row) => row.type === 'income' && row.date === next))
      out.date(
        'income-boundary',
        'Income recorded immediately after the period. Check the actual receipt date without assuming what month it was for.',
        next,
        'money'
      );
  }
  const money = (key, text, value, target = 'money') =>
    out.money(key, text, value, target, currency);
  for (const [kind, label, matching] of [
    ['income', 'Income', income],
    ['expense', 'Spending', purchases],
  ]) {
    const total = sum(matching, currency);
    money(kind, label + ' recorded in this period', total);
    if (!previous) continue;
    const prior = sum(
      before.filter((row) => row.type === kind),
      currency
    );
    money(kind + '-previous', label + ' in the previous equally long period', prior);
    money(kind + '-change', label + ' change versus the previous period', total - prior);
    if (prior > 0)
      out.share(
        kind + '-change-share',
        label + ' percentage change',
        (total - prior) / prior,
        'money'
      );
  }
  const totalIncome = sum(income, currency);
  const saved = sum(income, currency, 'saved');
  money('saved', 'Amount allocated to savings from this period’s income', saved);
  if (totalIncome > 0)
    out.share(
      'savings-rate',
      'Share of recorded income assigned to savings',
      saved / totalIncome,
      'money'
    );
  for (const [index, date] of [...new Set(income.map((row) => row.date))]
    .sort()
    .slice(-3)
    .entries())
    out.date('income-date-' + index, 'A recent date with recorded income', date, 'money');
  const opts = { start, end, current, currency };
  const categories = buildWorkspaceReport('expenses', data, user, opts).rows;
  const previousCategories = new Map(
    (previous
      ? buildWorkspaceReport('expenses', data, user, { ...opts, ...previous }).rows
      : []
    ).map(([name, , amount]) => [name, amount])
  );
  const totalSpend = sum(purchases, currency);
  if (totalSpend > 0) {
    const uncategorized = purchases.reduce(
      (total, row) =>
        total +
        (row.splits?.length
          ? expenseAllocations(row, currency).reduce(
              (subtotal, line) => subtotal + (!line.category ? line.cents : 0),
              0
            )
          : !row.category ||
              (row.category === 'Other' && row.category_review_requested && !row.reviewed)
            ? entryCents(row, currency)
            : 0),
      0
    );
    out.share(
      'uncategorized',
      'Share of recorded spending without a confirmed category',
      uncategorized / totalSpend,
      'categories'
    );
  }
  const largestCategories = rank(
    categories.filter(([, , value]) => value > 0),
    (row) => row[2]
  ).slice(0, 3);
  for (const [index, [name, , value]] of largestCategories.entries()) {
    const key = 'category-' + (index + 1);
    const description =
      ['Largest', 'Second-largest', 'Third-largest'][index] + ' spending category';
    out.name(key + '-name', description + ' name', name, 'categories');
    money(key, description + ' total', value, 'categories');
    if (totalSpend > 0)
      out.share(
        key + '-share',
        description + ' share of spending',
        value / totalSpend,
        'categories'
      );
    if (previous) {
      const prior = previousCategories.get(name) ?? 0;
      money(key + '-previous', description + ' total in the previous period', prior, 'categories');
      money(
        key + '-change',
        description + ' change versus the previous period',
        value - prior,
        'categories'
      );
    }
  }
  const amounts = purchases.map((row) => ({ row, amount: entryCents(row, currency) }));
  const largest = rank(
    amounts.filter(({ amount }) => amount > 0),
    ({ amount }) => amount
  )[0];
  if (largest) {
    out.name('largest-name', 'Largest single purchase title', largest.row.title, 'spending');
    out.date('largest-date', 'Date of the largest purchase', largest.row.date, 'spending');
    money(
      'largest',
      'Largest single purchase amount with a known rate',
      largest.amount,
      'spending'
    );
  }
  const names = new Map();
  const weekdays = new Map();
  const currencies = new Map();
  for (const { row, amount } of amounts) {
    const title = cleanName(row.merchant || row.title);
    if (title) {
      const key = title.normalize('NFKC').toLowerCase();
      const group = names.get(key) || { title, count: 0, total: 0, low: Infinity, high: -Infinity };
      group.count += 1;
      group.total += amount;
      group.low = Math.min(group.low, amount);
      group.high = Math.max(group.high, amount);
      names.set(key, group);
    }
    const weekday = parseDay(row.date).getUTCDay();
    weekdays.set(weekday, (weekdays.get(weekday) ?? 0) + amount);
    const original = originalCurrency(row);
    currencies.set(original, (currencies.get(original) ?? 0) + amount);
  }
  const repeat = rank(names.values(), (group) => group.count)[0];
  if (repeat?.count > 1) {
    out.name('repeat-name', 'Most repeated merchant or title name', repeat.title, 'spending');
    out.count(
      'repeat-count',
      'Purchases from the most repeated merchant or title',
      repeat.count,
      'spending'
    );
    money(
      'repeat-total',
      'Total for the most repeated merchant or title',
      repeat.total,
      'spending'
    );
    if (repeat.low !== repeat.high) {
      money(
        'repeat-low',
        'Lowest purchase total from this merchant or title (quantities may vary)',
        repeat.low,
        'spending'
      );
      money(
        'repeat-high',
        'Highest purchase total from this merchant or title (quantities may vary)',
        repeat.high,
        'spending'
      );
    }
  }
  const weekdayName = new Intl.DateTimeFormat(out.language === 'ar' ? 'ar-LB' : 'en-GB', {
    weekday: 'long',
    timeZone: 'UTC',
  });
  const weekdayNames = [...weekdays].filter(([, value]) => Number.isFinite(value));
  const busiest = rank(weekdayNames, (row) => row[1])[0];
  if (busiest && Number.isFinite(totalSpend)) {
    const [weekday, spent] = busiest;
    const name = weekdayName.format(new Date(Date.UTC(2026, 0, 4 + weekday)));
    out.add('weekday', 'Highest-spending weekday name', weekday, name, 'spending');
    money('weekday-total', 'Spending on the highest-spending weekday', spent, 'spending');
    const dayLabels = [
      'Sunday',
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
    ];
    for (const [day, amount] of weekdayNames.sort(([a], [b]) => a - b))
      money(
        'weekday-' + day,
        'Total spending on ' + dayLabels[day] + ' in the selected period',
        amount,
        'spending'
      );
  }
  if (totalSpend > 0)
    for (const code of ['LBP', 'USD']) {
      out.share(
        code + '-share',
        'Share of total spending originally recorded in ' + code,
        (currencies.get(code) ?? 0) / totalSpend,
        'money'
      );
    }
  const lastIncome = entries
    .filter((row) => row.type === 'income' && row.date <= end)
    .sort(byDate)
    .at(-1);
  if (lastIncome) {
    out.date(
      'last-income-date',
      'Date of the last recorded income through this period',
      lastIncome.date,
      'money'
    );
    money(
      'since-income',
      'Spending since the last income, including its date',
      sum(
        entries.filter((row) => row.type === 'expense' && inRange(row.date, lastIncome.date, end)),
        currency
      )
    );
  }
  for (const [index, budget] of (data.budgets || [])
    .filter((b) => inRange(end, b.start, b.end))
    .slice(0, 3)
    .entries()) {
    const limit = cents(budget.amount);
    const spent = budgetSpending(entries, budget, end);
    const elapsed = daysUntil(end, budget.start) + 1;
    if (!(limit > 0 && Number.isFinite(spent) && elapsed > 0)) continue;
    const key = 'budget-' + (index + 1);
    out.name(key + '-name', 'Name of an active spending budget', budget.title, 'budgets');
    out.money(key + '-limit', 'Active budget limit', limit, 'budgets', 'USD');
    out.share(key + '-used', 'Share of this budget already used', spent / limit, 'budgets');
    out.share(
      key + '-elapsed',
      'Share of this budget period elapsed',
      elapsed / (daysUntil(budget.end, budget.start) + 1),
      'budgets'
    );
    if (!(spent > 0 && spent < limit)) continue;
    const projectedDays = Math.ceil(limit / (spent / elapsed)) - 1;
    if (projectedDays >= elapsed && projectedDays <= daysUntil(budget.end, budget.start))
      out.date(
        key + '-projection',
        'Estimated date this budget reaches its limit if spending pace continues',
        addDays(budget.start, projectedDays),
        'budgets'
      );
  }
  const bills = buildWorkspaceReport('renewals', data, user, {
    ...opts,
    start: current,
    end: addDays(current, 13),
  }).rows.slice(0, 3);
  for (const [index, [date, name, , amount]] of bills.entries()) {
    const key = 'bill-' + (index + 1);
    out.name(key + '-name', 'Name of an upcoming bill', name, 'money');
    out.date(key + '-date', 'Date of that upcoming bill', date, 'money');
    out.money(key + '-amount', 'Recorded amount of that upcoming bill', amount, 'money', 'USD');
  }
  return purchases.length + income.length;
}

function addTaskFacts(out, data, range, current, planDay) {
  const { start, end, previous } = range;
  const tasks = (data.tasks || []).filter((task) => !task.cancelled);
  const completed = tasks.filter(
    (task) => task.completed && inRange(task.completed_on, start, end)
  );
  const open = tasks.filter(
    (task) =>
      !task.completed && task.due && (planDay ? task.due <= planDay : inRange(task.due, start, end))
  );
  const overdue = open.filter((task) => task.due < current);
  const estimates = open.filter((task) => Number(task.estimate_minutes) > 0);
  if (estimates.length) {
    out.count(
      'estimated-minutes',
      'Combined estimated minutes of open tasks with estimates',
      estimates.reduce((total, task) => total + Number(task.estimate_minutes), 0),
      'tasks'
    );
    out.count(
      'missing-estimates',
      'Number of open tasks without a time estimate',
      open.length - estimates.length,
      'tasks'
    );
  }
  out.count('completed', 'Tasks completed in the selected period', completed.length, 'tasks');
  out.count(
    'open',
    planDay ? 'Open tasks due by the planned day' : 'Open tasks due in the selected period',
    open.length,
    'tasks'
  );
  out.count('overdue', 'Overdue tasks among those open', overdue.length, 'tasks');
  if (previous) {
    const prior = tasks.filter(
      (task) => task.completed && inRange(task.completed_on, previous.start, previous.end)
    ).length;
    out.count(
      'completed-previous',
      'Tasks completed in the prior equally long period',
      prior,
      'tasks'
    );
    out.count(
      'completed-change',
      'Change in completed tasks versus the prior period',
      completed.length - prior,
      'tasks'
    );
  }
  const oldest = [...overdue].sort((a, b) => a.due.localeCompare(b.due))[0];
  if (oldest) {
    out.name('oldest-name', 'Oldest overdue task title', oldest.title, 'tasks');
    out.date('oldest-due', 'Due date of the oldest overdue task', oldest.due, 'tasks');
  }
  const postponed = rank(
    [...open, ...completed].filter((task) => task.postponements > 0),
    (task) => task.postponements
  )[0];
  if (postponed) {
    out.name(
      'postponed-name',
      'Title of the most postponed task among these records',
      postponed.title,
      'tasks'
    );
    out.count(
      'postponements',
      'Recorded lifetime postponements of that task',
      Number(postponed.postponements),
      'tasks'
    );
  }
  const completedDates = new Set(completed.map((task) => task.completed_on));
  let streak = 0;
  let longest = 0;
  for (const date of [...completedDates].sort()) {
    streak++;
    longest = Math.max(longest, streak);
    if (!completedDates.has(addDays(date, 1))) streak = 0;
  }
  if (longest)
    out.count(
      'streak',
      'Longest consecutive streak of days with a completed task in the period',
      longest,
      'tasks'
    );
  const ahead = new Map();
  const nextWeek = addDays(current, 6);
  for (const task of tasks)
    if (!task.completed && inRange(task.due, current, nextWeek))
      ahead.set(task.due, (ahead.get(task.due) || 0) + 1);
  const busiest = rank(ahead, (row) => row[1])[0];
  if (busiest) {
    out.date('busiest-day', 'Busiest date over the next week', busiest[0], 'tasks');
    out.count('busiest-count', 'Open tasks due on the busiest upcoming day', busiest[1], 'tasks');
  }
  return completed.length + open.length;
}

export function collectReportFacts(
  report,
  data,
  user,
  selected,
  current,
  language,
  requestedCurrency
) {
  const planDay =
    report.kind === 'day_plan' ? addDays(current, Number(Boolean(report.tomorrow))) : null;
  const selection = planDay
    ? { start: current, end: planDay }
    : report.kind === 'saving_advice'
      ? { start: current.slice(0, 7) + '-01', end: current }
      : chatReportRange(report.command, current, selected);
  const start = selection.start;
  const end = through(selection.end, current);
  const days = daysUntil(end, start) + 1;
  const previous =
    days > 0 && days < daysUntil(start, '1000-01-01')
      ? { start: addDays(start, -days), end: addDays(start, -1) }
      : null;
  const range = { start, end, previous };
  const catalog = currencyCatalog(data.settings);
  const currency = catalog.some(({ code }) => code === requestedCurrency)
    ? requestedCurrency
    : data.settings?.home_currency || 'USD';
  const out = reportFactsBuilder(language, current, catalog);
  out.date('start', 'First date of the selected period', start, 'records');
  out.date('end', 'Last recorded date of the selected period', end, 'records');
  if (planDay) out.date('plan-day', 'Day the user is planning', planDay, 'tasks');
  let records = 0;
  if (report.area !== 'tasks' && report.kind !== 'day_plan' && hasAccess(user, 'money'))
    records += addMoneyFacts(out, data, user, range, current, currency);
  if (report.area !== 'money' && report.kind !== 'saving_advice' && hasAccess(user, 'tasks'))
    records += addTaskFacts(out, data, range, current, planDay);
  out.count('records', 'Number of matching income, expense or task records', records, 'records');
  return { facts: out.facts, records };
}
