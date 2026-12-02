import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  maxReceiptLines,
  moneyCategories,
  shareReceiptDifference,
} from '../../../../shared/expense-splits.js';
import { cents } from '../../../../shared/domain.js';
import {
  currencyCatalog,
  originalCurrency,
  formatMoney,
  savedRates,
} from '../../../../shared/currency.js';
import { workspaceText } from '../../lib/workspace-text.js';
import './receipt-splits.css';

export function ReceiptCategoryPicker({ t, options, value, onChange, label, disabled }) {
  return (
    <select
      aria-label={label || t('Category')}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    >
      {!value && <option value="">{t('Choose a category')}</option>}
      {options.map((category) => (
        <option key={category} value={category}>
          {t(category)}
        </option>
      ))}
    </select>
  );
}

export function ReceiptSplits({
  language,
  receipt,
  lines,
  setLines,
  enabled,
  onEnable,
  total,
  currency,
  settings,
  categories,
  busy,
  autoShared,
}) {
  const t = workspaceText(language);
  const [shared, setShared] = useState(autoShared);
  const totalCents = cents(total || 0);
  const remaining = totalCents - lines.reduce((sum, line) => sum + cents(line.amount || 0), 0);
  const options = [
    ...new Set(
      [...moneyCategories, ...categories, ...lines.map((line) => line.category)].filter(Boolean)
    ),
  ];
  const groups = new Map();
  for (const line of lines) {
    if (!groups.has(line.category)) groups.set(line.category, []);
    groups.get(line.category).push(line);
  }
  const money = (amount) => formatMoney(amount, currency || 'USD', currencyCatalog(settings));
  const distributed = remaining ? shareReceiptDifference(lines, totalCents) : null;
  const update = (id, field, value) => {
    if (field === 'amount') setShared(false);
    setLines((current) =>
      current.map((line) => (line.id === id ? { ...line, [field]: value } : line))
    );
  };
  return (
    <section className="receipt-splits" aria-label={t('Receipt items')}>
      <label className="receipt-split-toggle">
        <input
          type="checkbox"
          checked={enabled}
          disabled={busy}
          onChange={(event) => onEnable(event.target.checked)}
        />
        {t('Split this receipt into categories')}
      </label>
      {enabled && (
        <>
          <p>
            {t(
              'Check the items and categories before saving. Split amounts must match the expense total.'
            )}
          </p>
          <div className="receipt-adjustments">
            {[
              ['tax', receipt.taxIncluded ? 'Tax included in prices' : 'Tax'],
              ['service', 'Service charge'],
              ['discount', 'Discount'],
            ]
              .filter(([key]) => receipt[key] != null)
              .map(([key, label]) => (
                <span key={key}>
                  {t(label)} <bdi>{money(cents(receipt[key]))}</bdi>
                </span>
              ))}
          </div>
          {[...groups].map(([category, items]) => {
            const name = t(category || 'Uncategorized items');
            const subtotal = items.reduce((sum, line) => sum + cents(line.amount || 0), 0);
            return (
              <div className="receipt-split-group" key={category}>
                <details open={category === '' || undefined}>
                  <summary>
                    <span dir="auto">{name}</span>
                    <bdi>{money(subtotal)}</bdi>
                  </summary>
                  {items.map((line) => (
                    <fieldset key={line.id} disabled={busy}>
                      <legend>{t('Item {number}', { number: lines.indexOf(line) + 1 })}</legend>
                      <label className="field">
                        <span>{t('Item name')}</span>
                        <input
                          maxLength={160}
                          dir="auto"
                          value={line.title}
                          onChange={(event) => update(line.id, 'title', event.target.value)}
                        />
                      </label>
                      <label className="field">
                        <span>{t('Amount')}</span>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="any"
                          value={line.amount}
                          onChange={(event) => update(line.id, 'amount', event.target.value)}
                        />
                      </label>
                      <label className="field">
                        <span>{t('Category')}</span>
                        <ReceiptCategoryPicker
                          t={t}
                          options={options}
                          value={line.category}
                          onChange={(value) => update(line.id, 'category', value)}
                        />
                      </label>
                      <button
                        className="secondary"
                        type="button"
                        onClick={() => {
                          setShared(false);
                          setLines((current) => current.filter((item) => item.id !== line.id));
                        }}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                        {t('Remove item')}
                      </button>
                    </fieldset>
                  ))}
                </details>
                <div className="receipt-group-picker">
                  <ReceiptCategoryPicker
                    t={t}
                    options={options}
                    value={category}
                    label={t('Change category for {category}', { category: name })}
                    disabled={busy}
                    onChange={(value) =>
                      setLines((current) =>
                        current.map((line) =>
                          line.category === category ? { ...line, category: value } : line
                        )
                      )
                    }
                  />
                </div>
              </div>
            );
          })}
          <div className="button-row">
            <button
              className="secondary"
              type="button"
              disabled={busy || lines.length >= maxReceiptLines}
              onClick={() => {
                setShared(false);
                setLines((current) => [...current, receiptLine()]);
              }}
            >
              <Plus size={15} aria-hidden="true" />
              {t('Add item line')}
            </button>
            {remaining !== 0 && lines.length > 0 && (
              <button
                className="secondary"
                type="button"
                disabled={busy || !distributed}
                onClick={() => {
                  setLines(distributed);
                  setShared(true);
                }}
              >
                {t('Spread the difference across items')}
              </button>
            )}
          </div>
          <p className="receipt-split-difference" role="status">
            {t(
              !lines.length
                ? 'Add at least one item line'
                : remaining === 0
                  ? 'Split total matches'
                  : remaining < 0
                    ? 'Over the receipt total'
                    : 'Still to assign'
            )}{' '}
            {remaining !== 0 && <bdi>{money(Math.abs(remaining))}</bdi>}
            {shared && remaining === 0 && <> · {t('Adjustment spread across items')}</>}
          </p>
        </>
      )}
    </section>
  );
}

export function ReceiptBreakdown({ entry, language }) {
  if (!entry.splits?.length) return null;
  const t = workspaceText(language);
  return (
    <details className="receipt-breakdown">
      <summary>{t('Receipt items')}</summary>
      <ul className="receipt-split-lines">
        {entry.splits.map((line, index) => (
          <li key={index}>
            <bdi>{line.title}</bdi> · {t(line.category)} ·{' '}
            <bdi>{formatMoney(cents(line.amount), originalCurrency(entry), savedRates(entry))}</bdi>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function receiptLine(item = {}) {
  return {
    id: crypto.randomUUID(),
    title: item.title || '',
    amount: item.amount ?? '',
    category: item.category || '',
  };
}

export function prepareReceiptLines(receipt, total) {
  const lines = receipt?.items?.map(receiptLine) || [];
  if (!lines.length) return { lines, autoShared: false };
  const totalCents = cents(total);
  const gap = totalCents - lines.reduce((sum, line) => sum + cents(line.amount), 0);
  const adjustment =
    cents(receipt.taxIncluded ? 0 : (receipt.tax ?? 0)) +
    cents(receipt.service ?? 0) -
    cents(receipt.discount ?? 0);
  const adjusted =
    gap !== 0 && gap === adjustment ? shareReceiptDifference(lines, totalCents) : null;
  return { lines: adjusted || lines, autoShared: !!adjusted };
}
