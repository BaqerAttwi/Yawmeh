import React, { useState } from 'react';
import { balances, cents, checkEntry } from '../../../shared/domain.js';
import { checkUnassignedWithdrawal, reservedSavings } from '../../../shared/planner.js';
import { currencyCatalog, formatMoney, nativeEntries } from '../../../shared/currency.js';
import { Field, HelpNote } from './ui.jsx';
import { workspaceText } from '../lib/workspace-text.js';

export function WithdrawalAmount({ initialAmount, currency, language, data, current, dateField }) {
  const [amount, setAmount] = useState(initialAmount == null ? '' : String(initialAmount));
  const ar = language === 'ar';
  const t = (en, arabic) => (ar ? arabic : en);
  const entries = data.entries.filter((entry) => entry.date <= current);
  const balance = balances(nativeEntries(entries, currency), currency);
  const catalog = currencyCatalog(data.settings);
  const format = (value) => formatMoney(value, currency, catalog);
  const onGoals = currency === 'USD' ? reservedSavings(data.goal_moves) : 0;
  const value = cents(amount);
  const valid =
    value > 0 && value <= 99999999900 && Math.abs(Number(amount) * 100 - value) < 0.00001;
  let ruleError = false;
  if (valid) {
    const draft = { type: 'withdrawal', amount: Number(amount), currency, note: 'Preview' };
    try {
      checkEntry(draft, entries);
      checkUnassignedWithdrawal(draft, entries, data.goal_moves);
    } catch {
      ruleError = true;
    }
  }
  return (
    <>
      <Field
        label={`${t('Amount', 'المبلغ')} (${currency})`}
        name="amount"
        type="number"
        min="0.01"
        max="999999999"
        step="0.01"
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
        required
      />
      {dateField}
      {onGoals > 0 && (
        <p className="form-hint">
          {t('On goals', 'محجوز للأهداف')}: <bdi>{format(onGoals)}</bdi>
        </p>
      )}
      {onGoals > 0 && (
        <HelpNote language={language}>
          {workspaceText(language)('To use it, choose Take back from goal first.')}
        </HelpNote>
      )}
      {ruleError && (
        <p className="error" role="alert">
          {t(
            'This amount exceeds the savings you can withdraw in this currency. Savings reserved for goals may need to be released first.',
            'المبلغ أكبر من المدخرات المتاحة للسحب بهالعملة. إذا في مدخرات محجوزة لهدف، حرّرها أول.'
          )}
        </p>
      )}
      {valid && !ruleError && (
        <dl className="money-effect" aria-label={t('Before saving', 'قبل الحفظ')}>
          <div>
            <dt>{t('Savings balance', 'رصيد المدخرات')}</dt>
            <dd>
              {format(balance.savings)} → {format(balance.savings - value)}
            </dd>
          </div>
          <div>
            <dt>{t('Spending money', 'مصاري للصرف')}</dt>
            <dd>
              {format(balance.available)} → {format(balance.available + value)}
            </dd>
          </div>
        </dl>
      )}
    </>
  );
}
