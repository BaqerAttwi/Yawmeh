import { FriendlyDateInput } from '../../components/FriendlyDateInput.jsx';
import { friendlyDate } from '../../lib/friendly-date.js';
import { workspaceText } from '../../lib/workspace-text.js';
import React, { useState, useEffect, useRef } from 'react';
import { today } from '../../../../shared/domain.js';
import { addDays } from '../../../../shared/planner.js';
import { ENERGY, topIds } from '../../../../shared/daily.js';
import { Ring } from '../insights/Insights.jsx';
import { Play, Pause, Check, Star, Sun, Inbox, Heart, X, ArrowRight } from 'lucide-react';
export function DailyLife({
  language,
  data,
  busy,
  renderTask,
  onPlan,
  onCapture,
  onArchive,
  onConvert,
  onAdd,
  onToggle,
  onSubtask,
  onReschedule,
}) {
  const t = workspaceText(language);

  const date = today(),
    plan = data.day_plans.find((p) => p.date === date),
    ids = topIds(plan),
    energy = plan?.energy || 'normal';
  const priorities = ids
      .map((id) => data.tasks.find((task) => String(task.id) === String(id)))
      .filter(Boolean),
    pending = data.tasks.filter((task) => !task.completed && task.due <= date),
    minutes = priorities
      .filter((task) => !task.completed)
      .reduce((sum, task) => sum + Number(task.estimate_minutes || 0), 0);
  const [focusId, setFocusId] = useState(null),
    [capture, setCapture] = useState(''),
    [showArchive, setShowArchive] = useState(false);
  const focusTask = data.tasks.find((task) => task.id === focusId);
  const [reflectionDate, setReflectionDate] = useState(date);
  const reflection = data.day_plans.find((p) => p.date === reflectionDate);
  const openInbox = data.inbox.filter((n) => !!n.archived === showArchive);
  return (
    <div className="daily-life">
      <section className="card daily-intro">
        <div>
          <span className="eyebrow">MAKE TODAY FIT YOU</span>
          <h2>{t('Top 3')}</h2>
          <p>{t('You choose the pace. A small day counts, too.')}</p>
        </div>
        <span className="daily-date">{friendlyDate(date, date, language)}</span>
      </section>
      <div className="daily-grid">
        <section className="card daily-panel">
          <h3>
            <Sun size={19} /> {t('How is your energy?')}
          </h3>
          <div className="energy-choices" role="group" aria-label="Today's energy">
            {Object.entries(ENERGY).map(([key, value]) => (
              <button
                key={key}
                aria-pressed={energy === key}
                className={energy === key ? 'selected' : ''}
                disabled={busy}
                onClick={() => onPlan(date, { energy: key })}
              >
                {t(key === 'low' ? 'Low' : key === 'normal' ? 'Normal' : 'High')}
                <small>{t(value.label)}</small>
              </button>
            ))}
          </div>
          <p>{t(ENERGY[energy].hint)}</p>
          <div className="daily-load">
            <strong>{t('{minutes} minutes', { minutes })}</strong>
            <span>{t('estimated across your unfinished Top 3')}</span>
          </div>
          <progress
            aria-label="Top 3 estimated minutes against suggested workload"
            value={Math.min(minutes, ENERGY[energy].minutes)}
            max={ENERGY[energy].minutes}
          />
          <p className="daily-hint">
            A flexible starting point: around {ENERGY[energy].minutes} focused minutes.{' '}
            {minutes > ENERGY[energy].minutes
              ? 'Your plan is above that suggestion; consider a smaller next step.'
              : 'You can choose the pace that suits you.'}{' '}
            {priorities.filter((task) => !task.completed && !task.estimate_minutes).length}{' '}
            priorities have no estimate.
          </p>
        </section>
        <section className="card daily-panel">
          <div className="daily-heading">
            <h3>
              <Star size={19} /> {t("Today's Top 3")}
            </h3>
            <span>{t('{count}/3 selected', { count: priorities.length })}</span>
          </div>
          <p>{t('Choose what deserves your attention. Completing one is progress.')}</p>
          {priorities.map((task) =>
            renderTask(task, {
              actions: (
                <>
                  {!task.completed && (
                    <button type="button" className="secondary" onClick={() => setFocusId(task.id)}>
                      <Play size={13} aria-hidden="true" />
                      {t('Focus')}
                    </button>
                  )}
                  <button
                    type="button"
                    className="text-button"
                    aria-label={t('Remove priority {name}', { name: task.title })}
                    disabled={busy}
                    onClick={() =>
                      onPlan(date, { top_ids: ids.filter((id) => String(id) !== String(task.id)) })
                    }
                  >
                    {t('Remove')}
                  </button>
                </>
              ),
            })
          )}
          {!priorities.length && (
            <p className="daily-empty">
              {t('Start with one thing you would feel good about finishing.')}
            </p>
          )}
          <label className="field">
            <span>{t('Add a priority')}</span>
            <select
              aria-label={t('Add a priority')}
              value=""
              disabled={busy || ids.length >= 3}
              onChange={(e) => {
                if (e.target.value) onPlan(date, { top_ids: [...ids, e.target.value] });
              }}
            >
              <option value="">{t('Choose a task…')}</option>
              {data.tasks
                .filter(
                  (task) => !task.completed && !ids.some((id) => String(id) === String(task.id))
                )
                .map((task) => (
                  <option key={task.id} value={task.id}>
                    {task.title} · {task.due}
                  </option>
                ))}
            </select>
          </label>
          <div className="priority-chart">
            <Ring
              value={priorities.filter((task) => task.completed).length}
              total={priorities.length}
              label="priorities done"
            />
            <p>
              {priorities.filter((task) => task.completed).length} of {priorities.length} priorities
              complete.
              <br />
              Tomorrow starts with a fresh selection.
            </p>
          </div>
        </section>
      </div>
      <section className="card daily-panel">
        <div className="daily-heading">
          <h3>
            <Inbox size={19} /> {t('Notes')}
          </h3>
        </div>
        <form
          className="capture-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await onCapture(capture)) setCapture('');
          }}
        >
          <label className="field">
            <span>{t('A thought, idea, or something to remember')}</span>
            <textarea
              value={capture}
              onChange={(e) => setCapture(e.target.value)}
              maxLength={1000}
              rows={2}
              placeholder={t('Call someone, look something up, an idea for later…')}
              required
            />
          </label>
          <button className="primary" disabled={busy || !capture.trim()}>
            {t('Save note')}
          </button>
        </form>
        <details>
          <summary>
            {t('Notes · {count} active', { count: data.inbox.filter((n) => !n.archived).length })}
          </summary>
          <div className="button-row">
            <button
              className="secondary"
              aria-pressed={!showArchive}
              onClick={() => setShowArchive(false)}
            >
              {t('Active notes')}
            </button>
            <button
              className="secondary"
              aria-pressed={showArchive}
              onClick={() => setShowArchive(true)}
            >
              {t('Archived notes')}
            </button>
          </div>
          {openInbox.map((note) => (
            <article className="inbox-note" key={note.id}>
              <p>{note.text}</p>
              <small>
                {t('Captured')} {friendlyDate(note.date, date, language)}
                {note.task_id ? t(' · Converted to a task') : ''}
              </small>
              <div className="button-row">
                {!note.task_id && (
                  <form
                    className="inbox-convert"
                    onSubmit={(e) => {
                      e.preventDefault();
                      onConvert(note, new FormData(e.target).get('due'));
                    }}
                  >
                    <label>
                      {t('Task date')}
                      <FriendlyDateInput
                        language={language}
                        name="due"
                        defaultValue={date}
                        required
                      />
                    </label>
                    <button className="secondary" disabled={busy}>
                      {t('Make a task')} <ArrowRight size={13} />
                    </button>
                  </form>
                )}
                <button
                  className="text-button"
                  disabled={busy}
                  onClick={() => onArchive(note, !note.archived)}
                >
                  {t(note.archived ? 'Restore note' : 'Archive note')}
                </button>
              </div>
            </article>
          ))}
          {!openInbox.length && (
            <p className="daily-empty">
              {t(showArchive ? 'No archived notes.' : 'No open notes.')}
            </p>
          )}
        </details>
      </section>
      <div className="daily-grid">
        <section className="card daily-panel">
          <h3>
            <Play size={19} /> {t('One thing at a time')}
          </h3>
          <p>
            {t(
              'Focus on one task and its next unfinished step. An optional timer helps you make a little space.'
            )}
          </p>
          <label className="field">
            <span>{t('Choose a task to focus on')}</span>
            <select
              aria-label={t('Choose a task to focus on')}
              value=""
              onChange={(e) => {
                const selectedTask = data.tasks.find((task) => String(task.id) === e.target.value);
                if (selectedTask) setFocusId(selectedTask.id);
              }}
            >
              <option value="">{t('Choose a task…')}</option>
              {data.tasks
                .filter((task) => !task.completed)
                .map((task) => (
                  <option key={task.id} value={task.id}>
                    {task.title}
                  </option>
                ))}
            </select>
          </label>
          <details>
            <summary>
              {t('Move unfinished tasks · {count} due or overdue', { count: pending.length })}
            </summary>
            <p className="daily-hint">
              {t('Reminders move with the task. Repeating tasks repeat from the new date.')}
            </p>
            {pending.map((task) => (
              <div className="reschedule-row" key={task.id}>
                <strong>{task.title}</strong>
                <small>{t('Due {date}', { date: friendlyDate(task.due, date, language) })}</small>
                <Reschedule
                  language={language}
                  task={task}
                  busy={busy}
                  onReschedule={onReschedule}
                />
              </div>
            ))}
            {!pending.length && <p>{t('No unfinished tasks due today or earlier.')}</p>}
          </details>
        </section>
        <section className="card daily-panel">
          <h3>
            <Heart size={19} /> {t('Personal time')}
          </h3>
          <p>{t('Rest, a hobby, or time with someone you care about belongs in your plan too.')}</p>
          <details>
            <summary>{t('Plan personal time')}</summary>
            <form
              className="personal-form"
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget,
                  v = Object.fromEntries(new FormData(form));
                if (
                  await onAdd({
                    title: v.title,
                    category: v.category,
                    due: v.due,
                    scheduled_time: v.scheduled_time || null,
                    estimate_minutes: Number(v.estimate_minutes),
                    priority: 'low',
                    note: 'Personal time',
                    recurrence: 'none',
                    reminder: null,
                    subtasks: [],
                  })
                )
                  form.reset();
              }}
            >
              <label className="field">
                <span>{t('What would you enjoy?')}</span>
                <input
                  name="title"
                  maxLength={160}
                  placeholder={t('A walk, dinner with a friend, reading…')}
                  required
                />
              </label>
              <label className="field">
                <span>{t('Personal time category')}</span>
                <select name="category">
                  <option value="Rest">{t('Rest')}</option>
                  <option value="Hobbies">{t('Hobbies')}</option>
                  <option value="People">{t('People')}</option>
                </select>
              </label>
              <div className="field-pair">
                <label className="field">
                  <span>{t('Personal time date')}</span>
                  <FriendlyDateInput language={language} name="due" defaultValue={date} required />
                </label>
                <label className="field">
                  <span>{t('Start time (optional)')}</span>
                  <input name="scheduled_time" type="time" />
                </label>
              </div>
              <label className="field">
                <span>{t('Duration (minutes)')}</span>
                <input
                  name="estimate_minutes"
                  type="number"
                  min="1"
                  max="1440"
                  defaultValue="30"
                  required
                />
              </label>
              <button className="primary" disabled={busy}>
                {t('Save personal time')}
              </button>
            </form>
          </details>
          <p className="daily-hint">
            {t('Appears in Tasks and Calendar. Time zone: {zone}', {
              zone: data.settings?.timezone || 'Asia/Beirut',
            })}
          </p>
        </section>
      </div>
      <section className="card daily-panel">
        <h3>{t('Close the day')}</h3>
        <p>{t('There is no score here. Keep what helped, and leave a small note for tomorrow.')}</p>
        <label className="reflection-date">
          {t('Reflection date')}
          <FriendlyDateInput
            language={language}
            value={reflectionDate}
            max={date}
            onChange={(e) => {
              if (e.target.value) setReflectionDate(e.target.value);
            }}
          />
        </label>
        <form
          key={reflectionDate}
          className="reflection-form"
          onSubmit={(e) => {
            e.preventDefault();
            onPlan(reflectionDate, Object.fromEntries(new FormData(e.target)));
          }}
        >
          <label className="field">
            <span>{t('What went well?')}</span>
            <textarea
              name="went_well"
              maxLength={2000}
              rows={3}
              defaultValue={reflection?.went_well || ''}
              placeholder={t('Something small counts.')}
            />
          </label>
          <label className="field">
            <span>{t('What would help tomorrow?')}</span>
            <textarea
              name="tomorrow_help"
              maxLength={2000}
              rows={3}
              defaultValue={reflection?.tomorrow_help || ''}
              placeholder={t('A smaller plan, an earlier start, asking for help…')}
            />
          </label>
          <button className="primary" disabled={busy}>
            {t('Save reflection')}
          </button>
        </form>
        <p className="daily-hint">
          {t(
            'Saved to your account. Reflections and inbox notes are not included in AI summary sharing.'
          )}
        </p>
      </section>
      {focusTask && (
        <FocusDialog
          language={language}
          renderTask={renderTask}
          task={focusTask}
          parts={data.subtasks.filter((s) => s.task_id === focusTask.id)}
          busy={busy}
          close={() => setFocusId(null)}
          onToggle={onToggle}
          onSubtask={onSubtask}
        />
      )}
    </div>
  );
}
export function Reschedule({ language, task, busy, onReschedule }) {
  const t = workspaceText(language);
  return (
    <form
      className="reschedule-form"
      onSubmit={(e) => {
        e.preventDefault();
        onReschedule(task, new FormData(e.target).get('due'));
      }}
    >
      <button
        type="button"
        className="secondary"
        disabled={busy || !!task.completed}
        onClick={() => onReschedule(task, addDays(today(), 1))}
      >
        {t('Move to tomorrow')}
      </button>
      <label>
        {t('Another date')}
        <FriendlyDateInput
          language={language}
          name="due"
          key={task.due}
          defaultValue={task.due}
          required
          disabled={!!task.completed}
        />
      </label>
      <button className="text-button" disabled={busy || !!task.completed}>
        {t('Move')}
      </button>
    </form>
  );
}
export function FocusDialog({
  language,
  task,
  parts,
  busy,
  close,
  onToggle,
  onSubtask,
  renderTask,
}) {
  const t = workspaceText(language);

  const dialog = useRef(),
    [minutes, setMinutes] = useState(25),
    [remaining, setRemaining] = useState(25 * 60),
    [deadline, setDeadline] = useState(null);
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  useEffect(() => {
    if (!deadline) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0) setDeadline(null);
    };
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [deadline]);
  useEffect(() => {
    if (task.completed) setDeadline(null);
  }, [task.completed]);
  const next = parts.find((p) => !p.completed),
    completed = parts.filter((p) => p.completed).length;
  return (
    <dialog
      ref={dialog}
      className="focus-dialog"
      aria-label="Focus mode"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="modal-heading">
        <span className="eyebrow">ONE THING AT A TIME</span>
        <button className="icon-button" aria-label="Close focus mode" onClick={close}>
          <X size={20} />
        </button>
      </div>
      {renderTask(task, { titleAs: 'h2', disableToggle: Boolean(task.completed || next) })}
      <section className="focus-step">
        <small>{task.completed ? 'A SMALL WIN' : next ? 'YOUR NEXT STEP' : 'YOUR TASK'}</small>
        <h3>
          {task.completed
            ? 'Done. Take a moment to enjoy that.'
            : next
              ? next.title
              : 'Work on this task at your own pace.'}
        </h3>
        {!!parts.length && (
          <p>
            {completed} of {parts.length} steps complete
          </p>
        )}
        {!task.completed &&
          (next ? (
            <button className="primary" disabled={busy} onClick={() => onSubtask(task, next)}>
              <Check size={16} />
              {t('Finish this step')}
            </button>
          ) : (
            <button className="primary" disabled={busy} onClick={() => onToggle(task)}>
              <Check size={16} />
              {t('Complete task')}
            </button>
          ))}
      </section>
      <details>
        <summary>{t('Optional focus timer')}</summary>
        <div className="focus-timer">
          <Ring value={minutes * 60 - remaining} total={minutes * 60} label="session elapsed" />
          <strong role="timer" aria-label="Time remaining">
            {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}
          </strong>
        </div>
        <label className="field">
          <span>{t('Session length')}</span>
          <select
            value={minutes}
            disabled={!!deadline}
            onChange={(e) => {
              const v = Number(e.target.value);
              setMinutes(v);
              setRemaining(v * 60);
            }}
          >
            {[5, 15, 25, 45, 60].map((n) => (
              <option key={n} value={n}>
                {n} minutes
              </option>
            ))}
          </select>
        </label>
        <div className="button-row">
          <button
            className="secondary"
            disabled={task.completed || remaining === 0}
            onClick={() =>
              deadline ? setDeadline(null) : setDeadline(Date.now() + remaining * 1000)
            }
          >
            {deadline ? <Pause size={14} /> : <Play size={14} />}{' '}
            {deadline ? t('Pause') : 'Start / resume'}
          </button>
          <button
            className="text-button"
            onClick={() => {
              setDeadline(null);
              setRemaining(minutes * 60);
            }}
          >
            {t('Reset timer')}
          </button>
        </div>
        <p role="status">
          {remaining === 0 ? 'Session complete. Take a break when you are ready.' : ''}
        </p>
        <p className="daily-hint">
          {t('Closing focus mode ends this timer. It does not complete your task automatically.')}
        </p>
      </details>
    </dialog>
  );
}
