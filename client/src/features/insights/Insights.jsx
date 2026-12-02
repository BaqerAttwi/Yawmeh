import { FriendlyDateInput } from '../../components/FriendlyDateInput.jsx';
import { friendlyDate } from '../../lib/friendly-date.js';
import { workspaceText } from '../../lib/workspace-text.js';
import { Donut } from '../../components/ui.jsx';
import { CurrencyReport } from '../../components/CurrencyReport.jsx';
import { MoneyPeriodSummary, moneyPeriodHeading } from '../../components/MoneyPeriodSummary.jsx';
import { CircleAlert } from 'lucide-react';
import {
  entryCents,
  formatMoney,
  savedRates,
  originalCurrency,
  originalAmount,
  rateLabel,
} from '../../../../shared/currency.js';
import React, { useState } from 'react';
import { today, cents } from '../../../../shared/domain.js';
import { addDays } from '../../../../shared/planner.js';
import { budgetAlerts, savingsForecast, annualCost } from '../../../../shared/insights.js';
import { hasAccess } from '../../../../shared/access.js';
import { entryCategories } from '../../../../shared/expense-splits.js';
import { ReceiptBreakdown } from '../money/ReceiptSplits.jsx';
const usdMoney = (language) => {
  const format = new Intl.NumberFormat(language === 'ar' ? 'ar' : 'en-US', {
    style: 'currency',
    currency: 'USD',
  });
  return (value) => format.format(value / 100);
};
export function Ring({ value, total, label, format, tone }) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  return (
    <Donut
      percent={pct}
      center={pct + '%'}
      label={label}
      tone={tone}
      value={value}
      total={total}
      format={format}
      accessibleLabel={label + ': ' + value + ' of ' + total + ', ' + pct + '%'}
    />
  );
}
export function BudgetAlerts({ language, data, isPhone }) {
  const t = workspaceText(language),
    money = usdMoney(language);
  const alerts = budgetAlerts(data).filter((b) => b.level !== 'normal');
  if (!alerts.length) return null;
  const urgent = alerts.filter((b) => b.level === 'urgent').length;
  const warning = alerts.length - urgent;
  const notices = alerts.map((b) => (
    <div key={b.id} className={'budget-notice ' + b.level}>
      <strong className="budget-notice-status">
        <CircleAlert size={17} aria-hidden="true" />
        {b.spent > b.limit
          ? t('{amount} over budget', { amount: money(b.spent - b.limit) })
          : t(b.level === 'urgent' ? 'Limit reached' : 'Approaching your limit')}{' '}
        · {b.title}
        {b.category && ' · ' + t(b.category)}
      </strong>
      <MoneyPeriodSummary
        heading={moneyPeriodHeading(t, language, b.start, b.end, 'USD')}
        rows={[
          {
            key: 'spent',
            label: t('Spent'),
            value: money(b.spent),
            color: b.level === 'urgent' ? 'var(--danger)' : 'var(--warning)',
          },
          { key: 'limit', label: t('Limit'), value: money(b.limit) },
        ]}
      >
        <span>
          {t('{percent}% spent · approximate USD at saved rates', { percent: b.percent })}
        </span>
      </MoneyPeriodSummary>
      <progress
        aria-label={b.title + ' budget used'}
        value={Math.min(b.spent, b.limit)}
        max={b.limit}
      />
    </div>
  ));
  return isPhone ? (
    <details className="budget-notices budget-notices-compact">
      <summary>
        <CircleAlert size={17} aria-hidden="true" />
        <span>
          {[
            urgent &&
              t(urgent === 1 ? '1 budget at or over limit' : '{count} budgets at or over limit', {
                count: urgent,
              }),
            warning &&
              t(warning === 1 ? '1 budget near limit' : '{count} budgets near limit', {
                count: warning,
              }),
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
        <span>{t('View')}</span>
      </summary>
      <div className="budget-notice-details">{notices}</div>
    </details>
  ) : (
    <section className="budget-notices" aria-label={t('Budget alerts')} aria-live="polite">
      {notices}
    </section>
  );
}
export function EstimateEditor({ language, task, busy, onSave }) {
  const t = workspaceText(language);
  return (
    <form
      className="estimate-editor"
      onSubmit={(e) => {
        e.preventDefault();
        onSave('tasks', task, 'estimate_minutes', Number(new FormData(e.target).get('minutes')));
      }}
    >
      <label>
        Time estimate (minutes)
        <input
          key={task.estimate_minutes}
          name="minutes"
          type="number"
          min="0"
          max="1440"
          step="1"
          defaultValue={task.estimate_minutes || 0}
          required
        />
      </label>
      <button className="secondary" disabled={busy}>
        Save estimate
      </button>
      <small>0 means no estimate. Up to 24 hours.</small>
    </form>
  );
}
export function DayCheckIn({ language, data, user, renderTask, onExpense, onTomorrow, life }) {
  const money = usdMoney(language),
    date = today(),
    tomorrow = addDays(date, 1),
    tasks = data.tasks.filter((t) => t.due === date),
    done = tasks.filter((t) => t.completed).length,
    pending = tasks.filter((t) => !t.completed),
    minutes = pending.reduce((a, t) => a + Number(t.estimate_minutes || 0), 0),
    expenses = data.entries.filter((e) => !e.voided_on && e.type === 'expense' && e.date === date);
  return (
    <div className="insight-stack">
      <section className="card checkin-hero">
        <div>
          <span className="eyebrow">YOUR DAILY CHECK-IN</span>
          <h2>A few minutes for a clearer day.</h2>
          <p>Record a purchase, close a small task, then make room for tomorrow.</p>
          <div className="button-row">
            {hasAccess(user, 'money') && (
              <button className="primary" onClick={onExpense}>
                Log today’s spending
              </button>
            )}
            {hasAccess(user, 'tasks') && (
              <button className="secondary" onClick={() => onTomorrow(tomorrow)}>
                Plan tomorrow
              </button>
            )}
          </div>
        </div>
        {hasAccess(user, 'tasks') && (
          <Ring value={done} total={tasks.length} label="today complete" />
        )}
      </section>
      {life}
      <div className="review-grid">
        {hasAccess(user, 'money') && (
          <section className="card insight-pad">
            <h3>Today’s spending</h3>
            <h2>{money(expenses.reduce((a, e) => a + entryCents(e), 0))}</h2>
            <p>{expenses.length} purchases recorded</p>
            {expenses.map((e) => (
              <div className="insight-line" key={e.id}>
                <span>{e.title}</span>
                <strong>
                  {formatMoney(cents(originalAmount(e)), originalCurrency(e), savedRates(e))}
                </strong>
              </div>
            ))}
            {!expenses.length && <p>No purchases recorded today.</p>}
          </section>
        )}
        {hasAccess(user, 'tasks') && (
          <section className="card">
            <div className="card-heading">
              <div>
                <h3>Finish today</h3>
                <p>
                  {minutes} minutes estimated remaining ·{' '}
                  {pending.filter((t) => !t.estimate_minutes).length} tasks without estimates
                </p>
              </div>
            </div>
            {tasks.map(renderTask)}
            {!tasks.length && <p className="insight-pad">Nothing due today.</p>}
          </section>
        )}
      </div>
      {hasAccess(user, 'tasks') && (
        <section className="card">
          <div className="card-heading">
            <div>
              <h3>Tomorrow, at a glance</h3>
              <p>
                {data.tasks
                  .filter((t) => t.due === tomorrow && !t.completed)
                  .reduce((a, t) => a + Number(t.estimate_minutes || 0), 0)}{' '}
                minutes planned. Recurring forecasts appear in Calendar.
              </p>
            </div>
          </div>
          {data.tasks.filter((t) => t.due === tomorrow).map(renderTask)}
          {!data.tasks.some((t) => t.due === tomorrow) && (
            <p className="insight-pad">Use Plan tomorrow to add your first task.</p>
          )}
        </section>
      )}
    </div>
  );
}
export function Forecasts({ language, data, busy, onSave }) {
  const t = workspaceText(language),
    money = usdMoney(language);
  return (
    <section className="card savings-forecast">
      <div className="card-heading">
        <div>
          <h3>{t('When could you reach your goals?')}</h3>
          <p>{t('Choose a monthly contribution. This plan does not move money.')}</p>
        </div>
      </div>
      <div className="tile-grid">
        {data.goals.map((goal) => {
          const f = savingsForecast(goal, data.goal_moves);
          return (
            <article className="item-tile" key={goal.id}>
              <h3>{goal.title}</h3>
              <Ring
                value={f.saved}
                total={cents(goal.target_amount)}
                label="saved"
                format={money}
                tone="savings"
              />
              <p>{t('{amount} still to save', { amount: money(f.remaining) })}</p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onSave(
                    'goals',
                    goal,
                    'monthly_amount',
                    Number(new FormData(e.target).get('amount'))
                  );
                }}
              >
                <label className="field">
                  <span>{t('Monthly savings plan (USD)')}</span>
                  <input
                    key={goal.monthly_amount}
                    name="amount"
                    type="number"
                    min="0"
                    max="999999999"
                    step="0.01"
                    defaultValue={goal.monthly_amount || 0}
                    required
                  />
                </label>
                <button className="secondary" disabled={busy}>
                  {t('Update forecast')}
                </button>
              </form>
              <p className="forecast-result">
                {f.months === 0
                  ? t('Goal reached!')
                  : f.months === null
                    ? t('Set a monthly amount to see your forecast.')
                    : f.finish
                      ? t('{count} monthly contributions · around {date}', {
                          count: f.months,
                          date: f.finish,
                        })
                      : t('More than 100 years at this rate.')}
              </p>
              {f.finish && goal.target_date && f.finish > goal.target_date && (
                <p className="urgent-text">
                  {t('This pace is after your target date of {date}.', { date: goal.target_date })}
                </p>
              )}
            </article>
          );
        })}
      </div>
      <div className="card-footer">
        {t(
          'Assumes your first contribution in one month, regular contributions, no withdrawals, and no interest or investment returns.'
        )}
      </div>
    </section>
  );
}
export function SubscriptionReview({ language, data, busy, onSave }) {
  const money = usdMoney(language),
    active = data.subscriptions.filter((s) => s.active),
    total = active.reduce((a, s) => a + annualCost(s), 0),
    rare = active.filter((s) => s.rarely_used).reduce((a, s) => a + annualCost(s), 0);
  return (
    <section className="card">
      <div className="card-heading">
        <div>
          <h3>Is every subscription earning its place?</h3>
          <p>Annualized estimates · weekly × 52, monthly × 12. Paused plans excluded.</p>
        </div>
      </div>
      <div className="review-metrics">
        <div className="stat-card">
          <span>Active plans / year</span>
          <h2>{money(total)}</h2>
        </div>
        <div className="stat-card">
          <span>Rarely used / year</span>
          <h2>{money(rare)}</h2>
        </div>
      </div>
      <div className="insight-pad">
        {data.subscriptions.map((s) => (
          <div className="subscription-review-row" key={s.id}>
            <div className="insight-line">
              <strong>
                {s.title}
                {!s.active ? ' · Paused' : ''}
              </strong>
              <span>{money(annualCost(s))}/year</span>
            </div>
            <progress
              aria-label={s.title + ' share of yearly subscription cost'}
              value={s.active ? annualCost(s) : 0}
              max={total || 1}
            />
            <label>
              <input
                type="checkbox"
                checked={!!s.rarely_used}
                disabled={busy}
                onChange={() => onSave('subscriptions', s, 'rarely_used', !s.rarely_used)}
              />{' '}
              I rarely use this
            </label>
            {!!s.rarely_used && (
              <p className="urgent-text">
                Worth reviewing before your next renewal. Pausing here does not cancel with the
                provider.
              </p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
export function History({ language, isPhone, data, user, busy, onEdit, onVoid, renderTask }) {
  const t = workspaceText(language);
  const [query, setQuery] = useState(''),
    [kind, setKind] = useState('all'),
    [category, setCategory] = useState(''),
    [start, setStart] = useState(''),
    [end, setEnd] = useState(''),
    [selected, setSelected] = useState(null),
    [reason, setReason] = useState('');
  const rows = [
    ...(hasAccess(user, 'money')
      ? data.entries.map((e) => ({ ...e, kind: e.type, key: 'e' + e.id }))
      : []),
    ...(hasAccess(user, 'tasks')
      ? data.tasks
          .filter((task) => task.completed)
          .map((task) => ({
            ...task,
            date: task.completed_on || task.due,
            kind: 'task',
            key: 't' + task.id,
          }))
      : []),
  ];
  const filtered = rows
    .filter(
      (r) =>
        (kind === 'all' || r.kind === kind) &&
        (!category ||
          (r.kind === 'task' ? [r.category || 'Personal'] : entryCategories(r)).includes(
            category
          )) &&
        (!start || r.date >= start) &&
        (!end || r.date <= end) &&
        [
          r.title,
          ...entryCategories(r),
          ...(r.splits || []).map((line) => line.title),
          r.note,
          r.void_reason,
        ]
          .join(' ')
          .toLowerCase()
          .includes(query.toLowerCase())
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    <section className="card">
      <div className="card-heading">
        <div>
          <h3>{t('Your searchable history')}</h3>
          <p>
            {t(
              'Transactions and completed tasks. Corrections keep the original amount and reason visible.'
            )}
          </p>
        </div>
      </div>
      <div className="history-controls">
        <label>
          {t('Search')}
          <input
            placeholder={t(isPhone ? 'Search…' : 'Name, note or correction reason')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <label>
          {t('Record type')}
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            {[
              'all',
              ...(hasAccess(user, 'money') ? ['income', 'expense', 'withdrawal', 'opening'] : []),
              ...(hasAccess(user, 'tasks') ? ['task'] : []),
            ].map((k) => (
              <option key={k} value={k}>
                {t(
                  k === 'task'
                    ? 'Completed tasks'
                    : {
                        all: 'All',
                        income: 'Income',
                        expense: 'Expense',
                        withdrawal: 'Withdrawal',
                        opening: 'Added to savings',
                      }[k] || k
                )}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('Category')}
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">{t('All categories')}</option>
            {[
              ...new Set(
                rows.flatMap((r) =>
                  r.kind === 'task' ? [r.category || 'Personal'] : entryCategories(r)
                )
              ),
            ]
              .sort()
              .map((c) => (
                <option key={c} value={c}>
                  {t(c)}
                </option>
              ))}
          </select>
        </label>
        <label>
          {t('From')}
          <FriendlyDateInput
            language={language}
            value={start}
            max={end || undefined}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label>
          {t('To')}
          <FriendlyDateInput
            language={language}
            value={end}
            min={start || undefined}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
      </div>
      <div className="insight-pad">
        {hasAccess(user, 'money') && (
          <CurrencyReport
            language={language}
            filtered
            data={{
              settings: data.settings,
              entries: filtered.filter((r) => r.kind !== 'task'),
              tasks: [],
            }}
            start={start || '1000-01-01'}
            end={end || today()}
          />
        )}
        <p>{t('{count} matching records', { count: filtered.length })}</p>
        {filtered.map((r) =>
          r.kind === 'task' ? (
            <article className="history-record" key={r.key}>
              {renderTask(r, {
                context: t('Completed on {date}', {
                  date: friendlyDate(r.date, undefined, language),
                }),
              })}
            </article>
          ) : (
            <article className={'history-record ' + (r.voided_on ? 'reversed' : '')} key={r.key}>
              <div className="insight-line">
                <strong>{r.title}</strong>
                <strong>
                  {formatMoney(cents(originalAmount(r)), originalCurrency(r), savedRates(r))}
                </strong>
              </div>
              <p>
                {friendlyDate(r.date, undefined, language)} · {t(r.kind)} ·{' '}
                {entryCategories(r)
                  .map((entryCategory) => t(entryCategory))
                  .join(' · ')}
              </p>
              <p>
                {rateLabel(r)}
                {r.original_currency && (
                  <>
                    {' '}
                    · {t('Paid from USD')} <bdi>{formatMoney(cents(r.amount))}</bdi>
                  </>
                )}
              </p>
              <ReceiptBreakdown entry={r} language={language} />
              {r.note && <p>{r.note}</p>}
              {!r.voided_on && (
                <button
                  type="button"
                  data-tour={r.splits?.length ? 'edit-split' : undefined}
                  className="text-button"
                  disabled={busy}
                  aria-label={t('Edit {name}', { name: r.title })}
                  onClick={() => onEdit(r)}
                >
                  {t('Edit transaction')}
                </button>
              )}
              {r.voided_on ? (
                <p className="correction-note">
                  {t('Reversed')} {friendlyDate(r.voided_on, undefined, language)} · {r.void_reason}{' '}
                  · excluded from balances and spending charts
                </p>
              ) : (
                <button
                  className="text-button"
                  disabled={busy}
                  onClick={() => {
                    setSelected(r);
                    setReason('');
                  }}
                >
                  {t('Cancel and re-enter')}
                </button>
              )}
              {selected?.key === r.key && (
                <form
                  className="correction-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (await onVoid(r, reason)) setSelected(null);
                  }}
                >
                  <p>
                    This reverses the balance effect of this record. For a wrong amount, reverse it,
                    then add the correct transaction. Subscription renewal dates stay unchanged.
                  </p>
                  <label>
                    Correction reason
                    <textarea
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      maxLength={500}
                      required
                    />
                  </label>
                  <div className="button-row">
                    <button className="primary" disabled={busy}>
                      Reverse transaction
                    </button>
                    <button type="button" className="secondary" onClick={() => setSelected(null)}>
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </article>
          )
        )}
        {!filtered.length && <p>No matching records. Try a wider date range.</p>}
      </div>
    </section>
  );
}
