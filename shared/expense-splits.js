import { entryCents } from './currency.js';

export const moneyCategories = [
  'Food & drinks',
  'Groceries',
  'Dining out',
  'Housing',
  'Utilities',
  'Transport',
  'Shopping',
  'Health',
  'Insurance',
  'Learning',
  'Entertainment',
  'Travel',
  'Gifts',
  'Bills',
  'Work',
  'Freelance',
  'Savings',
  'Other',
];
export const maxReceiptLines = 40;
export const maxScanCategories = 80;
export function receiptScanCategories(categories) {
  return [
    ...new Set(
      categories
        .map((name) => name.trim())
        .filter((name) => name && name.length <= 80 && !moneyCategories.includes(name))
    ),
  ].slice(0, maxScanCategories);
}

export function shareReceiptDifference(lines, total) {
  const amounts = lines.map((line) => Math.round(Number(line.amount) * 100));
  if (
    !Number.isSafeInteger(total) ||
    total < amounts.length ||
    !amounts.length ||
    amounts.some(
      (amount, index) =>
        !Number.isSafeInteger(amount) ||
        amount < 1 ||
        Math.abs(Number(lines[index].amount) * 100 - amount) >= 0.00001
    )
  )
    return null;
  const subtotal = amounts.reduce((sum, amount) => sum + amount, 0);
  const largest = amounts.indexOf(Math.max(...amounts));
  const gap = total - subtotal;
  // Round each item's share to cents. Give the rounding remainder to the largest item.
  const divisor = BigInt(subtotal);
  const weight = BigInt(Math.abs(gap));
  let adjusted = amounts.map((amount, index) =>
    index === largest
      ? 0
      : amount + Math.sign(gap) * Number((BigInt(amount) * weight + divisor / 2n) / divisor)
  );
  adjusted[largest] = total - adjusted.reduce((sum, amount) => sum + amount, 0);
  if (adjusted.some((amount) => amount < 1)) {
    // For very small totals, first reserve one cent per item, then apportion the rest.
    adjusted = amounts.map((amount, index) =>
      index === largest
        ? 0
        : 1 + Number((BigInt(amount) * BigInt(total - amounts.length)) / divisor)
    );
    adjusted[largest] = total - adjusted.reduce((sum, amount) => sum + amount, 0);
  }
  return lines.map((line, index) => ({ ...line, amount: adjusted[index] / 100 }));
}
export const itemCategoryKey = (title) =>
  title.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
export const entryCategories = (entry) =>
  entry.splits?.length
    ? [...new Set(entry.splits.map((split) => split.category))]
    : [entry.category || 'Other'];
export function workspaceMoneyCategories(data) {
  return [
    ...new Set(
      [
        ...data.entries.flatMap(entryCategories),
        ...['items', 'budgets', 'subscriptions'].flatMap((key) =>
          (data[key] || []).map((record) => record.category)
        ),
      ].filter(Boolean)
    ),
  ];
}

export function expenseAllocations(entry, currency = 'USD') {
  const total = entryCents(entry, currency);
  if (!entry.splits?.length) return [{ category: entry.category || 'Other', cents: total }];
  const nativeTotal = Math.round((entry.original_amount ?? entry.amount) * 100);
  let nativeUsed = 0,
    convertedUsed = 0;
  return entry.splits.map((split) => {
    nativeUsed += Math.round(split.amount * 100);
    // Allocate rounding differences cumulatively so the splits add up to the converted receipt.
    const converted = Math.round((nativeUsed / nativeTotal) * total);
    const cents = converted - convertedUsed;
    convertedUsed = converted;
    return { category: split.category, cents };
  });
}

export function expenseCategoryTotals(entries, currency = 'USD') {
  const groups = new Map();
  for (const entry of entries) {
    if (entry.voided_on || entry.type !== 'expense') continue;
    const counted = new Set();
    for (const { category, cents } of expenseAllocations(entry, currency)) {
      const row = groups.get(category) || { category, count: 0, amount: 0 };
      row.amount += cents;
      if (!counted.has(category)) {
        row.count++;
        counted.add(category);
      }
      groups.set(category, row);
    }
  }
  return [...groups.values()];
}

export function budgetSpending(entries, budget, through = budget.end) {
  const end = through < budget.end ? through : budget.end;
  return entries.reduce((sum, entry) => {
    if (
      entry.type !== 'expense' ||
      entry.voided_on ||
      entry.date < budget.start ||
      entry.date > end
    )
      return sum;
    if (!budget.category) return sum + entryCents(entry, 'USD');
    return expenseAllocations(entry, 'USD').reduce(
      (subtotal, split) => (split.category === budget.category ? subtotal + split.cents : subtotal),
      sum
    );
  }, 0);
}
