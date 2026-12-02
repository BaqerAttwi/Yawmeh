import {
  currencyCatalog,
  currencyOf,
  entryCents,
  formatMoney,
} from '../../../../shared/currency.js';
import { expenseAllocations } from '../../../../shared/expense-splits.js';
import { taskCategory } from '../../../../shared/domain.js';
import { addDays } from '../../../../shared/planner.js';
import { priorMonthIncomeDate } from '../../../../shared/money-dates.js';
import { buildWorkspaceReport, workspaceOverview } from '../../../../shared/workspace-reports.js';

const cleanLabel = (value) =>
  String(value || 'Other')
    .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim() || 'Other';
const label = (value) => cleanLabel(value).replace(/[“”]/g, '').slice(0, 90);
const nameKey = (value) => cleanLabel(value).normalize('NFKC').toLowerCase();
const inPeriod = (date, start, end) => date && date >= start && date <= end;
const dayCount = (start, end) => Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1;
const percent = (value) =>
  Number.isFinite(value)
    ? new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 1 }).format(value)
    : 'unavailable';
const difference = (now, previous) =>
  Number.isFinite(now) && Number.isFinite(previous) && previous !== 0
    ? percent((now - previous) / Math.abs(previous))
    : 'unavailable';

function moneyComparisons(data, user, range, overview, display) {
  const { start, end, current, currency } = range;
  const through = end < current ? end : current;
  const elapsed = dayCount(start, through);
  const canCompare = elapsed > 0 && dayCount('1000-01-01', start) > elapsed;
  const previous = canCompare
    ? { ...range, start: addDays(start, -elapsed), end: addDays(start, -1) }
    : null;
  const before = previous ? workspaceOverview('money', data, user, previous) : null;
  const entries = data.entries || [];
  const incomeFor = (from, to) =>
    entries.filter(
      (entry) => entry.type === 'income' && !entry.voided_on && inPeriod(entry.date, from, to)
    );
  const savedFrom = (rows) =>
    rows.reduce((sum, entry) => sum + entryCents(entry, currency, 'saved'), 0);
  const income = incomeFor(start, through),
    saved = savedFrom(income);
  const previousSaved = before ? savedFrom(incomeFor(previous.start, previous.end)) : null;
  const evidence = [
    {
      id: 'previous',
      detail: before
        ? `Previous ${elapsed}-day period, ${previous.start} to ${previous.end}: income ${display(before.income)}, spending ${display(before.expenses)}, difference ${display(before.net)}, allocated to savings ${display(previousSaved)}. Changes versus that period: income ${difference(overview.income, before.income)}, spending ${difference(overview.expenses, before.expenses)}, difference ${difference(overview.net, before.net)}, savings allocation ${difference(saved, previousSaved)}.`
        : 'A recorded-period comparison is unavailable.',
    },
  ];
  const dates = [...new Set(income.map((entry) => entry.date))].sort();
  evidence.push({
    id: 'income-dates',
    detail: dates.length
      ? `Income was recorded on ${dates.slice(0, 18).join(', ')}.${dates.length > 18 ? ' Additional income dates omitted.' : ''}`
      : 'No income entries were recorded in the selected period.',
  });
  const firstOfMonth = current.slice(0, 7) + '-01';
  const followOn = through < current ? addDays(through, 1) : null;
  const boundary =
    followOn?.endsWith('-01') &&
    entries.some((entry) => entry.type === 'income' && !entry.voided_on && entry.date === followOn)
      ? followOn
      : null;
  const previousMonthEnd = priorMonthIncomeDate(firstOfMonth, []);
  const hasPreviousMonthIncome =
    previousMonthEnd &&
    entries.some(
      (entry) =>
        entry.type === 'income' &&
        !entry.voided_on &&
        inPeriod(entry.date, previousMonthEnd.slice(0, 7) + '-01', previousMonthEnd)
    );
  const salaryCheck =
    !income.length && boundary
      ? `No income in this period, with income recorded on ${boundary} immediately after it. Check the receipt date; its pay period is unknown.`
      : start === firstOfMonth && !income.length && priorMonthIncomeDate(current, entries)
        ? 'No income recorded this month so far. If a payment is missing, check its actual receipt date before entering it.'
        : previousMonthEnd && !hasPreviousMonthIncome && dates.includes(firstOfMonth)
          ? `Income was recorded on ${firstOfMonth}, with no recorded income in the previous month. Check the actual receipt date; the payment’s pay period is unknown.`
          : '';
  const purchases = entries.filter(
    (entry) => entry.type === 'expense' && !entry.voided_on && inPeriod(entry.date, start, through)
  );
  const uncategorized = purchases.reduce((sum, entry) => {
    if (entry.splits?.length)
      return (
        sum +
        expenseAllocations(entry, currency).reduce(
          (subtotal, line) => subtotal + (!line.category ? line.cents : 0),
          0
        )
      );
    return (
      sum +
      (!entry.category ||
      (entry.category_review_requested && !entry.reviewed && entry.category === 'Other')
        ? entryCents(entry, currency)
        : 0)
    );
  }, 0);
  evidence.push({
    id: 'savings-rate',
    detail: `Allocated to savings from recorded income: ${display(saved)}. Savings rate: ${overview.income > 0 ? percent(saved / overview.income) : 'unavailable without known income'}.`,
  });
  evidence.push({
    id: 'uncategorized',
    detail: `Uncategorized spending: ${display(uncategorized)}; share of spending: ${overview.expenses > 0 ? percent(uncategorized / overview.expenses) : 'unavailable'}.`,
  });
  const budgets = buildWorkspaceReport('budgets', data, user, {
    ...range,
    start: current,
    end: current,
  })
    .rows.slice(0, 3)
    .map(
      ([title, from, budgetEnd, limit, spent]) =>
        `“${label(title)}”: ${formatMoney(spent)} of ${formatMoney(limit)} used (${limit > 0 ? percent(spent / limit) : 'unavailable'}); ${percent(dayCount(from, current) / dayCount(from, budgetEnd))} of the budget period has elapsed, with ${dayCount(current, budgetEnd) - 1} days left until ${budgetEnd}.`
    );
  evidence.push({ id: 'budgets', detail: budgets.join(' ') || 'No active spending budget today.' });
  const bills = buildWorkspaceReport('renewals', data, user, {
    ...range,
    start: current,
    end: addDays(current, 13),
  })
    .rows.slice(0, 6)
    .map(
      ([date, title, schedule, amount]) =>
        `“${label(title)}” on ${date} for ${formatMoney(amount)} (${schedule.toLowerCase()}).`
    );
  evidence.push({
    id: 'bills',
    detail: bills.length
      ? `Planned bills in the next 14 days: ${bills.join(' ')}`
      : 'No planned bills in the next 14 days.',
  });
  const implications = [
    evidence.find((row) => row.id === 'savings-rate').detail,
    evidence.find((row) => row.id === 'budgets').detail,
    salaryCheck,
  ].filter(Boolean);
  evidence.push({ id: 'implications', detail: implications.join(' ') });
  const oldCategories = new Map(
    previous
      ? buildWorkspaceReport('expenses', data, user, previous).rows.map(([key, , amount]) => [
          key,
          amount,
        ])
      : []
  );
  return { evidence, previous, oldCategories };
}

function moneyEvidence(data, user, range, overview, display, catalog) {
  const { income, expenses, net } = overview;
  const { start, end, current, currency } = range;
  const evidence = [
    {
      id: 'totals',
      detail: `Recorded income ${display(income)}; spending ${display(expenses)}; difference ${display(net)}.`,
    },
  ];
  const comparison = moneyComparisons(data, user, range, overview, display);
  const purchases = (data.entries || []).filter(
    (entry) =>
      entry.type === 'expense' &&
      !entry.voided_on &&
      inPeriod(entry.date, start, end) &&
      entry.date <= current
  );
  const groups = new Map();
  let largest;
  for (const purchase of purchases) {
    const amount = entryCents(purchase, currency);
    if (amount > 0 && (!largest || amount > largest.amount)) largest = { purchase, amount };
    const code = currencyOf(purchase),
      nativeAmount = entryCents(purchase, code);
    if (!(nativeAmount > 0)) continue;
    const name = label(purchase.title);
    const key = JSON.stringify([nameKey(purchase.title), nameKey(purchase.category), code]);
    const price = { amount: nativeAmount, date: purchase.date };
    const group = groups.get(key);
    if (group) {
      group.count++;
      group.total += nativeAmount;
      if (nativeAmount < group.low.amount) group.low = price;
      if (nativeAmount > group.high.amount) group.high = price;
    } else groups.set(key, { name, code, count: 1, total: nativeAmount, low: price, high: price });
  }
  const repeat = [...groups.values()]
    .filter((group) => group.count > 1)
    .sort((a, b) => b.count - a.count);
  const compared = repeat.filter((group) => group.low.amount < group.high.amount).slice(0, 3);
  for (const [index, { name, code, count, total, low, high }] of compared.entries()) {
    const money = (value) => formatMoney(value, code, catalog);
    evidence.push({
      id: `price-${index + 1}`,
      detail: `“${name}” appeared on ${count} purchases totaling ${money(total)}. Lowest recorded purchase: ${money(low.amount)} on ${low.date}; highest: ${money(high.amount)} on ${high.date}. The amounts are per purchase, and quantities may differ.`,
    });
  }
  for (const [index, { name, code, count, total }] of repeat
    .filter((group) => !compared.includes(group))
    .slice(0, 2)
    .entries()) {
    evidence.push({
      id: `repeat-${index + 1}`,
      detail: `“${name}” appeared on ${count} purchases totaling ${formatMoney(total, code, catalog)}.`,
    });
  }
  if (largest) {
    const { purchase, amount } = largest;
    evidence.push({
      id: 'largest',
      detail: `Largest purchase with a known report-currency value: “${label(purchase.title)}” on ${purchase.date} for ${display(amount)}.`,
    });
  }
  const categories = buildWorkspaceReport('expenses', data, user, range).rows;
  for (const [index, [name, count, amount]] of categories
    .filter(([, , categoryAmount]) => Number.isFinite(categoryAmount) && categoryAmount > 0)
    .slice(0, 3)
    .entries()) {
    const previous = comparison.oldCategories.get(name) ?? 0;
    evidence.push({
      id: `category-${index + 1}`,
      detail: `“${label(name)}” accounted for ${display(amount)} across ${count} purchases.${comparison.previous ? ` Previous same-length period: ${display(previous)}; change ${display(amount - previous)} (${difference(amount, previous)}).` : ''}`,
    });
  }
  if (comparison.previous) {
    const currentCategories = new Map(categories.map(([name, , amount]) => [name, amount]));
    const drivers = [...new Set([...currentCategories.keys(), ...comparison.oldCategories.keys()])]
      .map((name) => {
        const now = currentCategories.get(name) ?? 0,
          previous = comparison.oldCategories.get(name) ?? 0;
        return { name, now, previous, change: now - previous };
      })
      .filter((row) => Number.isFinite(row.change) && row.change !== 0)
      .sort((a, b) => Math.abs(b.change) - Math.abs(a.change) || a.name.localeCompare(b.name))
      .slice(0, 2);
    if (drivers.length)
      evidence.push({
        id: 'drivers',
        detail: drivers
          .map(
            ({ name, now, previous, change }) =>
              `“${label(name)}”: ${display(now)} this period versus ${display(previous)} previously; change ${display(change)} (${difference(now, previous)}).`
          )
          .join(' '),
      });
  }
  evidence.push(...comparison.evidence);
  return evidence;
}

export function reportEvidence(area, data, user, selected, current) {
  const currency = data.settings?.home_currency || 'USD',
    catalog = currencyCatalog(data.settings);
  const range = { ...selected, current, currency };
  const overview = workspaceOverview(area, data, user, range);
  if (area === 'money')
    return moneyEvidence(
      data,
      user,
      range,
      overview,
      (value) => formatMoney(value, currency, catalog),
      catalog
    );

  const evidence = [
    {
      id: 'totals',
      detail: `${overview.completed} tasks completed during the period. ${overview.open} tasks due in the period are still open, including ${overview.overdue} overdue.`,
    },
  ];
  const open = (data.tasks || []).filter(
    (task) => !task.completed && !task.cancelled && inPeriod(task.due, selected.start, selected.end)
  );
  const dueDates = new Map(),
    categories = new Map();
  for (const task of open) {
    dueDates.set(task.due, (dueDates.get(task.due) || 0) + 1);
    const category = taskCategory(task);
    categories.set(category, (categories.get(category) || 0) + 1);
  }
  const busiest = [...dueDates].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  if (busiest)
    evidence.push({
      id: 'due-date',
      detail: `${busiest[0]} has ${busiest[1]} tasks still open, the most on any due date in the period.`,
    });
  const category = [...categories].sort((a, b) => b[1] - a[1])[0];
  if (category)
    evidence.push({
      id: 'category',
      detail: `“${label(category[0])}” has ${category[1]} tasks still open.`,
    });
  if (open.length) {
    const minutes = open.reduce((total, task) => total + Number(task.estimate_minutes || 0), 0);
    const missing = open.filter((task) => !task.estimate_minutes).length;
    evidence.push({
      id: 'time',
      detail: `Known estimates total ${minutes} minutes. ${missing} open tasks have no estimate.`,
    });
  }
  return evidence;
}
