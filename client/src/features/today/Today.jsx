import { FriendlyDateInput } from '../../components/FriendlyDateInput.jsx';
import { workspaceText } from '../../lib/workspace-text.js';
import { friendlyDate } from '../../lib/friendly-date.js';
import { CurrencyReport } from '../../components/CurrencyReport.jsx';
import {
  formatMoney,
  savedRates,
  currencyOf,
  originalAmount,
  originalCurrency,
} from '../../../../shared/currency.js';
import React, { useState, useRef, useEffect } from 'react';
import { today, cents } from '../../../../shared/domain.js';
import { addDays } from '../../../../shared/planner.js';
import { topIds } from '../../../../shared/daily.js';
import { overdueTasks, rangeFor, todayView, viewRangeSchema } from '../../../../shared/today.js';
import { hasAccess } from '../../../../shared/access.js';
import { Ring } from '../insights/Insights.jsx';
import { FocusDialog } from '../daily/DailyLife.jsx';
import { Moon, Plus, Play, X, Check } from 'lucide-react';
const money = (n) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n / 100);
export function TodayScreen({
  language,
  data,
  user,
  current = today(data.settings?.timezone),
  busy,
  error,
  spending,
  actions,
  renderTask,
  onReviewPayment,
  onPlan,
  onToggle,
  onSubtask,
  onCloseDay,
  onReopen,
  tools,
  showNextTask = true,
}) {
  const t = workspaceText(language);
  const [preset, setPreset] = useState('today'),
    [range, setRange] = useState(() => rangeFor('today', current)),
    [rangeError, setRangeError] = useState(''),
    [closing, setClosing] = useState(false),
    [focus, setFocus] = useState(null);
  const tasksAccess = hasAccess(user, 'tasks'),
    moneyAccess = hasAccess(user, 'money'),
    plan = data.day_plans.find((p) => p.date === current),
    ids = topIds(plan).filter((id) => data.tasks.some((task) => String(task.id) === String(id))),
    priorities = ids
      .map((id) => data.tasks.find((task) => String(task.id) === String(id)))
      .filter(Boolean),
    view = todayView(data, range),
    overdue = overdueTasks(data.tasks, current),
    focusTask = data.tasks.find((task) => task.id === focus);
  useEffect(() => {
    if (preset !== 'custom') setRange(rangeFor(preset, current));
  }, [current, preset]);
  const next = view.tasks
    .filter((task) => !task.completed && task.scheduled_time)
    .sort((a, b) => (a.due + a.scheduled_time).localeCompare(b.due + b.scheduled_time))[0];
  const timeNow = new Intl.DateTimeFormat('en-GB', {
    timeZone: data.settings?.timezone || 'Asia/Beirut',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date());
  const nextScheduled = tasksAccess
    ? data.tasks
        .filter(
          (task) =>
            !task.completed &&
            task.scheduled_time &&
            (task.due > current ||
              (task.due === current && task.scheduled_time.slice(0, 5) >= timeNow))
        )
        .sort((a, b) => (a.due + a.scheduled_time).localeCompare(b.due + b.scheduled_time))[0]
    : null;
  const nextTask = tasksAccess
    ? nextScheduled ||
      priorities.find((task) => !task.completed) ||
      data.tasks.filter((task) => !task.completed).sort((a, b) => a.due.localeCompare(b.due))[0]
    : null;
  const labelDate = (date) => friendlyDate(date, current, language);
  const nextDate = nextTask && labelDate(nextTask.due);
  const soon = addDays(current, 7);
  const bills = moneyAccess
    ? data.subscriptions
        .filter((subscription) => subscription.active)
        .sort((a, b) => a.renewal.localeCompare(b.renewal))
    : [];
  const overdueRows = tasksAccess
    ? overdue.map((task) => ({
        kind: 'overdue',
        record: task,
      }))
    : [];
  const nextBill = bills[0];
  const otherBills = bills
    .slice(1)
    .filter((record) => record.renewal <= soon)
    .map((record) => ({ kind: 'bill', record }));
  const attention = [
    ...(nextBill ? [{ kind: 'bill', record: nextBill }] : []),
    ...overdueRows.slice(0, 1),
    ...otherBills.slice(0, 1),
    ...overdueRows.slice(1),
    ...otherBills.slice(1),
  ];
  function attentionRow({ kind, record }) {
    const bill = kind === 'bill';
    const featured = bill && record === nextBill;
    const status = bill
      ? record.renewal < current
        ? t('Past due')
        : record.renewal === current
          ? t('Due today')
          : record.renewal <= soon
            ? t('Due soon')
            : t('Upcoming')
      : null;
    const description = bill
      ? `${status} · ${labelDate(record.renewal)} · ${money(cents(record.amount))} USD`
      : t('Overdue task · {date}', { date: labelDate(record.due) });
    return (
      <div
        className={featured ? 'attention-row next-bill' : 'attention-row'}
        key={kind + ':' + record.id}
      >
        <div>
          {featured && <small className="next-bill-label">{t('Next bill')}</small>}
          <strong>{record.title}</strong>
          <small>{description}</small>
        </div>
        <button
          type="button"
          className="secondary"
          disabled={bill && busy}
          onClick={() => (bill ? onReviewPayment(record) : setFocus(record.id))}
        >
          {bill ? t('Review payment') : t('Open focus')}
        </button>
      </div>
    );
  }
  function choose(key) {
    setPreset(key);
    setRangeError('');
    if (key !== 'custom') {
      const r = rangeFor(key, current);
      setRange(r);
    }
  }
  return (
    <div className="today-screen">
      {(spending || (tasksAccess && showNextTask)) && (
        <div className="today-lead">
          {spending}
          {tasksAccess && showNextTask && (
            <section
              className={'card today-panel today-next' + (!nextTask ? ' today-next-empty' : '')}
            >
              <h3>{t('Next task')}</h3>
              {nextTask ? (
                <>
                  <strong>{nextTask.title}</strong>
                  <p>
                    {nextTask.due < current
                      ? t('Overdue task · {date}', { date: nextDate })
                      : nextTask.scheduled_time
                        ? t('{date} at {time}', {
                            date: nextDate,
                            time: nextTask.scheduled_time.slice(0, 5),
                          })
                        : t('Due {date}', { date: nextDate })}
                  </p>
                  <button type="button" className="secondary" onClick={() => setFocus(nextTask.id)}>
                    {t('Open focus')}
                  </button>
                </>
              ) : (
                <p>{t('No upcoming tasks')}</p>
              )}
            </section>
          )}
        </div>
      )}
      {actions}
      {(tasksAccess || moneyAccess) && (
        <section className="card today-panel today-attention" aria-label={t('Needs attention')}>
          <h3>{t('Needs attention')}</h3>
          {attention.slice(0, 3).map(attentionRow)}
          {attention.length > 3 && (
            <details>
              <summary>{t('See {count} more', { count: attention.length - 3 })}</summary>
              {attention.slice(3).map(attentionRow)}
            </details>
          )}
          {!attention.length && (
            <p>{t('No overdue tasks, scheduled tasks, or bills due soon in your workspace.')}</p>
          )}
        </section>
      )}
      {tasksAccess && (
        <section className="card today-panel">
          <div className="daily-heading">
            <h3>{t('Top 3')}</h3>
            <span>{priorities.length}/3</span>
          </div>
          {priorities.map((task) =>
            renderTask(task, {
              actions: (
                <>
                  {!task.completed && (
                    <button type="button" className="secondary" onClick={() => setFocus(task.id)}>
                      <Play size={13} aria-hidden="true" />
                      {t('Focus')}
                    </button>
                  )}
                  <button
                    type="button"
                    className="text-button"
                    aria-label={t('Remove today priority {name}', { name: task.title })}
                    disabled={busy}
                    onClick={() =>
                      onPlan(current, {
                        top_ids: ids.filter((id) => String(id) !== String(task.id)),
                      })
                    }
                  >
                    {t('Remove')}
                  </button>
                </>
              ),
            })
          )}
          {!priorities.length && (
            <p className="today-empty">{t('Choose up to three priorities for today.')}</p>
          )}
          <label className="field">
            <span>{t('Choose a priority for today')}</span>
            <select
              aria-label={t('Choose a priority for today')}
              value=""
              disabled={busy || ids.length >= 3}
              onChange={(e) => {
                if (e.target.value) onPlan(current, { top_ids: [...ids, e.target.value] });
              }}
            >
              <option value="">{t('Choose a task…')}</option>
              {data.tasks
                .filter(
                  (task) => !task.completed && !ids.some((id) => String(id) === String(task.id))
                )
                .map((task) => (
                  <option key={task.id} value={task.id}>
                    {task.title}
                  </option>
                ))}
            </select>
          </label>
        </section>
      )}
      <details className="card overview-disclosure today-more">
        <summary>{t('Schedule, spending and daily tools')}</summary>
        <div className="overview-details">
          <section className="card today-hero">
            <div>
              <h2>{plan?.closed_at ? t('Day closed') : t('Daily check-in')}</h2>
              <p>
                {plan?.closed_at
                  ? t('Your reflection is saved.')
                  : t('Saves your reflection and moves the tasks you select.')}
              </p>
              <div className="button-row">
                {tasksAccess && (
                  <>
                    {plan?.closed_at ? (
                      <button className="secondary" disabled={busy} onClick={onReopen}>
                        {t('Reopen today')}
                      </button>
                    ) : (
                      <button className="primary finish-day" onClick={() => setClosing(true)}>
                        <Moon size={15} />
                        {t('Done for today')}
                      </button>
                    )}
                  </>
                )}
              </div>
              {plan?.closed_at && (
                <p className="today-caption">
                  {t('Reopening keeps your reflection and any tasks you moved.')}
                </p>
              )}
            </div>
            <span className="today-date">{labelDate(current)}</span>
          </section>
          <section className="card today-range" aria-label={t('Planning date range')}>
            <div>
              <h3>{t('Planning range')}</h3>
              <p>
                {t('Pick dates to see tasks, bills and spending. Your Top 3 is always for today.')}
              </p>
            </div>
            <div className="range-pills">
              {[
                ['today', t('Today')],
                ['2days', t('2 days')],
                ['3days', t('3 days')],
                ['week', t('Week')],
                ['custom', t('Custom')],
              ].map(([key, label]) => (
                <button
                  key={key}
                  aria-pressed={preset === key}
                  className={preset === key ? 'selected' : ''}
                  onClick={() => choose(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            {preset === 'custom' && (
              <form
                className="custom-range"
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsed = viewRangeSchema.safeParse(
                    Object.fromEntries(new FormData(e.currentTarget))
                  );
                  if (!parsed.success) {
                    setRangeError('Choose an end date on or after the start, within 366 days.');
                    return;
                  }
                  setRange(parsed.data);
                  setRangeError('');
                }}
              >
                <label>
                  {t('From')}
                  <FriendlyDateInput
                    language={language}
                    aria-label={t('Today view start date')}
                    name="start"
                    defaultValue={range.start}
                    required
                  />
                </label>
                <label>
                  {t('Through')}
                  <FriendlyDateInput
                    language={language}
                    aria-label={t('Today view end date')}
                    name="end"
                    defaultValue={range.end}
                    required
                  />
                </label>
                <button className="secondary">{t('Apply range')}</button>
                {rangeError && <p role="alert">{t(rangeError)}</p>}
              </form>
            )}
            <strong className="range-label">
              {t('Showing {start} through {end}, inclusive', range)}
            </strong>
          </section>
          {moneyAccess && (
            <details className="card today-panel">
              <summary>{t('Money report for this range')}</summary>
              <CurrencyReport language={language} data={data} start={range.start} end={range.end} />
            </details>
          )}
          <div className="today-metrics">
            {tasksAccess && (
              <section className="card today-metric">
                <Ring value={view.completed} total={view.tasks.length} label="tasks complete" />
                <div>
                  <h3>
                    {t('{done} / {total} tasks', {
                      done: view.completed,
                      total: view.tasks.length,
                    })}
                  </h3>
                  <p>{t('{minutes} estimated minutes remaining', { minutes: view.minutes })}</p>
                  <small>{t('Tasks due within the selected range')}</small>
                </div>
              </section>
            )}
          </div>
          <section className="card today-panel">
            <h3>{t('Scheduled in this range')}</h3>
            {tasksAccess &&
              (next ? (
                <div className="next-plan">
                  <span className="eyebrow">EARLIEST UNFINISHED PLAN</span>
                  <h3>{next.title}</h3>
                  <p>
                    {t('{date} at {time} · {minutes} minutes', {
                      date: labelDate(next.due),
                      time: next.scheduled_time,
                      minutes: next.estimate_minutes || 0,
                    })}
                  </p>
                  <button className="secondary" onClick={() => setFocus(next.id)}>
                    {t('Open focus')}
                  </button>
                </div>
              ) : (
                <p>{t('No unfinished tasks with a start time in this range.')}</p>
              ))}
            {moneyAccess && (
              <>
                <h4>{t('Subscription renewals')}</h4>
                {view.renewals.slice(0, 5).map((e) => (
                  <div className="insight-line" key={e.id}>
                    <span>
                      {e.title}
                      <small className="today-block">
                        {labelDate(e.date)}
                        {e.projected ? t(' · Forecast') : ''}
                      </small>
                    </span>
                    <strong>{formatMoney(cents(e.amount), currencyOf(e), savedRates(e))}</strong>
                  </div>
                ))}
                {view.renewals.length > 5 && (
                  <p>
                    {t('{count} more renewals in Calendar.', { count: view.renewals.length - 5 })}
                  </p>
                )}
                {!view.renewals.length && <p>{t('No renewals in this range.')}</p>}
              </>
            )}
          </section>
          {tasksAccess && (
            <section className="card">
              <div className="card-heading">
                <div>
                  <h3>{t('Your tasks in this range')}</h3>
                  <p>{t('Ordered by due date; completed tasks stay visible.')}</p>
                </div>
              </div>
              {[...view.tasks]
                .sort(
                  (a, b) => a.due.localeCompare(b.due) || Number(a.completed) - Number(b.completed)
                )
                .map(renderTask)}
              {!view.tasks.length && (
                <p className="today-empty">
                  {t('No tasks in this range. Choose another range or add a plan.')}
                </p>
              )}
            </section>
          )}
          {moneyAccess && (
            <details className="card today-panel">
              <summary>
                {t('Spending details · {count} purchases', { count: view.expenses.length })}
              </summary>
              {view.expenses.map((e) => (
                <div className="insight-line" key={e.id}>
                  <span>
                    {e.title}
                    <small className="today-block">
                      {labelDate(e.date)} · {e.category}
                    </small>
                  </span>
                  <strong>
                    {formatMoney(cents(originalAmount(e)), originalCurrency(e), savedRates(e))}
                  </strong>
                </div>
              ))}
              {!view.expenses.length && <p>{t('No purchases recorded in this range.')}</p>}
            </details>
          )}
          {tasksAccess && (
            <details className="card today-tools">
              <summary>
                {t('More daily tools · energy, inbox, personal time & reflections')}
              </summary>
              {tools}
            </details>
          )}
        </div>
      </details>
      {closing && (
        <CloseDayDialog
          language={language}
          data={data}
          busy={busy}
          error={error}
          onSave={onCloseDay}
          close={() => setClosing(false)}
        />
      )}
      {focusTask && (
        <FocusDialog
          language={language}
          renderTask={renderTask}
          task={focusTask}
          parts={data.subtasks.filter((s) => s.task_id === focusTask.id)}
          busy={busy}
          onToggle={onToggle}
          onSubtask={onSubtask}
          close={() => setFocus(null)}
        />
      )}
    </div>
  );
}
function CloseDayDialog({ language, data, busy, error, onSave, close }) {
  const t = workspaceText(language);
  const dialog = useRef(),
    current = today(),
    plan = data.day_plans.find((p) => p.date === current),
    pending = data.tasks.filter((task) => !task.completed && task.due <= current),
    completed = data.tasks.filter(
      (task) =>
        task.completed &&
        (task.completed_on === current || (!task.completed_on && task.due === current))
    ),
    [selected, setSelected] = useState([]),
    [moveTo, setMoveTo] = useState(addDays(current, 1)),
    [wentWell, setWentWell] = useState(plan?.went_well || ''),
    [help, setHelp] = useState(plan?.tomorrow_help || '');
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="close-day-dialog"
      aria-label="Wrap up today"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="modal-heading">
        <div>
          <span className="eyebrow">A CLEAR STOPPING POINT</span>
          <h2>{t('Done for today')}</h2>
          <p>{t('Saves your reflection and moves the tasks you select.')}</p>
        </div>
        <button
          className="icon-button"
          aria-label="Close daily review"
          disabled={busy}
          onClick={close}
        >
          <X size={19} />
        </button>
      </div>
      <p>{t('This wraps up today, regardless of the viewing range.')}</p>
      <div className="day-wins">
        <Check size={19} />
        <strong>{completed.length} tasks completed today</strong>
      </div>
      <details>
        <summary>{t('See your completed tasks')}</summary>
        {completed.map((task) => (
          <p key={task.id}>✓ {task.title}</p>
        ))}
        {!completed.length && <p>{t('You can still close the day. Rest counts, too.')}</p>}
      </details>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            await onSave({
              task_ids: selected,
              move_to: moveTo,
              went_well: wentWell,
              tomorrow_help: help,
            })
          )
            close();
        }}
      >
        <h3>{t('What can wait?')}</h3>
        <p>
          {t(
            'Select unfinished tasks to move. Anything unselected keeps its date; no task is marked complete.'
          )}
        </p>
        <div className="close-task-list">
          {pending.map((task) => (
            <label key={task.id}>
              <input
                type="checkbox"
                checked={selected.includes(task.id)}
                disabled={busy || (!selected.includes(task.id) && selected.length >= 100)}
                onChange={(e) =>
                  setSelected(
                    e.target.checked
                      ? [...selected, task.id]
                      : selected.filter((id) => id !== task.id)
                  )
                }
              />
              <span>
                {task.title}
                <small>
                  {t('Due {date}', { date: friendlyDate(task.due, current, language) })}
                  {task.reminder ? ' · ' + t('Reminder moves with it') : ''}
                </small>
              </span>
            </label>
          ))}
          {!pending.length && <p>{t('No unfinished tasks due today or earlier.')}</p>}
        </div>
        <label className="field">
          <span>{t('Move selected tasks to')}</span>
          <FriendlyDateInput
            language={language}
            value={moveTo}
            min={addDays(current, 1)}
            required
            onChange={(e) => setMoveTo(e.target.value)}
          />
        </label>
        <p className="today-caption">
          {selected.length} tasks will move. Repeating tasks continue from their new date. Up to 100
          tasks per review.
        </p>
        <label className="field">
          <span>{t('What went well today?')}</span>
          <textarea
            rows={2}
            maxLength={2000}
            value={wentWell}
            onChange={(e) => setWentWell(e.target.value)}
          />
        </label>
        <label className="field">
          <span>{t('What would help tomorrow?')}</span>
          <textarea
            rows={2}
            maxLength={2000}
            value={help}
            onChange={(e) => setHelp(e.target.value)}
          />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-footer">
          <button type="button" className="secondary" disabled={busy} onClick={close}>
            {t('Keep planning')}
          </button>
          <button className="primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save & finish today'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
