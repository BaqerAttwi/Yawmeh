import { Character } from './Character.jsx';
import React, { useMemo, useState } from 'react';
import { companionSummary } from '../../../../shared/companion.js';
import './companion.css';

const companions = [
  { id: 'sage', name: 'Sage', label: 'Calm guide', color: 'var(--chart-1)', shape: 'leaf' },
  { id: 'nova', name: 'Nova', label: 'Bright planner', color: 'var(--chart-3)', shape: 'star' },
  { id: 'pip', name: 'Pip', label: 'Friendly helper', color: 'var(--chart-4)', shape: 'robot' },
];
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const dollars = (value) => money.format(value / 100);
export function Companion({ data, user, date, mode }) {
  const storageKey = `daywell-companion:${mode}:${user.id}`;
  const [selected, setSelected] = useState(() => {
    try {
      return companions.find((a) => a.id === localStorage.getItem(storageKey))?.id || 'sage';
    } catch {
      return 'sage';
    }
  });
  const [moving, setMoving] = useState(true);
  const [period, setPeriod] = useState('day'),
    [storageError, setStorageError] = useState(false);
  const avatar = companions.find((a) => a.id === selected);
  const s = useMemo(() => companionSummary(data, user, date, period), [data, user, date, period]);
  function choose(id) {
    setSelected(id);
    try {
      localStorage.setItem(storageKey, id);
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }
  return (
    <section className="card companion-card" aria-label="Your daily companion">
      <div className="companion-intro">
        <Character key={selected} avatar={avatar} animated={moving} />
        <div>
          <span className="eyebrow">YOUR EVERYDAY COMPANION</span>
          <h2>{avatar.name} has your snapshot.</h2>
          <p>A small plan, with room to breathe.</p>
          <button
            className="text-button character-motion"
            onClick={() => setMoving((v) => !v)}
            aria-pressed={!moving}
          >
            {moving ? 'Pause character motion' : 'Resume character motion'}
          </button>
        </div>
      </div>
      <div className="companion-controls">
        <div className="companion-picker" role="group" aria-label="Choose your companion">
          {companions.map((a) => (
            <button key={a.id} aria-pressed={selected === a.id} onClick={() => choose(a.id)}>
              <Character avatar={a} />
              <span>
                <strong>{a.name}</strong>
                <small>{a.label}</small>
              </span>
            </button>
          ))}
        </div>
        <div className="segmented" role="group" aria-label="Companion summary period">
          <button
            aria-pressed={period === 'day'}
            className={period === 'day' ? 'selected' : ''}
            onClick={() => setPeriod('day')}
          >
            Today
          </button>
          <button
            aria-pressed={period === 'week'}
            className={period === 'week' ? 'selected' : ''}
            onClick={() => setPeriod('week')}
          >
            This week
          </button>
        </div>
      </div>
      <p className="companion-period">
        {s.start} — {s.end}
        {period === 'week' ? ' · Monday–Sunday' : ''}
      </p>
      <div className="companion-summary" aria-live="polite">
        {s.tasks && (
          <article>
            <h3>Your plan</h3>
            <strong>
              {s.completed} / {s.total} tasks complete
            </strong>
            <progress aria-label="Task completion" value={s.completed} max={Math.max(1, s.total)} />
            <p>
              {s.total
                ? `${s.minutes} estimated minutes left. ${s.next ? 'Next: ' + s.next : 'All tasks in this period are complete.'}`
                : 'No tasks due in this period. Add one small priority when you’re ready.'}
            </p>
            <small>Based on task due dates.</small>
          </article>
        )}
        {s.money && (
          <>
            <article>
              <h3>Expenses</h3>
              <strong>{dollars(s.spent)}</strong>
              <p>Recorded spending {period === 'day' ? 'today' : 'this week'}.</p>
              {s.withdrawn > 0 && <small>{dollars(s.withdrawn)} transferred out of savings.</small>}
            </article>
            <article>
              <h3>Savings plan</h3>
              <strong>{dollars(s.savings)}</strong>
              <p>Current savings · {dollars(s.saved)} allocated from income in this period.</p>
              <small>
                {s.monthlyPlan
                  ? `${dollars(s.monthlyPlan)} planned monthly across your goals.`
                  : 'Add a monthly amount to a savings goal to build your plan.'}
              </small>
            </article>
          </>
        )}
        {!s.tasks && !s.money && (
          <p>
            Your account has no Tasks or Money access. Your administrator can update your
            permissions.
          </p>
        )}
      </div>
      <p className="companion-foot">
        Calculated from your records; no AI request is sent. Companion choice is saved for this
        account in this browser.
        {storageError ? ' Your choice could not be saved; it lasts until this page closes.' : ''}
      </p>
    </section>
  );
}
