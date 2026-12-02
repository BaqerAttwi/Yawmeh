import React, { useState } from 'react';
import { addDays } from '../../../shared/planner.js';
import { calendarDate } from '../lib/friendly-date.js';
import { workspaceText } from '../lib/workspace-text.js';

export function MoneyDateField({ current, date, language, showSalaryHint }) {
  const t = workspaceText(language);
  const yesterday = addDays(current, -1);
  const [selected, setSelected] = useState(date || current);
  const [custom, setCustom] = useState(selected !== current && selected !== yesterday);
  const [hintDismissed, setHintDismissed] = useState(false);
  function select(value) {
    setSelected(value);
    setCustom(false);
  }
  return (
    <fieldset className="money-date-field">
      <legend>{t('Date')}</legend>
      <div className="button-row">
        <button
          type="button"
          className="secondary"
          aria-pressed={!custom && selected === current}
          onClick={() => select(current)}
        >
          {t('Today')}
        </button>
        <button
          type="button"
          className="secondary"
          aria-pressed={!custom && selected === yesterday}
          onClick={() => select(yesterday)}
        >
          {t('Yesterday')}
        </button>
        <button
          type="button"
          className="secondary"
          aria-expanded={custom}
          onClick={() => setCustom(true)}
        >
          {t('Pick a date')}
        </button>
      </div>
      {custom ? (
        <input
          aria-label={t('Date')}
          name="date"
          type="date"
          value={selected}
          min="1000-01-01"
          max={current}
          required
          onChange={(event) => setSelected(event.target.value)}
        />
      ) : (
        <input name="date" type="hidden" value={selected} />
      )}
      {selected && <time dateTime={selected}>{calendarDate(selected, language, current)}</time>}
      {showSalaryHint && !hintDismissed && (
        <div className="money-date-hint">
          <p>
            {t("Is this last month's salary? Pick its real date so last month's report is right.")}
          </p>
          <button type="button" className="text-button" onClick={() => setHintDismissed(true)}>
            {t('Dismiss suggestion')}
          </button>
        </div>
      )}
    </fieldset>
  );
}
