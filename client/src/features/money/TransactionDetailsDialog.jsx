import { friendlyDate } from '../../lib/friendly-date.js';
import React, { useEffect, useRef, useState } from 'react';
import { entryDetailsSchema } from '../../../../shared/validation.js';
import {
  formatMoney,
  originalCurrency,
  originalAmount,
  savedRates,
} from '../../../../shared/currency.js';
import { cents } from '../../../../shared/domain.js';
import { Field, HelpNote } from '../../components/ui.jsx';
import { workspaceText } from '../../lib/workspace-text.js';
import { MoneyCategoryField } from './MoneyCategoryField.jsx';
import { ReceiptCategoryPicker } from './ReceiptSplits.jsx';
import { moneyCategories } from '../../../../shared/expense-splits.js';

export function TransactionDetailsDialog({
  entry,
  current,
  language,
  categories,
  busy,
  error,
  onClose,
  onSave,
  review = false,
}) {
  const dialog = useRef(null);
  const [validation, setValidation] = useState('');
  const [items, setItems] = useState(() => entry.splits || []);
  const t = workspaceText(language);
  const options = [
    ...new Set([...moneyCategories, ...categories, ...items.map((item) => item.category)]),
  ];
  const updateItem = (index, field, value) =>
    setItems((currentItems) =>
      currentItems.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  function submit(event) {
    event.preventDefault();
    const edits = items.flatMap(({ title, category }, index) =>
      title === entry.splits[index].title && category === entry.splits[index].category
        ? []
        : [{ line: index + 1, title, category }]
    );
    const result = entryDetailsSchema.safeParse({
      ...Object.fromEntries(new FormData(event.currentTarget)),
      ...(edits.length ? { splits: edits } : {}),
    });
    if (!result.success) {
      setValidation(
        t(
          review
            ? 'Enter a valid name, category and note.'
            : 'Enter a valid name, date, category and note.'
        )
      );
      return;
    }
    const details = result.data;
    if (details.date && details.date > current) {
      setValidation(t('Transactions cannot be dated in the future.'));
      return;
    }
    if (details.date === entry.date) delete details.date;
    setValidation('');
    void onSave(entry, review ? { ...details, reviewed: true } : details);
  }
  return (
    <dialog
      ref={dialog}
      dir={language === 'ar' ? 'rtl' : 'ltr'}
      aria-labelledby="transaction-details-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <div className="modal-heading">
        <div>
          <h2 id="transaction-details-title">
            {t(review ? 'Review category' : 'Edit transaction')}
          </h2>
          <p className="muted">
            <bdi>
              {formatMoney(
                cents(originalAmount(entry)),
                originalCurrency(entry),
                savedRates(entry)
              )}
            </bdi>{' '}
            · <time dateTime={entry.date}>{friendlyDate(entry.date, undefined, language)}</time>
          </p>
        </div>
      </div>
      <form onSubmit={submit}>
        <Field
          label={t('Transaction name')}
          name="title"
          dir="auto"
          defaultValue={entry.title}
          maxLength={160}
          required
        />
        {!review && (
          <Field
            label={t('Date')}
            name="date"
            type="date"
            language={language}
            defaultValue={entry.date}
            max={current}
            required
          />
        )}
        {items.length ? (
          <>
            <input type="hidden" name="category" value={entry.category || 'Other'} />
            <details className="receipt-splits receipt-edit-items">
              <summary>{t('Edit receipt items')}</summary>
              {items.map((item, index) => (
                <fieldset key={index} disabled={busy}>
                  <legend>
                    {t('Item {number}', { number: index + 1 })} ·{' '}
                    <bdi className="receipt-locked-amount">
                      {formatMoney(cents(item.amount), originalCurrency(entry), savedRates(entry))}
                    </bdi>
                  </legend>
                  <label className="field">
                    <span>{t('Item name')}</span>
                    <input
                      maxLength={160}
                      dir="auto"
                      value={item.title}
                      onChange={(event) => updateItem(index, 'title', event.target.value)}
                    />
                  </label>
                  <label className="field">
                    <span>{t('Category')}</span>
                    <ReceiptCategoryPicker
                      t={t}
                      options={options}
                      value={item.category}
                      onChange={(value) => updateItem(index, 'category', value)}
                    />
                  </label>
                </fieldset>
              ))}
            </details>
          </>
        ) : (
          <MoneyCategoryField
            language={language}
            categories={categories}
            value={entry.category || 'Other'}
          />
        )}
        <label className="field">
          <span>{t('Note (optional)')}</span>
          <textarea
            name="note"
            dir="auto"
            defaultValue={entry.note || ''}
            maxLength={2000}
            rows={3}
          />
        </label>
        <HelpNote language={language}>
          {t(
            'To correct the amount or currency, reverse the transaction in History and enter it again.'
          )}
        </HelpNote>
        {(validation || error) && (
          <p className="error" role="alert">
            {validation || t(error)}
          </p>
        )}
        <div className="modal-footer">
          <button type="button" className="secondary" disabled={busy} onClick={onClose}>
            {t('Cancel')}
          </button>
          <button type="submit" className="primary" disabled={busy}>
            {t(review ? 'Confirm review' : 'Save changes')}
          </button>
        </div>
      </form>
    </dialog>
  );
}
