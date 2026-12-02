import React from 'react';
import {
  originalCurrency,
  originalAmount,
  formatMoney,
  savedRates,
} from '../../../../shared/currency.js';
import { cents } from '../../../../shared/domain.js';
import { needsCategoryReview } from '../../lib/receipt-review.js';
import { workspaceText } from '../../lib/workspace-text.js';
import { friendlyDate, friendlyTimestamp } from '../../lib/friendly-date.js';
import './money-review.css';

export function ReceiptDraftList({ drafts, language, busy, onReceipt, onDiscard }) {
  const t = workspaceText(language);
  if (!drafts.length) return <p role="status">{t('No saved receipt drafts.')}</p>;
  return (
    <div className="money-review-list">
      <p className="muted">
        {t('Receipt drafts are saved in this browser until you record or discard them.')}
      </p>
      {drafts.map((draft) => (
        <div className="money-review-row" key={draft.id}>
          <div>
            <strong dir="auto">{draft.initial.title || t('Receipt draft')}</strong>
            <small>
              {draft.initial.date
                ? friendlyDate(draft.initial.date, undefined, language)
                : friendlyTimestamp(draft.createdAt, language, { showTime: false })}
            </small>
          </div>
          <div className="button-row">
            <button
              type="button"
              className="text-button"
              disabled={busy}
              onClick={() => onDiscard(draft)}
            >
              {t('Discard draft')}
            </button>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => onReceipt(draft)}
            >
              {t('Review receipt')}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

export function MoneyReviewQueue({
  drafts,
  entries,
  language,
  busy,
  onReceipt,
  onDiscard,
  onCategory,
}) {
  const t = workspaceText(language);
  const uncategorized = entries.filter(needsCategoryReview);
  return (
    <>
      {drafts.length > 0 && (
        <details className="money-review" open>
          <summary>{t('Finish scanned receipt ({count})', { count: drafts.length })}</summary>
          <ReceiptDraftList
            drafts={drafts}
            language={language}
            busy={busy}
            onReceipt={onReceipt}
            onDiscard={onDiscard}
          />
        </details>
      )}
      {uncategorized.length > 0 && (
        <details className="money-review">
          <summary>
            {t('Needs review')} <span className="count-badge">{uncategorized.length}</span>
          </summary>
          <div className="money-review-list">
            {uncategorized.map((entry) => (
              <div className="money-review-row" key={entry.id}>
                <div>
                  <strong>{entry.title}</strong>
                  <small>
                    {t('Uncategorized expense')} ·{' '}
                    <bdi>
                      {formatMoney(
                        cents(originalAmount(entry)),
                        originalCurrency(entry),
                        savedRates(entry)
                      )}
                    </bdi>
                  </small>
                </div>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() => onCategory(entry)}
                >
                  {t('Review category')}
                </button>
              </div>
            ))}
          </div>
        </details>
      )}
    </>
  );
}
