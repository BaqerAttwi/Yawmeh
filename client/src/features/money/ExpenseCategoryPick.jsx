import React, { useState } from 'react';
import { entryCategories, moneyCategories } from '../../../../shared/expense-splits.js';
import { workspaceText } from '../../lib/workspace-text.js';
import './expense-category-pick.css';

const custom = Symbol('custom category');

export function ExpenseCategoryPick({ language, entries, categories, value = '' }) {
  const t = workspaceText(language);
  const [choice, setChoice] = useState(value);
  const [showMore, setShowMore] = useState(false);
  const usage = new Map();
  for (const entry of entries) {
    if (entry.type !== 'expense' || entry.voided_on) continue;
    for (const category of entryCategories(entry))
      usage.set(category, (usage.get(category) || 0) + 1);
  }
  const ranked = [...usage.keys()].sort(
    (a, b) => usage.get(b) - usage.get(a) || a.localeCompare(b)
  );
  const options = [
    ...new Set(
      [...ranked, ...moneyCategories, ...categories, value].filter(
        (category) => category && category !== 'Other'
      )
    ),
  ];
  const quick = options.slice(0, 6);
  const customValue = choice === custom;
  const selectedOutsideQuick = choice && !quick.includes(choice);
  let customRadio = '__custom__';
  while (options.includes(customRadio)) customRadio += '-';
  function chip(option) {
    const isCustom = option === custom;
    return (
      <label className="expense-category-chip" key={isCustom ? customRadio : option}>
        <input
          type="radio"
          name={customValue ? 'category-pick' : 'category'}
          value={isCustom ? customRadio : option}
          checked={choice === option}
          onChange={() => setChoice(option)}
          required
        />
        <span>{t(isCustom ? 'Add a custom category' : option)}</span>
      </label>
    );
  }
  return (
    <fieldset className="expense-category-pick">
      <legend>{t('Category (required)')}</legend>
      <div className="expense-category-chips">
        {quick.map(chip)}
        {!showMore && selectedOutsideQuick && chip(choice)}
        <button
          type="button"
          className="secondary"
          aria-expanded={showMore}
          onClick={() => setShowMore((open) => !open)}
        >
          {t(showMore ? 'Fewer categories' : 'More')}
        </button>
      </div>
      {showMore && (
        <div className="expense-category-chips">
          {options.filter((option) => !quick.includes(option)).map(chip)}
          {chip(custom)}
          {chip('Other')}
        </div>
      )}
      {customValue && (
        <label className="field">
          <span>{t('Custom category')}</span>
          <input name="category" maxLength={80} pattern=".*\S.*" required dir="auto" />
        </label>
      )}
    </fieldset>
  );
}
