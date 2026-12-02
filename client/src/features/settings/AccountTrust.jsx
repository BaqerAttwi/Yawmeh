import React, { useState } from 'react';
import { LegalLinks } from '../auth/PublicLaunch.jsx';
import { PasswordInput } from '../auth/PasswordInput.jsx';
import { clearAccountDevice } from '../../lib/account-device.js';

function download(body, type, name) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function csvValue(value) {
  const text =
    value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
  const safe =
    typeof value === 'string' && /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}
function csv(rows, fields) {
  return [
    fields.join(','),
    ...rows.map((row) => fields.map((field) => csvValue(row[field])).join(',')),
  ].join('\r\n');
}
export function AccountTrust({ api, user, data, current, mode, language }) {
  const t = (en, ar) => (language === 'ar' ? ar : en);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const transactions = data.entries || [],
    tasks = data.tasks || [];
  async function deleteAccount(event) {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get('password');
    setBusy(true);
    setError('');
    try {
      await api('/auth/account', 'DELETE', { password });
      clearAccountDevice(user.id);
      location.assign('/sign-in?lang=' + language + '#auth=deleted');
    } catch (failure) {
      setError(
        language === 'ar'
          ? t('', 'ما قدرنا نأكّد الحذف. تأكّد من كلمة السرّ وجرّب من جديد.')
          : failure.message
      );
      setBusy(false);
    }
  }
  async function googleDelete() {
    setBusy(true);
    setError('');
    try {
      const result = await api('/auth/google/delete', 'POST', {});
      try {
        sessionStorage.setItem('yawmeh:delete-confirm-user', String(user.id));
      } catch {}
      try {
        localStorage.setItem('yawmeh:public-language', language);
      } catch {}
      location.assign(result.url);
    } catch {
      setError(t('Google confirmation could not start.', 'ما قدرنا نبلّش التأكيد مع Google.'));
      setBusy(false);
    }
  }
  return (
    <>
      <h3>{t('Export my data', 'صدّر بياناتي')}</h3>
      <div className="launch-links">
        <button
          className="secondary"
          onClick={() => {
            const { user: identity, connections, ...records } = data;
            download(
              JSON.stringify(records, null, 2),
              'application/json',
              `yawmeh-${current}.json`
            );
          }}
        >
          {t('Export JSON', 'صدّر JSON')}
        </button>
        <button
          className="secondary"
          onClick={() =>
            download(
              '\uFEFF' +
                csv(transactions, [
                  'id',
                  'date',
                  'type',
                  'title',
                  'amount',
                  'currency',
                  'original_amount',
                  'original_currency',
                  'category',
                  'note',
                  'splits',
                  'voided_on',
                ]),
              'text/csv;charset=utf-8',
              `yawmeh-transactions-${current}.csv`
            )
          }
        >
          {t('Transactions CSV', 'حركات المصاري CSV')}
        </button>
        <button
          className="secondary"
          onClick={() =>
            download(
              '\uFEFF' +
                csv(tasks, [
                  'id',
                  'title',
                  'category',
                  'due',
                  'scheduled_time',
                  'completed',
                  'completed_on',
                  'cancelled',
                  'priority',
                  'estimate_minutes',
                  'note',
                  'recurrence',
                  'subtasks',
                ]),
              'text/csv;charset=utf-8',
              `yawmeh-tasks-${current}.csv`
            )
          }
        >
          {t('Tasks CSV', 'المهمّات CSV')}
        </button>
      </div>
      {mode === 'live' && user.role !== 'admin' && (
        <details>
          <summary>{t('Delete my account', 'احذف حسابي')}</summary>
          <p>
            {t(
              'This permanently deletes your workspace and signs you out on every device. Export anything you want to keep first.',
              'هالخطوة بتحذف مساحتك نهائيّاً وبتطلّعك من كلّ الأجهزة. صدّر اللي بدّك تحتفظ فيه بالأوّل.'
            )}
          </p>
          <form onSubmit={deleteAccount} className="settings-form">
            <label className="field">
              <span>{t('Current password', 'كلمة السرّ الحاليّة')}</span>
              <PasswordInput
                name="password"
                autoComplete="current-password"
                required
                maxLength={128}
              />
            </label>
            <button className="secondary" disabled={busy}>
              {t('Confirm permanent deletion', 'أكّد الحذف النهائي')}
            </button>
          </form>
          {user.has_google && (
            <button className="secondary" disabled={busy} onClick={googleDelete}>
              {t('Confirm deletion with Google', 'أكّد الحذف مع Google')}
            </button>
          )}
          {error && <p role="alert">{error}</p>}
        </details>
      )}
      <LegalLinks language={language} />
    </>
  );
}
