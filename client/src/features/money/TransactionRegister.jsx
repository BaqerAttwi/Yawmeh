import { friendlyDate } from '../../lib/friendly-date.js';
import React from 'react';
import { Search } from 'lucide-react';
import { cents } from '../../../../shared/domain.js';
import {
  originalCurrency,
  originalAmount,
  formatMoney,
  rateLabel,
  savedRates,
} from '../../../../shared/currency.js';
import { workspaceText } from '../../lib/workspace-text.js';
import { Empty, CardTitle } from '../../components/ui.jsx';
import './transaction-register.css';
import { entryCategories } from '../../../../shared/expense-splits.js';

const types = [
  ['', 'All transactions'],
  ['income', 'Income'],
  ['expense', 'Expense'],
  ['opening', 'Savings you already have'],
  ['withdrawal', 'Savings → spending'],
];
const columns = ['Transaction', 'Category', 'Date', 'Actions', 'Amount'];

export function TransactionRegister({
  language,
  isPhone,
  entries,
  hasRecords,
  newWorkspace,
  thisMonth,
  query,
  onSearch,
  type,
  onType,
  dates,
  review,
  action,
  feedbackId,
  busy,
  onEdit,
  onAdd,
}) {
  const t = workspaceText(language);
  const rows = type ? entries.filter((entry) => entry.type === type) : entries;
  const filtering = Boolean(query || type);
  const emptyText = filtering
    ? 'No transactions match this view.'
    : newWorkspace
      ? 'Start by recording your first transaction.'
      : thisMonth
        ? 'No transactions this month yet.'
        : 'No transactions match this view.';
  const controls = (
    <>
      <label className="search-box">
        <Search size={17} aria-hidden="true" />
        <span className="sr-only">{t('Search transactions')}</span>
        <input
          placeholder={t(isPhone ? 'Search…' : 'Search transactions, categories or notes…')}
          value={query}
          onChange={(event) => onSearch(event.target.value)}
        />
      </label>
      <label className="transaction-type">
        <span className="sr-only">{t('Transaction type')}</span>
        <select value={type} onChange={(event) => onType(event.target.value)}>
          {types.map(([value, label]) => (
            <option key={value} value={value}>
              {t(label)}
            </option>
          ))}
        </select>
      </label>
      {dates}
    </>
  );
  return (
    <section
      className={
        'card money-tab-panel transaction-register' +
        (rows.length ? '' : ' transaction-register-empty')
      }
    >
      <CardTitle
        title={t('Transactions')}
        subtitle={rows.length ? t('Income, expenses, and savings transfers.') : undefined}
        action={rows.length ? action : undefined}
      />
      {rows.length > 0 ? (
        <div className="transaction-toolbar">
          {controls}
          {review}
        </div>
      ) : (
        <div className="transaction-empty-tools">
          {hasRecords && (
            <details className="transaction-empty-filters">
              <summary>{t('Change transaction filters')}</summary>
              <div className="transaction-filter-fields">{controls}</div>
            </details>
          )}
          {review}
        </div>
      )}
      {rows.length ? (
        <div className="table-wrap register-table-wrap">
          <table role="table" aria-label={t('Transactions')}>
            <thead role="rowgroup">
              <tr role="row">
                {columns.map((label) => (
                  <th role="columnheader" key={label} scope="col">
                    {t(label)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody role="rowgroup">
              {rows.map((entry) => {
                const currency = originalCurrency(entry),
                  rates = savedRates(entry),
                  amount = formatMoney(Math.abs(cents(originalAmount(entry))), currency, rates);
                const directionMark =
                  entry.type === 'expense' ? '−' : entry.type === 'withdrawal' ? '↔' : '+';
                return (
                  <tr
                    key={entry.id}
                    role="row"
                    className={
                      feedbackId != null && String(feedbackId) === String(entry.id)
                        ? 'transaction-feedback'
                        : undefined
                    }
                  >
                    <td role="cell" className="register-title">
                      <strong dir="auto">
                        {entry.title}
                        {entry.voided_on ? t(' · Reversed') : ''}
                      </strong>
                      <small className="register-details">
                        {entry.type === 'income' && (
                          <span>
                            {t('Income · {amount} to savings', {
                              amount: formatMoney(cents(entry.saved), currency, rates),
                            })}
                          </span>
                        )}
                        {entry.note && <span dir="auto">{entry.note}</span>}
                        <span>{rateLabel(entry)}</span>
                      </small>
                    </td>
                    <td role="cell" className="register-category">
                      <span className="category" dir="auto">
                        {entryCategories(entry)
                          .map((category) => t(category))
                          .join(' · ')}
                      </span>
                    </td>
                    <td role="cell" className="register-date">
                      <time dateTime={entry.date}>
                        {friendlyDate(entry.date, undefined, language)}
                      </time>
                    </td>
                    <td role="cell" className="register-edit">
                      {!entry.voided_on && (
                        <button
                          type="button"
                          className="text-button"
                          aria-label={t('Edit {name}', { name: entry.title })}
                          disabled={busy}
                          onClick={() => onEdit(entry)}
                        >
                          {t('Edit')}
                        </button>
                      )}
                    </td>
                    <td
                      role="cell"
                      className={`amount register-amount ${['income', 'opening'].includes(entry.type) ? 'positive' : ''}`}
                    >
                      <bdi>
                        {directionMark}
                        {amount}
                      </bdi>
                      {entry.original_currency && (
                        <small className="today-block">
                          {t('Paid from USD')} <bdi>{formatMoney(cents(entry.amount))}</bdi>
                        </small>
                      )}
                    </td>
                    {entry.note && (
                      <td role="cell" className="register-mobile-note" colSpan={columns.length}>
                        <span dir="auto">{entry.note}</span>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty text={t(emptyText)}>
          {hasRecords && filtering ? (
            <button
              type="button"
              className="primary"
              onClick={() => {
                onSearch('');
                onType('');
              }}
            >
              {t('Clear filters')}
            </button>
          ) : (
            <button
              type="button"
              className="primary"
              data-tour="add-first-transaction"
              disabled={busy}
              onClick={onAdd}
            >
              {t('Add transaction')}
            </button>
          )}
        </Empty>
      )}
    </section>
  );
}
