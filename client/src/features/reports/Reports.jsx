import { FriendlyDateInput } from '../../components/FriendlyDateInput.jsx';
import { friendlyDate, friendlyDateRange } from '../../lib/friendly-date.js';
import { PeriodChart, ReportValueChart as ValueChart } from '../../components/FinanceCharts.jsx';
import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Plus } from 'lucide-react';
import { Empty } from '../../components/ui.jsx';
import { MoneyPeriodSummary, moneyPeriodHeading } from '../../components/MoneyPeriodSummary.jsx';
import { workspaceText } from '../../lib/workspace-text.js';
import { currencyCatalog, currencyLabel, formatMoney } from '../../../../shared/currency.js';
import {
  buildWorkspaceReport,
  moneyStatement,
  moneyStatementCsv,
  reportPreset,
  reportsFor,
  validReportRange,
  workspaceReportCsv,
  workspaceOverview,
} from '../../../../shared/workspace-reports.js';
import { daysUntil } from '../../../../shared/domain.js';
import { RequestReportNarrative } from '../../components/ReportNarrative.jsx';
import './reports.css';

const presets = [
  ['today', 'Today'],
  ['week', 'Week to date'],
  ['month', 'Month to date'],
  ['last-month', 'Last month'],
  ['quarter', 'Quarter to date'],
  ['year', 'Year to date'],
  ['next-30', 'Next 30 days'],
  ['custom', 'Custom dates'],
];
const overviewPresets = [
  ['today', 'Today'],
  ['week', 'This week'],
  ['month', 'This month'],
  ['last-month', 'Last month'],
  ['year', 'This year'],
  ['date', 'Specific date'],
  ['custom', 'Custom dates'],
];
const convertedReports = ['comparison', 'cash-flow', 'income', 'expenses', 'transactions'];
const pageSize = 25;
const reportCounts = new Intl.NumberFormat('en-US');
const reportPercent = new Intl.NumberFormat('en-US', {
  style: 'percent',
  maximumFractionDigits: 1,
});

function useCsvExport(t, onExport) {
  const [emptyExport, setEmptyExport] = useState('');
  async function save({ filename, count, csv, success }) {
    setEmptyExport(count ? '' : filename);
    if (!count) return;
    const file = new File(['\uFEFF', csv()], filename, { type: 'text/csv;charset=utf-8' });
    const share = { files: [file] };
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    let shared = false;
    if (standalone && typeof navigator.share === 'function') {
      try {
        if (navigator.canShare?.(share)) {
          await navigator.share(share);
          shared = true;
        }
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    if (!shared) {
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    const noun = count === 1 ? '{count} record' : '{count} records';
    onExport(t(success, { records: t(noun, { count }), filename }));
  }
  function emptyNote(filename, count) {
    return emptyExport === filename && !count ? (
      <p className="report-note" role="status">
        {t('Nothing to export for this period. Try a wider date range.')}
      </p>
    ) : null;
  }
  return { save, emptyNote };
}

const dateColumns = new Set([
  'Date',
  'Starts',
  'Ends',
  'Target date',
  'Estimated finish',
  'Next renewal',
  'Due date',
  'Completed on',
  'Reversed on',
  'Original date',
]);

function ReportTable({ report, title, catalog, onAddItem, onAddRecord, language, busy }) {
  const t = workspaceText(language);
  const [page, setPage] = useState(0);
  const count = report.rows.length,
    lastPage = Math.max(0, Math.ceil(count / pageSize) - 1);
  const currentPage = Math.min(page, lastPage),
    offset = currentPage * pageSize;
  if (!count)
    return (
      <Empty text={t('No records match this report.')}>
        <button type="button" className="primary" disabled={busy} onClick={onAddRecord}>
          {t('Add a record')}
        </button>
      </Empty>
    );
  return (
    <>
      <div className="report-table-wrap" role="region" aria-label={title + ' table'} tabIndex={0}>
        <table className="report-table">
          <thead>
            <tr>
              {report.columns.map((column) => (
                <th
                  key={column.label}
                  scope="col"
                  className={column.currency || column.native ? 'report-number' : undefined}
                >
                  {column.label}
                  {column.currency && <small>{column.currency}</small>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.rows.slice(offset, offset + pageSize).map((row, index) => (
              <tr key={offset + index}>
                {row.map((value, i) => {
                  const column = report.columns[i],
                    code =
                      column.currency ||
                      (column.native ? row[column.native === true ? 0 : column.native] : null);
                  const displayed =
                    value == null
                      ? '—'
                      : code
                        ? formatMoney(value, code, catalog)
                        : dateColumns.has(column.label) &&
                            typeof value === 'string' &&
                            /^\d{4}-\d{2}-\d{2}$/.test(value)
                          ? friendlyDate(value, undefined, language)
                          : column.label === 'Month' &&
                              typeof value === 'string' &&
                              /^\d{4}-\d{2}$/.test(value)
                            ? new Intl.DateTimeFormat(language === 'ar' ? 'ar-LB' : 'en-GB', {
                                month: 'short',
                                year: 'numeric',
                                timeZone: 'UTC',
                              }).format(new Date(value + '-01T12:00:00Z'))
                            : value;
                  return i === 0 ? (
                    <th key={column.label} scope="row">
                      {onAddItem ? (
                        <div className="report-category-action">
                          <span>{displayed}</span>
                          <button
                            type="button"
                            className="secondary"
                            disabled={busy}
                            aria-label={`Add item to ${value}`}
                            onClick={() => onAddItem(value)}
                          >
                            <Plus size={14} aria-hidden="true" />
                            Add item
                          </button>
                        </div>
                      ) : (
                        displayed
                      )}
                    </th>
                  ) : (
                    <td key={column.label} className={code ? 'report-number' : undefined}>
                      {displayed}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="report-pagination">
        <span aria-live="polite">
          {offset + 1}–{Math.min(offset + pageSize, count)} of {count} rows
        </span>
        {lastPage > 0 && (
          <div>
            <button
              type="button"
              className="secondary"
              disabled={currentPage === 0}
              onClick={() => setPage(currentPage - 1)}
              aria-label="Previous report page"
            >
              <ChevronLeft size={17} />
            </button>
            <button
              type="button"
              className="secondary"
              disabled={currentPage === lastPage}
              onClick={() => setPage(currentPage + 1)}
              aria-label="Next report page"
            >
              <ChevronRight size={17} />
            </button>
          </div>
        )}
      </div>
    </>
  );
}

const cashFlowSeries = [
  { key: 'income', name: 'Income', color: 'var(--income)' },
  { key: 'expenses', name: 'Expenses', color: 'var(--chart-expense)' },
];
function CashFlowChart({ report, currency, catalog, language }) {
  const rows = report.rows
    .slice(-12)
    .filter(([, income, expenses]) => Number.isFinite(income) && Number.isFinite(expenses));
  if (!rows.some(([, income, expenses]) => income > 0 || expenses > 0)) return null;
  const t = workspaceText(language);
  const [month, , spent, , saved] = rows.at(-1);
  return (
    <div className="money-period-chart-layout report-period-layout">
      <MoneyPeriodSummary
        heading={moneyPeriodHeading(t, language, month + '-01', null, currency)}
        rows={[
          {
            key: 'spent',
            label: t('Spent'),
            value: t(formatMoney(spent, currency, catalog)),
            color: cashFlowSeries[1].color,
          },
          { key: 'saved', label: t('Saved'), value: t(formatMoney(saved, currency, catalog)) },
        ]}
      />
      <figure className="report-chart">
        <figcaption>
          {t('Income and expenses · Latest 12 recorded months · In {currency}', { currency })}
        </figcaption>
        <div className="report-chart-key">
          <span>{t('Income')}</span>
          <span>{t('Expenses')}</span>
        </div>
        <PeriodChart
          data={rows.map(([key, income, expenses]) => ({ key, income, expenses }))}
          series={cashFlowSeries.map((item) => ({ ...item, name: t(item.name) }))}
          format={(value) => formatMoney(value, currency, catalog)}
          label={t('Monthly income and expenses')}
          periodLabel={(key) => key.slice(5) + '/' + key.slice(2, 4)}
        />
      </figure>
    </div>
  );
}

function BudgetReportSummary({ report, language, catalog }) {
  const t = workspaceText(language);
  if (report.rows.length !== 1) return null;
  const [title, start, end, limit, spent, remaining] = report.rows[0];
  const display = (value) => t(formatMoney(value, 'USD', catalog));
  const over = remaining < 0;
  return (
    <div className="report-period-layout">
      <MoneyPeriodSummary
        heading={moneyPeriodHeading(t, language, start, end, 'USD')}
        rows={[
          { key: 'spent', label: t('Spent'), value: display(spent) },
          { key: 'limit', label: t('Limit'), value: display(limit) },
        ]}
        status={
          Number.isFinite(remaining)
            ? {
                over,
                label: t(over ? 'Over by' : 'Remaining'),
                value: display(Math.abs(remaining)),
              }
            : undefined
        }
      >
        <p className="report-period-budget-title">{title}</p>
      </MoneyPeriodSummary>
    </div>
  );
}
function ReportDetails({
  data,
  user,
  current,
  reports,
  initialRange,
  initialPreset,
  onExport,
  onAddItem,
  onAddRecord,
  language,
  busy,
}) {
  const t = workspaceText(language);
  const exporter = useCsvExport(t, onExport);
  const [selected, setSelected] = useState(reports[0]?.id);
  const [preset, setPreset] = useState(initialPreset);
  const [range, setRange] = useState(initialRange);
  const [preferredCurrency, setCurrency] = useState(data.settings?.home_currency || 'USD');
  const definition = reports.find((report) => report.id === selected) || reports[0];
  const allDates = definition?.id === 'subscriptions' || definition?.id === 'items';
  const catalog = useMemo(() => currencyCatalog(data.settings), [data.settings]);
  const currency = catalog.some((item) => item.code === preferredCurrency)
    ? preferredCurrency
    : 'USD';
  const { start, end } = allDates ? { start: current, end: current } : range;
  const goodRange = validReportRange(start, end);
  const report = useMemo(
    () =>
      definition && goodRange
        ? buildWorkspaceReport(definition.id, data, user, {
            start,
            end,
            current,
            currency,
            noteText: t,
            noteDate: (date) =>
              date === current ? t('today') : friendlyDate(date, current, language),
            noteRange: (from, to) => friendlyDateRange(from, to, current, language),
          })
        : null,
    [definition, goodRange, data, user, start, end, current, currency, language]
  );
  if (!definition) return null;
  const recordCount = report?.recordCount ?? report?.rows.length;
  const filename =
    'yawmeh-' + definition.id + '-' + (allDates ? 'all-dates' : start + '_to_' + end) + '.csv';
  function changePreset(value) {
    setPreset(value);
    if (value !== 'custom') setRange(reportPreset(value, current));
  }
  function changeDate(field, value) {
    setPreset('custom');
    setRange((old) => ({ ...old, [field]: value }));
  }
  function chooseReport(id) {
    setSelected(id);
    if (id === 'renewals' && range.end <= current) changePreset('next-30');
  }
  return (
    <div className="report-detail-body">
      <label className="field">
        <span>{t('Detailed report')}</span>
        <select
          aria-label={t('Detailed report')}
          value={definition.id}
          onChange={(event) => chooseReport(event.target.value)}
        >
          {reports.map((item) => (
            <option key={item.id} value={item.id}>
              {t(item.title)}
            </option>
          ))}
        </select>
      </label>
      <section className="card report-card" aria-labelledby="report-title">
        <header className="report-heading">
          <div>
            <h2 id="report-title">{t(definition.title)}</h2>
            <p>{t(definition.description)}</p>
          </div>
          <button
            type="button"
            className="secondary"
            disabled={!report}
            onClick={() =>
              exporter.save({
                filename,
                count: recordCount,
                csv: () => workspaceReportCsv(report),
                success: 'Report saved · {records} · {filename}',
              })
            }
          >
            <Download size={16} />
            {t('Export CSV')}
          </button>
        </header>
        {exporter.emptyNote(filename, recordCount)}
        {!allDates && (
          <div className="report-filters">
            <label className="field">
              <span>{t('Period')}</span>
              <select
                aria-label={t('Period')}
                value={preset}
                onChange={(event) => changePreset(event.target.value)}
              >
                {presets.map(([id, label]) => (
                  <option value={id} key={id}>
                    {t(label)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{t('Start date')}</span>
              <FriendlyDateInput
                language={language}
                value={start}
                max={end}
                onChange={(event) => changeDate('start', event.target.value)}
              />
            </label>
            <label className="field">
              <span>{t('End date')}</span>
              <FriendlyDateInput
                language={language}
                value={end}
                min={start}
                onChange={(event) => changeDate('end', event.target.value)}
              />
            </label>
            {convertedReports.includes(definition.id) && (
              <label className="field">
                <span>{t('Report currency')}</span>
                <select
                  aria-label={t('Report currency')}
                  value={currency}
                  onChange={(event) => setCurrency(event.target.value)}
                >
                  {catalog.map((item) => (
                    <option key={item.code} value={item.code}>
                      {currencyLabel(item)}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}
        {!report ? (
          <p className="report-note" role="alert">
            Choose an ordered date range of up to 3,660 days.
          </p>
        ) : (
          <>
            {report.note && (
              <p className="report-note">
                {t(report.note)}
                {report.spendingComparison && (
                  <>
                    {' '}
                    {t(
                      {
                        none: 'No spending recorded yet',
                        same: 'Spending was the same as the previous period.',
                        more: 'Spending was higher than the previous period.',
                        less: 'Spending was lower than the previous period.',
                        unavailable: 'Spending comparison unavailable (missing historical rate).',
                      }[report.spendingComparison]
                    )}
                  </>
                )}
              </p>
            )}
            {definition.id === 'cash-flow' && (
              <CashFlowChart
                report={report}
                currency={currency}
                catalog={catalog}
                language={language}
              />
            )}
            {definition.id === 'budgets' && (
              <BudgetReportSummary report={report} language={language} catalog={catalog} />
            )}
            <ReportTable
              key={[definition.id, start, end, currency].join('|')}
              report={report}
              title={definition.title}
              catalog={catalog}
              language={language}
              onAddRecord={() => onAddRecord(definition.area, definition.id)}
              onAddItem={definition.id === 'expenses' ? onAddItem : undefined}
              busy={busy}
            />
          </>
        )}
      </section>
    </div>
  );
}

function summarizeReport(area, overview, display, topCategory, t) {
  if (area === 'tasks')
    return {
      summary: t(
        'Completed in this period: {completed}. Still open and due in this period: {open}, including {overdue} overdue.',
        {
          completed: reportCounts.format(overview.completed),
          open: reportCounts.format(overview.open),
          overdue: reportCounts.format(overview.overdue),
        }
      ),
      recommendation: overview.overdue
        ? 'Review one overdue task and decide whether to finish it or move it to a realistic date.'
        : overview.open
          ? 'Pick one open task to tackle next and give it a realistic time estimate.'
          : 'Review what helped you finish your tasks and repeat it in your next plan.',
    };
  const { expenses, net } = overview;
  const difference = !Number.isFinite(net)
    ? t('No rate saved for a record. Open History to see the original amount.')
    : net > 0
      ? t('Income was {amount} higher than spending.', { amount: display(net) })
      : net < 0
        ? t('Spending was {amount} higher than income.', { amount: display(-net) })
        : t('Income and spending were equal.');
  const largest = topCategory
    ? ' ' +
      t('{category} was your largest spending category at {amount} ({share} of spending).', {
        category: t(topCategory[0]),
        amount: display(topCategory[2]),
        share: reportPercent.format(topCategory[2] / expenses),
      })
    : '';
  return {
    summary: difference + largest,
    recommendation: topCategory
      ? `Review your ${topCategory[0]} purchases and pick one optional cost to reduce next period.`
      : !Number.isFinite(net)
        ? 'Check the original amounts in Balances by currency before setting a spending target.'
        : 'Keep recording expenses as they happen so your next report shows where your money went.',
  };
}

function ReportReviewChart({ title, series, display, scale, money = true }) {
  const rows = series.map(([name, value, tone]) => ({ name, value, color: 'var(--' + tone + ')' }));
  return (
    <figure className="report-chart report-review-chart" aria-label={title + ' chart'}>
      <figcaption>{title}</figcaption>
      <ValueChart
        data={rows}
        label={money ? 'Amount' : 'Tasks'}
        format={display}
        axis={money ? undefined : reportCounts.format}
        countAxis={!money}
        scale={scale}
      />
      <dl>
        {series.map(([name, value]) => (
          <div key={name} className="report-review-value">
            <dt>{name}</dt>
            <dd>{display(value)}</dd>
          </div>
        ))}
      </dl>
    </figure>
  );
}
function SpendingCategories({ categories, total, display, language }) {
  const t = workspaceText(language);
  const percent = new Intl.NumberFormat(language === 'ar' ? 'ar-LB' : 'en', {
    style: 'percent',
    maximumFractionDigits: 1,
  });
  const top = categories
    .filter(([name]) => name !== 'Other')
    .slice(0, 6)
    .map(([name, , amount]) => [name, amount]);
  const remaining = total - top.reduce((sum, [, amount]) => sum + amount, 0);
  const rows = remaining ? [...top, ['Other', remaining]] : top;
  return (
    <section
      className="report-spending-categories"
      aria-labelledby="report-spending-categories-title"
    >
      <h3 id="report-spending-categories-title">{t('Spending by category')}</h3>
      <dl>
        {rows.map(([name, amount]) => (
          <div key={name}>
            <dt dir="auto">{t(name)}</dt>
            <dd>
              <bdi>{display(amount)}</bdi>
              <bdi className="report-category-share">{percent.format(amount / total)}</bdi>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function StatementTable({ table, label, display, language, t }) {
  const { columns, rows, footer } = table;
  return (
    <div className="statement-table-wrap" role="region" aria-label={label} tabIndex={0}>
      <table className="statement-table" aria-label={label}>
        <thead>
          <tr>
            {columns.map(({ label: columnLabel, currency }) => (
              <th
                key={columnLabel}
                scope="col"
                className={currency ? 'statement-number' : undefined}
              >
                {t(columnLabel)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              {row.map((value, i) => {
                const column = columns[i];
                return (
                  <td
                    key={column.label}
                    className={column.currency ? 'statement-number' : undefined}
                  >
                    {column.currency ? (
                      <bdi>{display(value)}</bdi>
                    ) : column.label === 'Date' ? (
                      <time dateTime={value}>{friendlyDate(value, undefined, language)}</time>
                    ) : (
                      <bdi>{value || '—'}</bdi>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        {footer && (
          <tfoot>
            <tr>
              <th scope="row" colSpan={2}>
                {t(footer[0])}
              </th>
              {footer.slice(2).map((value, index) => (
                <td key={index} className="statement-number">
                  <bdi>{display(value)}</bdi>
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

function StatementList({ section, category, display, language, t }) {
  const { rows, footer } = section;
  return (
    <>
      <ul className="statement-list" aria-label={t(section.title)}>
        {rows.map(([date, name, amount, saved], index) => (
          <li key={index}>
            <div className="statement-list-line">
              <strong dir="auto">{name || '—'}</strong>
              <bdi className="statement-number" dir="ltr">
                {display(amount)}
              </bdi>
            </div>
            <div className="statement-list-meta">
              <time dateTime={date}>{friendlyDate(date, undefined, language)}</time>
              {category && (
                <span>
                  · <bdi>{t(category)}</bdi>
                </span>
              )}
              {saved !== undefined && (
                <span>
                  · {t('Put in')} <bdi dir="ltr">{display(saved)}</bdi>
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>
      <div className="statement-list-total">
        <div className="statement-list-line">
          <strong>{t(footer[0])}</strong>
          <bdi className="statement-number" dir="ltr">
            {display(footer[2])}
          </bdi>
        </div>
        {footer[3] !== undefined && (
          <div className="statement-list-meta">
            {t('Put in')} <bdi dir="ltr">{display(footer[3])}</bdi>
          </div>
        )}
      </div>
    </>
  );
}

function Statement({ statement, display, language, isPhone }) {
  const t = workspaceText(language);
  const money = (value) => t(display(value));
  const [compact, setCompact] = useState(() => matchMedia('(width < 600px)').matches);
  useEffect(() => {
    const query = matchMedia('(width < 600px)');
    const update = () => setCompact(query.matches);
    query.addEventListener('change', update);
    update();
    return () => query.removeEventListener('change', update);
  }, []);
  const { summary, totals, income, spending, withdrawals, savings } = statement;
  const table = (part, category) =>
    compact ? (
      <StatementList section={part} category={category} display={money} language={language} t={t} />
    ) : (
      <StatementTable
        table={part}
        label={t(part.title)}
        display={money}
        language={language}
        t={t}
      />
    );
  const section = (part) =>
    part.rows.length > 0 && (
      <section>
        <h4>{t(part.title)}</h4>
        {table(part)}
      </section>
    );
  const sentence = summary
    .map(([label, value]) =>
      t(label, { amount: language === 'ar' ? '\u2066' + money(value) + '\u2069' : money(value) })
    )
    .join(' ');
  return (
    <section className="money-statement" aria-labelledby="money-statement-title">
      <h3 id="money-statement-title">{t('Money statement')}</h3>
      {sentence && <p className="statement-summary">{sentence}</p>}
      {compact ? (
        <dl className="statement-totals-grid" aria-label={t('Statement totals')}>
          {['Income', 'Spent', 'Into savings', 'From savings', 'Left over'].map((label, index) => (
            <div key={label}>
              <dt>{t(label)}</dt>
              <dd>
                <bdi className="statement-number" dir="ltr">
                  {money(totals.rows[0][index])}
                </bdi>
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <StatementTable
          table={totals}
          label={t('Statement totals')}
          display={money}
          language={language}
          t={t}
        />
      )}
      {totals.rows[0].some((value) => !Number.isFinite(value)) && (
        <p className="statement-rate-note">
          {t(
            'Converted totals use each entry’s saved exchange rate. Totals with missing rates are unavailable.'
          )}
        </p>
      )}
      {section(income)}
      {spending.length > 0 && (
        <section className="statement-spending">
          <h4>{t('Spending by category')}</h4>
          {spending.map((category, index) => (
            <details key={category.title} open={!isPhone || index < 3}>
              <summary>
                <bdi>{t(category.title)}</bdi>
                <bdi className="statement-number" dir="ltr">
                  {money(category.footer[2])}
                </bdi>
              </summary>
              {table(category, category.title)}
            </details>
          ))}
          <div className="statement-spent-total">
            <strong>{t('Total spent')}</strong>
            <bdi className="statement-number" dir="ltr">
              {money(totals.rows[0][1])}
            </bdi>
          </div>
        </section>
      )}
      {section(withdrawals)}
      {section(savings)}
    </section>
  );
}

function reportChartSeries(area, overview) {
  return area === 'money'
    ? [
        ['Income', overview.income, 'income'],
        ['Spending', overview.expenses, 'expense'],
      ]
    : [
        ['Completed', overview.completed, 'success'],
        ['Open and on schedule', overview.open - overview.overdue, 'chart-2'],
        ['Overdue', overview.overdue, 'danger'],
      ];
}

function ReportSummary({ area, overview, display, expenseCategories, language }) {
  const t = workspaceText(language);
  const { summary, recommendation } = summarizeReport(
    area,
    overview,
    display,
    expenseCategories[0],
    t
  );
  const money = area === 'money';
  const series = reportChartSeries(area, overview);
  return (
    <div className="report-summary">
      <p className="report-summary-facts">{summary}</p>
      <ReportReviewChart
        title={t(money ? 'Income and spending' : 'Task status')}
        series={series.map(([name, value, tone]) => [t(name), value, tone])}
        display={money ? display : reportCounts.format}
        money={money}
      />
      <details className="report-breakdown">
        <summary>{t('Step-by-step review')}</summary>
        <div className="report-breakdown-body">
          <ol className="report-review-steps">
            {money ? (
              <>
                <li>
                  <strong>Add recorded income and expenses separately.</strong> The totals use
                  transactions in the selected dates through today. Currency conversions use the
                  rates saved with each transaction.
                </li>
                <li>
                  <strong>Subtract spending from income.</strong> This shows the difference for the
                  period. Savings transfers are excluded.
                </li>
              </>
            ) : (
              <>
                <li>
                  <strong>Count completions by finish date.</strong> A task counts if you finished
                  it during the selected period.
                </li>
                <li>
                  <strong>Count open tasks by due date.</strong> A task counts as overdue if it is
                  still open and its due date has passed.
                </li>
              </>
            )}
          </ol>
          {expenseCategories.length > 0 && (
            <ReportReviewChart
              title="Largest spending categories"
              scale={overview.expenses}
              series={expenseCategories
                .slice(0, 5)
                .map(([name, , total]) => [name, total, 'expense'])}
              display={(total) =>
                `${display(total)} · ${reportPercent.format(total / overview.expenses)}`
              }
            />
          )}
          <div className="report-next-step">
            <h3>How to improve</h3>
            <p>{recommendation}</p>
          </div>
        </div>
      </details>
    </div>
  );
}

export function Reports({
  data,
  user,
  current,
  reportAPI,
  onAddItem,
  onAddRecord,
  language,
  busy,
  selectedArea,
  isPhone,
  onExport,
  onOpenReportRecords,
}) {
  const t = workspaceText(language);
  const reports = reportsFor(user);
  const exporter = useCsvExport(t, onExport);
  const [preset, setPreset] = useState('month');
  const [range, setRange] = useState(() => reportPreset('month', current));
  const [detailsOpened, setDetailsOpened] = useState(false);
  const area = reports.some((report) => report.area === selectedArea)
    ? selectedArea
    : reports[0]?.area;
  if (!area) return null;
  const selectedRange =
    preset === 'custom' || preset === 'date' ? range : reportPreset(preset, current);
  const { start, end } = selectedRange;
  const catalog = currencyCatalog(data.settings);
  const currency = data.settings?.home_currency || 'USD';
  const overview = workspaceOverview(area, data, user, { start, end, current, currency });
  const statement =
    area === 'money' ? moneyStatement(data, user, { start, end, current, currency }) : null;
  const hasStatementRows =
    statement &&
    Boolean(
      statement.income.rows.length ||
      statement.spending.length ||
      statement.withdrawals.rows.length ||
      statement.savings.rows.length
    );
  const statementFilename = 'yawmeh-statement-' + start + '_to_' + end + '.csv';
  const expenseCategories =
    area === 'money' && Number.isFinite(overview?.expenses) && overview.expenses > 0
      ? buildWorkspaceReport('expenses', data, user, { start, end, current, currency }).rows.filter(
          ([, , total]) => total > 0
        )
      : [];
  const display = (value) => formatMoney(value, currency, catalog);
  const metrics = overview &&
    area === 'tasks' && [
      ['Completed', reportCounts.format(overview.completed)],
      ['Still open', reportCounts.format(overview.open)],
      ['Overdue', reportCounts.format(overview.overdue)],
    ];

  function insightEvidence(target) {
    if (target === 'budgets') {
      const date = end < current ? end : current;
      const budgets = buildWorkspaceReport('budgets', data, user, {
        start: date,
        end: date,
        current,
        currency,
      }).rows;
      const series = budgets
        .slice(0, 3)
        .flatMap(([name, , , limit, spent]) =>
          Number.isFinite(spent) && limit > 0 ? [[name, spent / limit, 'expense']] : []
        );
      if (series.length)
        return (
          <ReportReviewChart
            title={t('Budget usage')}
            series={series}
            scale={1}
            display={reportPercent.format}
          />
        );
    }
    if ((target === 'categories' || target === 'spending') && expenseCategories.length) {
      return (
        <ReportReviewChart
          title={t('Spending by category')}
          scale={overview.expenses}
          series={expenseCategories
            .slice(0, 5)
            .map(([name, , value]) => [t(name), value, 'expense'])}
          display={display}
        />
      );
    }
    const money = area === 'money';
    return (
      <ReportReviewChart
        title={t(money ? 'Income and spending' : 'Task status')}
        series={reportChartSeries(area, overview).map(([name, value, tone]) => [
          t(name),
          value,
          tone,
        ])}
        display={money ? display : reportCounts.format}
        money={money}
      />
    );
  }
  return (
    <div className="reports-workspace">
      <section className="card report-overview" aria-labelledby="report-overview-title">
        <div className="report-overview-header">
          <div>
            <h2 id="report-overview-title">
              {t(area === 'money' ? 'Money at a glance' : 'Tasks at a glance')}
            </h2>
            {overview && <p>{friendlyDateRange(start, end, current, language)}</p>}
          </div>
          <div className="report-overview-controls">
            <label className="field">
              <span>{t('Period')}</span>
              <select
                aria-label={t('Overview period')}
                value={preset}
                onChange={(event) => {
                  const next = event.target.value;
                  setPreset(next);
                  if (next === 'date') setRange(reportPreset('today', current));
                  if (next === 'custom' && overview) setRange(selectedRange);
                }}
              >
                {overviewPresets.map(([id, label]) => (
                  <option key={id} value={id}>
                    {t(label)}
                  </option>
                ))}
              </select>
            </label>
            {area === 'money' && (
              <button
                type="button"
                className="secondary"
                disabled={!statement}
                onClick={() =>
                  exporter.save({
                    filename: statementFilename,
                    count: statement.recordCount,
                    csv: () => moneyStatementCsv(statement, t),
                    success: 'Statement saved · {records} · {filename}',
                  })
                }
              >
                <Download size={16} aria-hidden="true" />
                {t('Export statement')}
              </button>
            )}
          </div>
        </div>
        {area === 'money' && exporter.emptyNote(statementFilename, statement?.recordCount)}
        {preset === 'date' && (
          <div className="report-filters">
            <label className="field">
              <span>{t('Report date')}</span>
              <FriendlyDateInput
                language={language}
                value={start}
                onChange={(event) =>
                  setRange({ start: event.target.value, end: event.target.value })
                }
              />
            </label>
          </div>
        )}
        {preset === 'custom' && (
          <div className="report-filters">
            <label className="field">
              <span>{t('Start date')}</span>
              <FriendlyDateInput
                language={language}
                value={start}
                max={end}
                onChange={(event) => setRange({ ...range, start: event.target.value })}
              />
            </label>
            <label className="field">
              <span>{t('End date')}</span>
              <FriendlyDateInput
                language={language}
                value={end}
                min={start}
                onChange={(event) => setRange({ ...range, end: event.target.value })}
              />
            </label>
          </div>
        )}
        {overview ? (
          <>
            {reportAPI && daysUntil(end, start) <= 365 && (
              <RequestReportNarrative
                key={[area, start, end, language].join('|')}
                api={reportAPI}
                request={{ reportArea: area, reportFormat: 'analysis', start, end }}
                language={language}
                account={user.id}
                evidence={insightEvidence}
                onOpenRecords={(target) =>
                  onOpenReportRecords(target === 'records' ? area : target)
                }
              />
            )}
            {hasStatementRows && (
              <Statement
                key={start + '|' + end}
                statement={statement}
                display={display}
                language={language}
                isPhone={isPhone}
              />
            )}
            {metrics && overview.hasActivity && (
              <dl className="report-metrics">
                {metrics.map(([label, value]) => (
                  <div key={label}>
                    <dt>{t(label)}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {expenseCategories.length > 0 && (
              <SpendingCategories
                categories={expenseCategories}
                total={overview.expenses}
                display={display}
                language={language}
              />
            )}
            {overview.hasActivity ? (
              <ReportSummary
                key={area}
                area={area}
                overview={overview}
                display={display}
                expenseCategories={expenseCategories}
                language={language}
              />
            ) : (
              !hasStatementRows && (
                <Empty
                  text={t(
                    area === 'money'
                      ? 'No income or expenses recorded for this period.'
                      : 'No task activity recorded for this period.'
                  )}
                >
                  <button
                    type="button"
                    className="primary"
                    disabled={busy}
                    onClick={() => onAddRecord(area)}
                  >
                    {t(area === 'money' ? 'Add transaction' : 'Add task')}
                  </button>
                </Empty>
              )
            )}
          </>
        ) : (
          <p className="report-note" role="alert">
            Choose an ordered date range of up to 3,660 days.
          </p>
        )}
      </section>
      <details
        className="card report-details"
        onToggle={(event) => {
          if (event.currentTarget.open) setDetailsOpened(true);
        }}
      >
        <summary data-tour="report-details">{t('View detailed reports and export')}</summary>
        {detailsOpened && (
          <ReportDetails
            key={[area, preset, start, end].join('|')}
            data={data}
            user={user}
            current={current}
            reports={reports.filter((report) => report.area === area)}
            onExport={onExport}
            initialRange={overview ? selectedRange : reportPreset('month', current)}
            initialPreset={overview ? (preset === 'date' ? 'custom' : preset) : 'month'}
            onAddItem={onAddItem}
            onAddRecord={onAddRecord}
            language={language}
            busy={busy}
          />
        )}
      </details>
    </div>
  );
}
