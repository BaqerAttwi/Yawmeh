import { FriendlyDateInput } from '../../components/FriendlyDateInput.jsx';
import { friendlyDate } from '../../lib/friendly-date.js';
import { workspaceText } from '../../lib/workspace-text.js';
import { entryCents, formatMoney, savedRates, currencyOf } from '../../../../shared/currency.js';
import React, { useState, useMemo } from 'react';
import { balances, cents, daysUntil } from '../../../../shared/domain.js';
import { hasAccess } from '../../../../shared/access.js';
import { overdueTasks } from '../../../../shared/today.js';
const money = (n) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n / 100);
export function Everyday({
  language,
  data,
  user,
  current,
  mode,
  open,
  busy,
  moveTask,
  cancelTask,
}) {
  const t = workspaceText(language);
  const translateDue = (date) => t('Due {date}', { date: friendlyDate(date, current, language) });
  const key = `yawmeh-welcome:${mode}:${user.id}`;
  const [hidden, setHidden] = useState(() => {
      try {
        return localStorage.getItem(key) === 'done';
      } catch {
        return false;
      }
    }),
    [dismissed, setDismissed] = useState('');
  const canMoney = hasAccess(user, 'money'),
    canTasks = hasAccess(user, 'tasks');
  const info = useMemo(() => {
    const expenses = data.entries
      .filter((e) => e.type === 'expense' && !e.voided_on && e.date <= current)
      .sort((a, b) => b.date.localeCompare(a.date) || Number(b.id) - Number(a.id));
    const seen = new Set(),
      recent = expenses.filter((e) => {
        const purchaseKey = e.title + '|' + e.category;
        if (seen.has(purchaseKey)) return false;
        seen.add(purchaseKey);
        return true;
      });
    const items = [
      ...recent,
      ...data.items.filter((i) => !recent.some((e) => e.title === i.title)),
    ].slice(0, 6);
    const budget = data.budgets.find((b) => b.start <= current && b.end >= current),
      spent = budget
        ? expenses.filter((e) => e.date >= budget.start).reduce((s, e) => s + entryCents(e), 0)
        : 0;
    const remaining = budget ? cents(budget.amount) - spent : null;
    const overdue = overdueTasks(data.tasks, current);
    return {
      items,
      budget,
      spent,
      remaining,
      overdue,
      next: data.tasks
        .filter((task) => !task.completed && task.due <= current)
        .sort(
          (a, b) =>
            a.due.localeCompare(b.due) ||
            (a.scheduled_time || '99').localeCompare(b.scheduled_time || '99')
        )[0],
      renewal: data.subscriptions
        .filter((s) => s.active)
        .sort((a, b) => a.renewal.localeCompare(b.renewal))[0],
    };
  }, [data.entries, data.items, data.budgets, data.tasks, data.subscriptions, current]);
  const steps = [
    ...(canMoney
      ? [
          {
            label: t('Add starting savings'),
            done: data.entries.some((e) => ['opening', 'income'].includes(e.type) && !e.voided_on),
            type: 'opening',
          },
          { label: t('Set a spending budget'), done: data.budgets.length > 0, type: 'budget' },
        ]
      : []),
    ...(canTasks
      ? [{ label: t('Plan your first task'), done: data.tasks.length > 0, type: 'task' }]
      : []),
  ];
  const suggestion =
    info.budget && info.spent >= cents(info.budget.amount) * 0.8
      ? t('You’ve used {percent}% of {budget}. Review optional purchases before adding more.', {
          percent: Math.round((info.spent / cents(info.budget.amount)) * 100),
          budget: info.budget.title,
        })
      : info.overdue.length
        ? t(
            '{count} tasks are overdue. Pick one to do today and reschedule the rest when you’re ready.',
            { count: info.overdue.length }
          )
        : t('Choose one small priority today. Leave room for a break, too.');
  return (
    <>
      {!hidden && steps.some((s) => !s.done) && (
        <section className="card everyday-card">
          <h3>{t('Make this space yours')}</h3>
          <p>{t('Three small steps. You can skip anything and come back later.')}</p>
          <div className="button-row">
            {steps.map((s) => (
              <button
                key={s.type}
                className="secondary"
                disabled={s.done || busy}
                onClick={() => open(s.type)}
              >
                {s.done ? '✓ ' : ''}
                {s.label}
              </button>
            ))}
            <button
              className="text-button"
              onClick={() => {
                setHidden(true);
                try {
                  localStorage.setItem(key, 'done');
                } catch {}
              }}
            >
              {t('Skip setup')}
            </button>
          </div>
        </section>
      )}
      <section className="card everyday-card">
        <h3>{t('Your next steps')}</h3>
        <div className="everyday-grid">
          {canTasks && (
            <div>
              <small>{t('NEXT TASK DUE')}</small>
              <strong>{info.next?.title || t('Nothing due today')}</strong>
              <span>{info.next?.scheduled_time || t('Choose a time that works for you')}</span>
            </div>
          )}
          {canMoney && (
            <>
              <div>
                <small>{t('APPROX. USD ALLOWANCE')}</small>
                <strong>
                  {info.remaining === null
                    ? t('Set a budget')
                    : t('{amount}/day', {
                        amount: money(
                          Math.max(
                            0,
                            Math.floor(info.remaining / (daysUntil(info.budget.end, current) + 1))
                          )
                        ),
                      })}
                </strong>
                <span>
                  {info.remaining === null
                    ? t('Create a limit to plan your spending')
                    : t('{amount} remaining in {budget}', {
                        amount: money(info.remaining),
                        budget: info.budget.title,
                      })}{' '}
                  ·{' '}
                  {t('Approx. combined balance: {amount}', {
                    amount: money(
                      balances(data.entries.filter((e) => e.date <= current)).available
                    ),
                  })}
                </span>
              </div>
              <div>
                <small>{t('NEXT RECORDED PAYMENT')}</small>
                <strong>{info.renewal?.title || t('No active subscriptions')}</strong>
                <span>
                  {info.renewal
                    ? friendlyDate(info.renewal.renewal, current, language) +
                      ' · ' +
                      money(cents(info.renewal.amount))
                    : ''}
                </span>
              </div>
            </>
          )}
        </div>
      </section>
      {dismissed !== suggestion && (
        <section className="info-note">
          <span>
            <strong>{t('Your companion suggests:')} </strong>
            {suggestion}
          </span>
          <button className="text-button" onClick={() => setDismissed(suggestion)}>
            {t('Dismiss suggestion')}
          </button>
        </section>
      )}
      {canMoney && info.items.length > 0 && (
        <section className="card everyday-card">
          <h3>{t('Buy it again')}</h3>
          <p>{t('Recent purchases first. Tap one, adjust the amount, then save.')}</p>
          <div className="button-row">
            {info.items.map((item, i) => (
              <button
                className="secondary"
                key={i}
                disabled={busy}
                onClick={() =>
                  open('expense', {
                    title: item.title,
                    amount: item.amount,
                    category: item.category,
                    date: current,
                    currency: currencyOf(item),
                  })
                }
              >
                {item.title} · {formatMoney(cents(item.amount), currencyOf(item), savedRates(item))}
              </button>
            ))}
          </div>
        </section>
      )}
      {canTasks && (info.overdue.length > 0 || (data.cancelled_tasks || []).length > 0) && (
        <details className="card everyday-card">
          <summary>
            {t('Review unfinished plans · {count} overdue', { count: info.overdue.length })}
          </summary>
          {info.overdue.slice(0, 20).map((task) => (
            <div className="recovery-row" key={task.id}>
              <strong>{task.title}</strong>
              <small>{translateDue(task.due)}</small>
              <button className="secondary" disabled={busy} onClick={() => moveTask(task, current)}>
                {t('Do today')}
              </button>
              <FriendlyDateInput
                language={language}
                aria-label={'Reschedule ' + task.title}
                min={current}
                disabled={busy}
                onChange={(e) => {
                  if (e.target.value) moveTask(task, e.target.value);
                }}
              />
              <button
                className="text-button"
                disabled={busy}
                onClick={() => cancelTask(task, true)}
              >
                {t('Cancel task')}
              </button>
            </div>
          ))}
          {info.overdue.length > 20 && (
            <p>{t('Showing the oldest 20. More tasks remain available in Tasks.')}</p>
          )}
          {(data.cancelled_tasks || []).map((task) => (
            <div className="recovery-row" key={task.id}>
              <span>{task.title} · cancelled</span>
              <button className="secondary" disabled={busy} onClick={() => cancelTask(task, false)}>
                {t('Restore task')}
              </button>
            </div>
          ))}
        </details>
      )}
    </>
  );
}
