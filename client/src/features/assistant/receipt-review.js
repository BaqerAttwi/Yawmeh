import { itemCategoryKey, maxReceiptLines } from '../../../../shared/expense-splits.js';

export function receiptReview(
  { merchant, amount, currency, tax, service, discount, taxIncluded, items = [] },
  catalog,
  entries
) {
  let entryCurrency = '';
  if (currency) {
    const name = new Intl.DisplayNames('en', { type: 'currency', fallback: 'none' }).of(currency);
    const symbol = new Intl.NumberFormat('en', { style: 'currency', currency })
      .formatToParts(0)
      .find((part) => part.type === 'currency')?.value;
    entryCurrency =
      (
        catalog.find((item) => item.code.toUpperCase() === currency) ||
        catalog.find(
          (item) =>
            (item.name && item.name.toLowerCase() === name?.toLowerCase()) ||
            (symbol !== currency && item.symbol === symbol)
        )
      )?.code || '';
  }
  const remembered = new Map();
  for (const entry of entries
    .filter((record) => !record.voided_on && record.splits?.length)
    .sort((a, b) => a.id - b.id)) {
    for (const line of entry.splits) remembered.set(itemCategoryKey(line.title), line.category);
  }
  const lines = items.slice(0, maxReceiptLines).map((item) => ({
    ...item,
    category: remembered.get(itemCategoryKey(item.title)) || item.category || '',
  }));
  return {
    title: merchant || '',
    amount: amount ?? '',
    currency: entryCurrency,
    receipt: { currency, tax, service, discount, taxIncluded, items: lines },
  };
}
