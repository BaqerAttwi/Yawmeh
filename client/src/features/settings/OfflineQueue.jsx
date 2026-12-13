import { friendlyDate } from '../../lib/friendly-date.js';
import React, { useState } from 'react';
import { entrySchema, schemas } from '../../../../shared/validation.js';
import { captureSchema } from '../../../../shared/daily.js';
import { today } from '../../../../shared/domain.js';
import { Field } from '../../components/ui.jsx';
import {
  offlineKind,
  offlineTitle,
  removeOfflineEntry,
  storeOfflineEntry,
} from '../../lib/offline-entries.js';
import { offlineStatus } from '../../lib/offline-status.js';
import { workspaceText } from '../../lib/workspace-text.js';
import { companionStatusMessage } from '../../../../shared/companion-status.js';
import { usePlan } from '../plans/Plans.jsx';

export function OfflineQueue({
  language,
  records,
  ready,
  offline,
  busy,
  syncing,
  onRetry,
  compact = false,
  showRecords = true,
}) {
  const t = workspaceText(language);
  const capture = ready ? { label: t('Open offline capture'), href: '/offline.html' } : undefined;
  const review = records.filter((record) => record.error).length;
  const status = offlineStatus(language, {
    offline,
    review,
    pending: records.length - review,
    syncing,
    unready: !ready,
    action: capture,
    retry: { label: t('Sync now'), run: onRetry, disabled: busy },
    reviewAction: { label: t('Review pending records'), href: '#offline-queue-records' },
  });
  return (
    <section
      className={compact ? 'offline-menu-content' : 'card everyday-card offline-queue-panel'}
      aria-label={t('Offline queue')}
    >
      <offline-status-row status={status} />
      {compact && capture && status.action !== capture && (
        <a className="offline-capture-link" href={capture.href}>
          {capture.label}
        </a>
      )}
      {showRecords && records.length > 0 && (
        <details
          id={compact ? undefined : 'offline-queue-records'}
          open={offline || review > 0 || undefined}
        >
          <summary>{t('Pending records ({count})', { count: records.length })}</summary>
          {records.map((record) => (
            <OfflineRecord
              key={record.value.offline_sync.id}
              record={record}
              busy={busy}
              onRetry={onRetry}
              t={t}
              language={language}
            />
          ))}
        </details>
      )}
    </section>
  );
}

function OfflineRecord({ record, busy, onRetry, t, language }) {
  const { guardAI } = usePlan();
  const [editing, setEditing] = useState(false),
    [error, setError] = useState('');
  const { value } = record,
    kind = offlineKind(record);
  function save(event) {
    event.preventDefault();
    try {
      const fields = Object.fromEntries(new FormData(event.currentTarget));
      const input = { ...value, ...fields };
      let parsed;
      if (kind === 'entries') {
        parsed = entrySchema.parse(input);
        if (parsed.saved > parsed.amount)
          throw new Error('Savings allocation cannot exceed income.');
        if (parsed.date > today()) throw new Error('Transactions cannot be dated in the future.');
      } else if (kind === 'tasks') parsed = schemas.tasks.parse(input);
      else parsed = captureSchema.parse({ text: input.text });
      storeOfflineEntry({
        ...record,
        value: { ...value, ...parsed },
        error: undefined,
        needsPro: undefined,
      });
      setEditing(false);
      setError('');
      onRetry();
    } catch (failure) {
      setError(failure.issues?.[0]?.message || failure.message);
    }
  }
  function discard() {
    if (!window.confirm(t('Discard this unsynced record?'))) return;
    try {
      removeOfflineEntry(record);
    } catch (failure) {
      setError(failure.message);
    }
  }
  const detail =
    kind === 'entries'
      ? `${t(value.type === 'income' ? 'Income' : 'Expense')} · ${value.amount} ${value.currency} · ${friendlyDate(value.date, undefined, language)}`
      : kind === 'tasks'
        ? t('Task · due {date}', { date: friendlyDate(value.due, undefined, language) })
        : t('Inbox note');
  return (
    <div className="recovery-row">
      <div>
        <strong>{offlineTitle(record)}</strong>
        <p>
          {detail} · {t(record.error ? 'Needs review' : 'Pending sync')}
        </p>
        {record.error && (
          <p role="status">
            {record.needsPro ? companionStatusMessage('plan_required', language) : record.error}
          </p>
        )}
      </div>
      {record.error && !editing && (
        <div className="button-row">
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={() => {
              if (!record.needsPro || guardAI()) setEditing(true);
            }}
          >
            {t('Edit')}
          </button>
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={() => {
              if (record.needsPro && !guardAI()) return;
              try {
                storeOfflineEntry({ ...record, error: undefined, needsPro: undefined });
                onRetry();
              } catch (failure) {
                setError(failure.message);
              }
            }}
          >
            {t('Retry sync')}
          </button>
          <button type="button" className="secondary" disabled={busy} onClick={discard}>
            {t('Discard')}
          </button>
        </div>
      )}
      {record.error && editing && (
        <form onSubmit={save} aria-label={t('Edit pending record')}>
          {kind === 'inbox' ? (
            <label className="field">
              <span>{t('Note')}</span>
              <textarea name="text" defaultValue={value.text} required maxLength={1000} />
            </label>
          ) : (
            <Field
              label={t('Description')}
              name="title"
              defaultValue={value.title}
              required
              maxLength={160}
            />
          )}
          {kind === 'entries' && (
            <>
              <Field
                label={t('Amount ({currency})', { currency: value.currency })}
                name="amount"
                type="number"
                min="0.01"
                max="999999999"
                step="0.01"
                defaultValue={value.amount}
                required
              />
              <Field
                language={language}
                label={t('Date')}
                name="date"
                type="date"
                min="1000-01-01"
                max={today()}
                defaultValue={value.date}
                required
              />
              {value.type === 'income' && (
                <Field
                  label={t('Savings allocation')}
                  name="saved"
                  type="number"
                  min="0"
                  max="999999999"
                  step="0.01"
                  defaultValue={value.saved}
                  required
                />
              )}
            </>
          )}
          {kind === 'tasks' && (
            <Field
              language={language}
              label={t('Due date')}
              name="due"
              type="date"
              min="1000-01-01"
              defaultValue={value.due}
              required
            />
          )}
          <div className="button-row">
            <button className="primary" disabled={busy}>
              {t('Save correction')}
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setEditing(false);
                setError('');
              }}
            >
              {t('Cancel')}
            </button>
          </div>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
