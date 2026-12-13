import { workspaceText } from '../lib/workspace-text.js';
import { ProBadge, usePlan } from '../features/plans/Plans.jsx';
import { friendlyDate } from '../lib/friendly-date.js';
import { CreationGuide } from '../features/demo/CreationGuide.jsx';
import { GuideAvatar } from '../features/demo/GuideAvatar.jsx';
import { MoneyDateField } from '../components/MoneyDateField.jsx';
import { priorMonthIncomeDate } from '../../../shared/money-dates.js';
import { IncomeAllocation } from '../components/IncomeAllocation.jsx';
import { WithdrawalAmount } from '../components/WithdrawalAmount.jsx';
import { formText } from '../../../shared/companion-form-language.js';
import { CurrencyFields } from '../features/settings/Currencies.jsx';
import { ExpenseCategoryPick } from '../features/money/ExpenseCategoryPick.jsx';
import { moneyCategories } from '../features/money/MoneyCategoryField.jsx';
import { ReceiptSplits, prepareReceiptLines } from '../features/money/ReceiptSplits.jsx';
import { workspaceMoneyCategories } from '../../../shared/expense-splits.js';
import { ReceiptDraftList } from '../features/money/MoneyReviewQueue.jsx';
import { formatMoney, captureRates, currencyCatalog } from '../../../shared/currency.js';
import { useCompanionLook } from '../features/assistant/CompanionLook.jsx';
import { companionName } from '../features/assistant/Character.jsx';
import { RecordStatus } from '../features/assistant/RecordStatus.jsx';
import { useRecordReviewViewport } from '../features/assistant/useRecordReviewViewport.js';
import { Field, HelpNote } from '../components/ui.jsx';
import React, { useState, useEffect, useRef } from 'react';
import {
  Camera,
  CheckSquare,
  ArrowUpRight,
  ArrowDownLeft,
  X,
  PiggyBank,
  ShoppingBag,
  Repeat,
  Check,
} from 'lucide-react';
import { cents, expensePayment, nextRenewal, taskCategory } from '../../../shared/domain.js';
import { entrySchema } from '../../../shared/validation.js';
import { TaskCategoryField } from '../features/tasks/TaskCategories.jsx';

export function TransactionChoice({
  language,
  quick,
  withTask,
  withMoney = true,
  scan,
  draftOptions,
  initialPanel,
  onChoose,
  onClose,
}) {
  const { guardAI } = usePlan();
  const t = workspaceText(language);
  const dialog = useRef(null),
    scanToggle = useRef(null),
    back = useRef(null),
    returnFocus = useRef(null);
  const [panel, setPanel] = useState(initialPanel);
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  function switchPanel(next, trigger) {
    if (trigger) returnFocus.current = trigger;
    setPanel(next);
    requestAnimationFrame(() => {
      (next
        ? back.current
        : returnFocus.current ||
          scanToggle.current ||
          dialog.current?.querySelector('.transaction-choices button')
      )?.focus();
    });
  }
  const choices = withMoney
    ? [
        ['expense', 'Expense', 'Record something you paid for.', ShoppingBag],
        ['subscription', 'Bill or subscription', 'Track a bill or recurring payment.', Repeat],
        ['income', 'Income', 'Salary or any money you received', ArrowDownLeft],
        [
          'opening',
          'Savings you already have',
          'Record money you already had set aside.',
          PiggyBank,
        ],
        [
          'withdrawal',
          'Withdraw from savings',
          'Move money from savings to your spending balance.',
          ArrowUpRight,
        ],
      ]
    : [];
  return (
    <dialog
      ref={dialog}
      className={quick ? 'quick-add-dialog' : undefined}
      dir={language === 'ar' ? 'rtl' : 'ltr'}
      aria-labelledby="transaction-choice-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="modal-heading">
        <div className="record-status-heading">
          <h2 id="transaction-choice-title">
            {t(
              panel === 'drafts'
                ? 'Saved receipt drafts'
                : panel === 'scan'
                  ? 'Scan receipt'
                  : quick
                    ? 'Quick add'
                    : 'Add transaction'
            )}
          </h2>
          <RecordStatus
            language={language}
            draftCount={draftOptions.drafts.length}
            onReview={(event) => switchPanel('drafts', event.currentTarget)}
          />
        </div>
        <button
          type="button"
          className="icon-button"
          aria-label={t('Close transaction options')}
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </div>
      {panel === 'drafts' || (panel === 'scan' && scan) ? (
        <div className="receipt-scan-panel">
          <button ref={back} type="button" className="secondary" onClick={() => switchPanel(null)}>
            {t('Back')}
          </button>
          {panel === 'drafts' ? (
            <ReceiptDraftList {...draftOptions} language={language} />
          ) : (
            scan(language)
          )}
        </div>
      ) : (
        <div className="transaction-choices">
          {scan && (
            <button
              ref={scanToggle}
              type="button"
              className="secondary"
              onClick={(event) => guardAI() && switchPanel('scan', event.currentTarget)}
            >
              <Camera size={20} aria-hidden="true" />
              <span>
                <strong>
                  {t('Scan receipt')} <ProBadge />
                </strong>
              </span>
            </button>
          )}
          {withTask && (
            <button
              type="button"
              className="secondary"
              onClick={() => onChoose('task', {}, language)}
            >
              <CheckSquare size={20} aria-hidden="true" />
              <span>
                <strong>{t('Add task')}</strong>
                <small>{t('Add something to your task list.')}</small>
              </span>
            </button>
          )}
          {choices.map(([type, label, description, Icon]) => (
            <button key={type} type="button" className="secondary" onClick={() => onChoose(type)}>
              <Icon size={20} aria-hidden="true" />
              <span>
                <strong>{t(label)}</strong>
                <small>{t(description)}</small>
              </span>
            </button>
          ))}
        </div>
      )}
    </dialog>
  );
}

export function EntryModal({
  data,
  scan,
  draftOptions,
  modal,
  close,
  error,
  busy,
  current,
  addEntry,
  add,
  renew,
  balance,
  settings,
  taskCategories,
  recategorize,
  onIncome,
}) {
  const { guardAI } = usePlan();
  const [look] = useCompanionLook();
  const [showDrafts, setShowDrafts] = useState(false);
  const draftBack = useRef(null),
    draftToggle = useRef(null);
  function toggleDrafts(next, trigger) {
    if (trigger) draftToggle.current = trigger;
    setShowDrafts(next);
    requestAnimationFrame(() => {
      (next
        ? draftBack.current
        : draftToggle.current || dialog.current?.querySelector('[name=amount]')
      )?.focus();
    });
  }
  const [language, setLanguage] = useState(modal.language || 'en');
  const t = (text) => formText(text, language),
    help = workspaceText(language);
  const { type, initial, review } = modal;
  const viewport = useRecordReviewViewport();
  const categoryOptions =
    initial.category && !categories.includes(initial.category)
      ? [...categories, initial.category]
      : categories;
  const dialog = useRef();
  useEffect(() => {
    const element = dialog.current;
    if (!element.open) element.showModal();
    if (type === 'expense') element.querySelector('[name=amount]')?.focus();
  }, [type]);
  const labels = {
    expense: 'Log a purchase',
    income: 'Add income',
    opening: 'Savings you already have',
    withdrawal: 'Withdraw from savings',
    item: 'Save an everyday item',
    budget: 'Make a spending plan',
    subscription: 'Add a subscription',
    task: 'Make a little plan',
    renew: 'Record subscription payment',
    taskCategory: 'Change task category',
  };
  const [entryCurrency, setEntryCurrency] = useState(initial.currency ?? 'USD');
  const [saveItem, setSaveItem] = useState(false),
    [showScan, setShowScan] = useState(false);
  const [preparedReceipt] = useState(() => prepareReceiptLines(initial.receipt, initial.amount));
  const [receiptLines, setReceiptLines] = useState(preparedReceipt.lines);
  const [splitReceipt, setSplitReceipt] = useState(() => receiptLines.length > 0);
  const [receiptTotal, setReceiptTotal] = useState(initial.amount || '');
  const [payment, setPayment] = useState(null),
    confirmPayment = useRef(false);
  const categoriesUsed = workspaceMoneyCategories(data);
  const titleField = (
    <Field
      label={t(
        type === 'income'
          ? 'Income source'
          : type === 'withdrawal'
            ? 'Transfer name'
            : type === 'task'
              ? 'What would you like to do?'
              : 'Name'
      )}
      name="title"
      defaultValue={initial.title || ''}
      placeholder={t(type === 'income' ? 'Salary or any money you received' : 'Give it a name')}
      required
      maxLength={160}
      autoFocus={type !== 'expense'}
    />
  );
  const dateField = (
    <MoneyDateField
      current={current}
      date={initial.date}
      language={language}
      showSalaryHint={type === 'income' && Boolean(priorMonthIncomeDate(current, data.entries))}
    />
  );
  const financial = ['expense', 'income', 'opening', 'withdrawal'].includes(type);
  function submitEntry(event) {
    event.preventDefault();
    const value = Object.fromEntries(new FormData(event.currentTarget));
    if (type === 'renew') return renew(initial, value);
    if (type === 'taskCategory') return recategorize(initial, value.category);
    if (financial) {
      const splits = splitReceipt
        ? receiptLines.map(({ title, amount, category }) => ({ title, amount, category }))
        : undefined;
      delete value['category-pick'];
      if (type === 'expense' && value.currency !== 'USD') {
        const candidate = entrySchema.safeParse({
          ...value,
          type,
          category: splits?.[0]?.category || value.category,
          splits,
        });
        if (candidate.success) {
          let captured;
          try {
            captured = captureRates(candidate.data, settings);
          } catch {
            /* The normal save path reports invalid rates. */
          }
          const offer = captured && expensePayment(captured, data.entries).offer;
          const confirmed = confirmPayment.current;
          if (offer && !confirmed) {
            setPayment({ ...offer, currency: value.currency });
            return;
          }
          if (confirmed && payment)
            value.pay_from_usd = { debit: payment.debit, rate: payment.rate };
        }
      }
      return addEntry({
        ...value,
        type,
        ...(splits ? { splits, category: splits[0]?.category || 'Other' } : {}),
        save_as_item: type === 'expense' && saveItem && !splits,
      });
    }
    if (type === 'task')
      return add('tasks', {
        ...value,
        reminder: value.reminder || null,
        scheduled_time: value.scheduled_time || null,
        subtasks: (value.subtasks || '')
          .split('\n')
          .map((task) => task.trim())
          .filter(Boolean),
      });
    const table = { item: 'items', budget: 'budgets', subscription: 'subscriptions' }[type];
    return add(table, {
      ...value,
      ...(type === 'budget' ? { category: value.category || null } : {}),
      amount: Number(value.amount),
    });
  }
  return (
    <dialog
      className={
        review ? 'record-review-dialog' + (viewport ? ' record-review-keyboard' : '') : undefined
      }
      style={(review && viewport) || undefined}
      dir={language === 'ar' ? 'rtl' : 'ltr'}
      lang={language}
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="modal-heading">
        <div>
          <span className="eyebrow">{t('YOUR EVERYDAY, ORGANIZED')}</span>
          <div className="record-status-heading">
            <h2>{t(labels[type])}</h2>
            {type === 'expense' ? (
              <RecordStatus
                language={language}
                draftCount={draftOptions.drafts.length}
                onReview={(event) => toggleDrafts(true, event.currentTarget)}
              />
            ) : (
              review && <RecordStatus language={language} />
            )}
          </div>
        </div>
        <button
          className="icon-button"
          onClick={close}
          disabled={busy}
          aria-label={t('Close dialog')}
        >
          <X size={20} />
        </button>
      </div>
      <div className="entry-language-switch" role="group" aria-label="Form language">
        <button type="button" aria-pressed={language === 'en'} onClick={() => setLanguage('en')}>
          English
        </button>
        <button type="button" aria-pressed={language === 'ar'} onClick={() => setLanguage('ar')}>
          عربي
        </button>
      </div>
      {!showDrafts && <CreationGuide key={type} kind={type} language={language} />}
      {showDrafts && (
        <div className="receipt-scan-panel">
          <button
            ref={draftBack}
            type="button"
            className="secondary"
            onClick={() => toggleDrafts(false)}
          >
            {workspaceText(language)('Back')}
          </button>
          <ReceiptDraftList
            {...draftOptions}
            language={language}
            onReceipt={(draft) => {
              setShowDrafts(false);
              draftOptions.onReceipt(draft);
            }}
          />
        </div>
      )}
      {!showDrafts && type === 'expense' && !initial.receipt && scan && (
        <div className="expense-scan">
          <button
            type="button"
            className="secondary"
            aria-expanded={showScan}
            onClick={() => guardAI() && setShowScan((value) => !value)}
          >
            <Camera size={16} aria-hidden="true" />
            {workspaceText(language)('Scan receipt')}
            <ProBadge />
          </button>
          {showScan && scan(language)}
        </div>
      )}
      <form
        hidden={showDrafts}
        onSubmit={submitEntry}
        onChange={() => {
          if (payment) setPayment(null);
        }}
      >
        {type === 'expense' &&
          data.entries.every((entry) => entry.voided_on || entry.type === 'opening') && (
            <div className="form-hint">
              <p>
                {t(
                  'Record what you have first, like salary or cash in hand, so Yawmeh knows what you can spend.'
                )}
              </p>
              <button type="button" className="secondary" disabled={busy} onClick={onIncome}>
                {t('Add income')}
              </button>
            </div>
          )}
        {type === 'renew' ? (
          <>
            <div className="info-note">
              {language === 'ar' ? (
                <>
                  {initial.title}: المبلغ المخطّط {money(cents(initial.amount))} USD. سجّل المبلغ
                  الفعلي تحت. التجديد بينتقل من{' '}
                  <bdi>{friendlyDate(initial.renewal, current, language)}</bdi> إلى{' '}
                  <bdi>
                    {friendlyDate(nextRenewal(initial.renewal, initial.cycle), current, language)}
                  </bdi>
                  .
                </>
              ) : (
                <>
                  {initial.title} is planned at {money(cents(initial.amount))} USD. Enter the actual
                  payment below. This advances renewal from{' '}
                  {friendlyDate(initial.renewal, current, language)} to{' '}
                  {friendlyDate(nextRenewal(initial.renewal, initial.cycle), current, language)}.
                </>
              )}
            </div>
            <CurrencyFields
              language={language}
              settings={settings}
              currency={entryCurrency}
              setCurrency={setEntryCurrency}
            />
            <Field
              key={entryCurrency}
              label={t(`Amount paid (${entryCurrency})`)}
              name="amount"
              type="number"
              min="0.01"
              step="0.01"
              max="999999999"
              defaultValue={entryCurrency === 'USD' ? initial.amount : ''}
              required
            />
          </>
        ) : type === 'taskCategory' ? (
          <>
            <p className="category-edit-title">{initial.title}</p>
            <TaskCategoryField
              language={language}
              categories={taskCategories}
              value={taskCategory(initial)}
            />
          </>
        ) : (
          <>
            {' '}
            {type === 'expense' && (
              <CurrencyFields
                language={language}
                expense={type === 'expense'}
                settings={settings}
                currency={entryCurrency}
                setCurrency={setEntryCurrency}
                compact
                requireChoice={!!initial.receipt}
                afterAmount={dateField}
                amountField={
                  <Field
                    label={t(entryCurrency ? `Amount (${entryCurrency})` : 'Amount')}
                    name="amount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    max="999999999"
                    defaultValue={initial.amount || ''}
                    onInput={
                      initial.receipt
                        ? (event) => setReceiptTotal(event.currentTarget.value)
                        : undefined
                    }
                    required
                    autoFocus
                  />
                }
              />
            )}
            {!financial && titleField}
            {type === 'task' && (
              <Field
                language={language}
                label={t('Due date')}
                name="due"
                type="date"
                defaultValue={initial.due || current}
                required
              />
            )}
            {initial.receipt && (
              <p className="info-note">
                {language === 'ar'
                  ? 'راجع اسم المحل والمبلغ والعملة من الإيصال قبل الحفظ.'
                  : 'Check the shop, total, and currency against the receipt before saving.'}
                {!initial.currency && initial.receipt.currency && (
                  <> ({initial.receipt.currency})</>
                )}
              </p>
            )}
            {type === 'income' ? (
              <IncomeAllocation
                dateField={dateField}
                initialAmount={initial.amount}
                showExample={initial.firstIncome}
                currency={entryCurrency}
                language={language}
                catalog={currencyCatalog(settings)}
              />
            ) : type === 'withdrawal' ? (
              <WithdrawalAmount
                dateField={dateField}
                initialAmount={initial.amount}
                currency={entryCurrency}
                language={language}
                data={data}
                current={current}
              />
            ) : (
              !['task', 'expense'].includes(type) && (
                <Field
                  label={t(
                    type === 'budget'
                      ? 'Spending limit (USD)'
                      : financial
                        ? `Amount (${entryCurrency})`
                        : 'Amount (USD)'
                  )}
                  name="amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  max="999999999"
                  defaultValue={initial.amount || ''}
                  required
                />
              )
            )}
            {type === 'opening' && dateField}
            {financial && titleField}
            {type === 'expense' && !splitReceipt && (
              <>
                <ExpenseCategoryPick
                  language={language}
                  entries={data.entries}
                  categories={categoriesUsed}
                  value={initial.category === 'Other' ? '' : initial.category}
                />
                <section>
                  <label className="companion-motion-option">
                    <input
                      type="checkbox"
                      checked={saveItem}
                      onChange={(event) => setSaveItem(event.target.checked)}
                    />
                    {language === 'ar' ? 'احفظ للمرّة الجاية' : 'Save for next time'}
                  </label>
                  {saveItem && (
                    <div className="info-note form-guide-steps">
                      <GuideAvatar />
                      <p>
                        {language === 'ar'
                          ? `أنا ${companionName(look, language)}. العنصر بيحفظ الاسم والفئة والسعر المعتاد. المرّة الجاية كبس «سجّل الشراء» من «اليوم» أو «المال ← العناصر».`
                          : `I’m ${companionName(look, language)}. An item remembers the name, category, and usual price. Next time, log it with one tap from Today or Money → Items.`}
                      </p>
                    </div>
                  )}
                  {saveItem && entryCurrency !== 'USD' && (
                    <Field
                      name="item_price_usd"
                      label={
                        language === 'ar' ? 'سعر العنصر المعتاد (USD)' : 'Usual item price (USD)'
                      }
                      type="number"
                      min="0.01"
                      max="999999999"
                      step="0.01"
                      required
                    />
                  )}
                </section>
              </>
            )}
            {financial && type !== 'expense' && (
              <CurrencyFields
                language={language}
                settings={settings}
                currency={entryCurrency}
                setCurrency={setEntryCurrency}
              />
            )}
            {initial.receipt && (
              <ReceiptSplits
                language={language}
                receipt={initial.receipt}
                autoShared={preparedReceipt.autoShared}
                lines={receiptLines}
                setLines={setReceiptLines}
                enabled={splitReceipt}
                onEnable={setSplitReceipt}
                total={receiptTotal}
                currency={entryCurrency}
                settings={settings}
                categories={categoriesUsed}
                busy={busy}
              />
            )}
            {type === 'income' && (
              <label className="field">
                <span>{t('Category')}</span>
                <select
                  name="category"
                  defaultValue={
                    ['Salary', 'Freelance', 'Gift', 'Other'].includes(initial.category)
                      ? initial.category
                      : 'Salary'
                  }
                >
                  {['Salary', 'Freelance', 'Gift', 'Other'].map((category) => (
                    <option key={category} value={category}>
                      {workspaceText(language)(category)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {['item', 'subscription'].includes(type) && (
              <label className="field">
                <span>{t('Category')}</span>
                <select name="category" defaultValue={initial.category || 'Other'}>
                  {categoryOptions.map((c) => (
                    <option key={c} value={c}>
                      {t(c)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {type === 'budget' && (
              <label className="field">
                <span>{workspaceText(language)('Budget category')}</span>
                <select name="category" defaultValue="">
                  <option value="">{workspaceText(language)('All categories')}</option>
                  {[...new Set([...moneyCategories, ...categoriesUsed])].map((category) => (
                    <option key={category} value={category}>
                      {workspaceText(language)(category)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {type === 'budget' && (
              <div className="field-pair">
                <Field
                  language={language}
                  label={t('Start date')}
                  name="start"
                  type="date"
                  defaultValue={initial.start || current}
                  required
                />
                <Field
                  language={language}
                  label={t('End date')}
                  name="end"
                  type="date"
                  min={initial.start || current}
                  defaultValue={initial.end || current}
                  required
                />
              </div>
            )}
            {type === 'subscription' && (
              <div className="field-pair">
                <label className="field">
                  <span>{t('Renewal cycle')}</span>
                  <select name="cycle">
                    <option value="monthly">{t('Monthly')}</option>
                    <option value="weekly">{t('Weekly')}</option>
                    <option value="yearly">{t('Yearly')}</option>
                  </select>
                </label>
                <Field
                  language={language}
                  label="Next renewal"
                  name="renewal"
                  type="date"
                  defaultValue={initial.renewal || current}
                  required
                />
              </div>
            )}
            {type === 'task' && (
              <>
                <details>
                  <summary>{t('More options: time, repeat, subtasks and reminders')}</summary>
                  <Field
                    label={t('Time estimate (minutes)')}
                    name="estimate_minutes"
                    type="number"
                    min="0"
                    max="1440"
                    step="1"
                    defaultValue="0"
                  />
                  <HelpNote language={language}>
                    {help(
                      'For example: 15 for a quick task, 60 for one hour. 0 means unestimated.'
                    )}
                  </HelpNote>
                  <TaskCategoryField
                    language={language}
                    categories={taskCategories}
                    value={initial.category || 'Personal'}
                  />
                  <div className="field-pair">
                    <Field
                      label={t('Start time (optional)')}
                      name="scheduled_time"
                      type="time"
                      defaultValue={initial.scheduled_time || ''}
                    />
                    <label className="field">
                      <span>{t('Priority')}</span>
                      <select name="priority" defaultValue="medium">
                        <option value="low">{t('Low')}</option>
                        <option value="medium">{t('Medium')}</option>
                        <option value="high">{t('High')}</option>
                      </select>
                    </label>
                  </div>
                  <label className="field">
                    <span>{t('Repeat')}</span>
                    <select name="recurrence" defaultValue="none">
                      <option value="none">{t('Does not repeat')}</option>
                      <option value="daily">{t('Every day')}</option>
                      <option value="weekly">{t('Every week')}</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>{t('Subtasks (optional, one per line)')}</span>
                    <textarea
                      name="subtasks"
                      rows={3}
                      maxLength={4800}
                      placeholder={t('Research ideas\nMake a first draft\nReview and finish')}
                    />
                  </label>
                  <HelpNote language={language}>
                    {help(
                      'Up to 30 small steps. Repeating tasks get a fresh checklist after completion.'
                    )}
                  </HelpNote>
                  <Field
                    language={language}
                    label={t('Email reminder date (optional)')}
                    name="reminder"
                    type="date"
                  />
                  <HelpNote language={language}>
                    {help(
                      'Requires your email and SMTP setup. Reminders are sent on the selected day.'
                    )}
                  </HelpNote>
                </details>
              </>
            )}
            {type === 'withdrawal' ? (
              <label className="field">
                <span>{t('Reason (required)')}</span>
                <textarea name="note" required maxLength={2000} rows={3} />
              </label>
            ) : (
              (financial || type === 'task') && (
                <details className="entry-extra">
                  <summary>{t('Notes (optional)')}</summary>
                  <label className="field">
                    <span>{t('Notes (optional)')}</span>
                    <textarea name="note" maxLength={2000} rows={3} />
                  </label>
                </details>
              )
            )}
            {type === 'withdrawal' && (
              <HelpNote language={language}>
                {help(
                  'Savings are checked in the selected currency. This moves money to spending; log the purchase separately.'
                )}
              </HelpNote>
            )}
          </>
        )}
        {payment && (
          <p className="info-note" role="status">
            {t(
              'This currency does not have enough spending money. The original amount will stay on the expense.'
            )}{' '}
            <bdi>{`1 USD = ${payment.rate.toLocaleString(language === 'ar' ? 'ar-LB' : 'en-US', { maximumFractionDigits: 6 })} ${payment.currency}`}</bdi>
          </p>
        )}
        {error && (
          <div className="error" role="alert">
            {t(error)}
          </div>
        )}
        <div className="modal-footer">
          <button type="button" className="secondary" onClick={close} disabled={busy}>
            {t('Cancel')}
          </button>
          {payment ? (
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={(event) => {
                confirmPayment.current = true;
                try {
                  event.currentTarget.form.requestSubmit();
                } finally {
                  confirmPayment.current = false;
                }
              }}
            >
              {t('Pay from USD')} · <bdi>{formatMoney(payment.debit)}</bdi>
            </button>
          ) : (
            <button className="primary" disabled={busy}>
              {t(
                busy
                  ? 'Saving…'
                  : type === 'renew'
                    ? 'Record payment'
                    : 'Save ' +
                      (financial ? 'transaction' : type === 'taskCategory' ? 'category' : type)
              )}
              <Check size={15} />
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}

const money = formatMoney;
const categories = moneyCategories;
