import { workspaceText } from '../../lib/workspace-text.js';
import React, { useMemo, useState } from 'react';
import { CalendarDays, Plus } from 'lucide-react';
import { monthlyMoney } from '../../../../shared/monthly-money.js';
import { formatMoney } from '../../../../shared/currency.js';
import { LocalPeriodChart, PeriodChart, periodAxisWidth } from '../../components/FinanceCharts.jsx';
import { MoneyPeriodSummary } from '../../components/MoneyPeriodSummary.jsx';
import './monthly-money.css';

const shortMonth = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' });
const fullMonth = new Intl.DateTimeFormat('en', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const arabicMonth = new Intl.DateTimeFormat('ar', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
  numberingSystem: 'latn',
});
const compactMoney = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 1,
});
const date = (month) => new Date(month.start + 'T00:00:00Z');
const metrics = [
  ['expenses', 'Total spent'],
  ['savings', 'Saved from income'],
  ['limit', 'Monthly limit'],
];
const display = (value) =>
  value === null ? 'No limit' : Number.isFinite(value) ? formatMoney(value) : 'Unavailable';
const series = [
  { key: 'expenses', name: 'Total spent', color: 'var(--chart-expense)' },
  { key: 'savings', name: 'Saved from income', color: 'var(--savings)' },
];
const isOverBudget = (month) => Number.isFinite(month.limit) && month.expenses > month.limit;

export function MonthlyMoney({
  language,
  data,
  current,
  end,
  onSetLimit,
  onManage,
  showSummary = false,
}) {
  const t = workspaceText(language);
  const months = useMemo(
    () => monthlyMoney(data, current, end),
    [data.entries, data.budgets, current, end]
  );
  const [selected, setSelected] = useState(null);
  const month = months.find((item) => item.key === selected) || months.at(-1);
  const peak = Math.max(
    100,
    ...months.flatMap((item) => metrics.map(([key]) => item[key]).filter(Number.isFinite))
  );
  const unit = 10 ** Math.floor(Math.log10(peak));
  const ceiling = unit * [1, 2, 2.5, 5, 10].find((step) => step * unit >= peak);
  const chartData = months.map((item) => ({
    ...item,
    expenses: Number.isFinite(item.expenses) ? item.expenses : null,
    savings: Number.isFinite(item.savings) ? item.savings : null,
    over: isOverBudget(item),
  }));
  const select = (key) => {
    if (months.some((item) => item.key === key)) setSelected(key);
  };
  const monthName = fullMonth.format(date(month));
  const remaining = month.limit === null ? null : month.limit - month.expenses;
  const budgetUsed =
    month.limit > 0 && Number.isFinite(month.expenses) ? month.expenses / month.limit : null;
  const over = isOverBudget(month),
    anyOver = chartData.some((item) => item.over);
  const Chart = showSummary ? PeriodChart : LocalPeriodChart;
  const limitAction = month.budget ? (
    <button type="button" className="secondary" onClick={onManage}>
      {t('Manage budgets')}
    </button>
  ) : (
    <button
      type="button"
      className="primary"
      onClick={() =>
        onSetLimit({ title: monthName + ' spending limit', start: month.start, end: month.end })
      }
    >
      <Plus size={15} />
      {t('Set monthly limit')}
    </button>
  );
  const budgetProgress = budgetUsed !== null && (
    <div
      className="monthly-money-budget-use"
      data-over={over}
      data-near={budgetUsed >= 0.8 && !over}
    >
      <span className={over ? 'budget-over-label' : undefined}>
        {over
          ? t('{amount} over budget', { amount: formatMoney(-remaining) })
          : t('{percent}% of monthly budget spent', { percent: Math.round(budgetUsed * 100) })}
      </span>
      <progress
        className={over ? 'budget-over-progress' : undefined}
        aria-label={t('Monthly budget used')}
        value={Math.min(budgetUsed, 1)}
        max={1}
      />
    </div>
  );
  return (
    <section className="card monthly-money" aria-labelledby="monthly-money-title">
      <header className="monthly-money-header">
        <div>
          <h2 id="monthly-money-title">{t('Monthly money')}</h2>
          <p>
            {t('Expenses, savings and spending limits in USD')} ·{' '}
            {t('Other currencies converted at saved rates')}
          </p>
        </div>
        <div className="monthly-money-range">
          <CalendarDays size={17} aria-hidden="true" />
          {shortMonth.format(date(months[0]))}–{shortMonth.format(date(months.at(-1)))}
        </div>
      </header>
      <div className={showSummary ? 'monthly-money-dashboard-layout' : undefined}>
        {showSummary ? (
          <MoneyPeriodSummary
            heading={t('{month} · {currency}', {
              month: language === 'ar' ? arabicMonth.format(date(month)) : monthName,
              currency: 'USD',
            })}
            rows={[
              {
                key: 'spent',
                label: t('Spent'),
                value: t(display(month.expenses)),
                color: over ? 'var(--chart-over-budget)' : series[0].color,
              },
              {
                key: 'saved',
                label: t('Saved'),
                value: t(display(month.savings)),
                color: series[1].color,
              },
              {
                key: 'limit',
                label: t('Limit'),
                value: t(display(month.limit)),
                color: 'var(--budget-limit)',
              },
            ]}
            status={
              Number.isFinite(remaining)
                ? {
                    over,
                    label: t(over ? 'Over by' : 'Remaining'),
                    value: formatMoney(Math.abs(remaining)),
                  }
                : undefined
            }
            chartNote={
              anyOver && !over
                ? { color: 'var(--chart-over-budget)', label: t('Over budget') }
                : undefined
            }
          >
            {budgetProgress}
            {limitAction}
          </MoneyPeriodSummary>
        ) : (
          <>
            <div className="monthly-money-detail">
              <div className="monthly-money-detail-head">
                <div>
                  <h3>{monthName}</h3>
                  <div className="monthly-money-budget" aria-live="polite">
                    <strong className={remaining < 0 ? 'monthly-money-over' : undefined}>
                      <bdi>
                        {Number.isFinite(remaining)
                          ? formatMoney(Math.abs(remaining))
                          : t(display(remaining))}
                      </bdi>
                    </strong>
                    {Number.isFinite(remaining) && (
                      <span>{remaining < 0 ? t('Over the limit') : t('Left to spend')}</span>
                    )}
                  </div>
                </div>
                {limitAction}
              </div>
              <dl>
                {metrics.map(([key, label]) => (
                  <div
                    key={key}
                    className={
                      key === 'expenses' && isOverBudget(month) ? 'monthly-money-over' : undefined
                    }
                  >
                    <dt>{t(label)}</dt>
                    <dd>
                      <bdi>{t(display(month[key]))}</bdi>
                    </dd>
                  </div>
                ))}
              </dl>
              {budgetProgress}
            </div>
            <ul className="monthly-money-key" aria-label="Chart legend">
              {metrics.map(([key, label]) => (
                <li key={key}>
                  <span className={key} aria-hidden="true" />
                  {label}
                </li>
              ))}
              {anyOver && (
                <li>
                  <span className="over-budget" aria-hidden="true" />
                  Over budget
                </li>
              )}
            </ul>
          </>
        )}
        <div className="monthly-money-plot">
          <div
            className="monthly-money-highlight"
            aria-hidden="true"
            style={{ insetInlineStart: periodAxisWidth }}
          >
            <span style={{ gridColumn: months.indexOf(month) + 1 }} />
          </div>
          <Chart
            key={months.at(-1).key}
            data={chartData}
            series={series}
            format={display}
            axis={(value) => compactMoney.format(value / 100)}
            tooltipLabel={(key) => fullMonth.format(date({ start: key + '-01' }))}
            label="Monthly expenses, savings, and limits"
            limitLabel="Monthly limit"
            domain={[0, ceiling]}
            onSelect={select}
            externalLabels
            height={176}
            dismissTooltip={showSummary}
          />
          <div
            className="monthly-money-columns"
            style={{ paddingInlineStart: periodAxisWidth }}
            role="group"
            aria-label="Select a month"
          >
            {months.map((item) => (
              <button
                key={item.key}
                type="button"
                className="monthly-money-column"
                aria-pressed={item.key === month.key}
                onClick={() => select(item.key)}
                aria-label={`${fullMonth.format(date(item))}. Expenses ${display(item.expenses)}. Saved from income ${display(item.savings)}. Monthly limit ${display(item.limit)}.`}
              >
                <span className="monthly-money-month">{shortMonth.format(date(item))}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <details className="monthly-money-compare">
        <summary>{t('Compare monthly totals')}</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">{t('Month')}</th>
              {metrics.map(([key, label]) => (
                <th key={key} scope="col">
                  {t(label)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {months.map((item) => (
              <tr key={item.key}>
                <th scope="row">{shortMonth.format(date(item))}</th>
                {metrics.map(([key]) => (
                  <td
                    key={key}
                    className={
                      key === 'expenses' && isOverBudget(item) ? 'monthly-money-over' : undefined
                    }
                  >
                    <bdi>{t(display(item[key]))}</bdi>
                    {key === 'expenses' && isOverBudget(item) && <small>{t('Over budget')}</small>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <p className="monthly-money-note">
        {t(
          'The chart groups records by calendar month. Each limit uses the latest budget for that full month. Converted amounts use saved transaction rates.'
        )}
      </p>
    </section>
  );
}
