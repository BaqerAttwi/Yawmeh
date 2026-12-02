import React, { lazy } from 'react';
import { LazySection } from './ErrorBoundary.jsx';
import { recoverableImport } from '../lib/chunk-recovery.js';
import './finance-charts.css';

const PeriodView = lazy(() =>
  recoverableImport(() => import('./RechartsViews.jsx')).then((module) => ({
    default: module.PeriodChart,
  }))
);
const ValueView = lazy(() =>
  recoverableImport(() => import('./RechartsViews.jsx')).then((module) => ({
    default: module.ValueChart,
  }))
);

export const periodAxisWidth = 40;

export function PeriodChart(props) {
  return (
    <LazySection
      component="PeriodChart"
      fallback={
        <div
          className="finance-chart-skeleton"
          style={{ blockSize: props.height || 210 }}
          aria-hidden="true"
        />
      }
    >
      <PeriodView axisWidth={periodAxisWidth} {...props} />
    </LazySection>
  );
}

export function ReportValueChart(props) {
  return (
    <LazySection
      component="ReportValueChart"
      fallback={
        <div
          className="finance-chart-skeleton"
          style={{ blockSize: Math.max(100, props.data.length * 28 + 28) }}
          aria-hidden="true"
        />
      }
    >
      <ValueView {...props} />
    </LazySection>
  );
}

export function ValueChart({ data, format, label, scale }) {
  const rows = data.filter((item) => Number.isFinite(item.value));
  const minimum = Math.min(0, ...rows.map((row) => row.value));
  const maximum = Math.max(1, scale || 0, ...rows.map((row) => row.value));
  const span = maximum - minimum;
  return (
    <div className="finance-chart finance-light-values" role="group" aria-label={label}>
      {rows.map((row) => (
        <div className="finance-light-value" key={row.name}>
          <span title={row.name}>{row.name}</span>
          <div className="finance-light-track" aria-hidden="true">
            <i
              style={{
                insetInlineStart: ((Math.min(0, row.value) - minimum) / span) * 100 + '%',
                inlineSize: (Math.abs(row.value) / span) * 100 + '%',
                background: row.color,
              }}
            />
          </div>
          <bdi>{format(row.value)}</bdi>
        </div>
      ))}
    </div>
  );
}

export function RingChart({ value, total, name, color, format }) {
  const percent = total > 0 ? Math.max(0, Math.min(value / total, 1)) * 100 : 0;
  return (
    <div className="finance-ring" aria-hidden="true" data-interactive={Boolean(format)}>
      <svg className="finance-light-ring" viewBox="0 0 100 100">
        {format && (
          <title>
            {name}: {format(value)}
          </title>
        )}
        <circle cx="50" cy="50" r="43" stroke="var(--surface-2)" strokeWidth="8" fill="none" />
        <circle
          cx="50"
          cy="50"
          r="43"
          stroke={color}
          strokeWidth="8"
          fill="none"
          pathLength="100"
          strokeDasharray={`${percent} 100`}
          transform="rotate(-90 50 50)"
        />
      </svg>
    </div>
  );
}

export function LocalPeriodChart({
  data,
  series,
  format,
  label,
  axis,
  domain,
  height,
  onSelect,
  tooltipLabel,
  limitLabel,
}) {
  const peak = domain[1];
  const ticks = Array.from({ length: 5 }, (_, index) => (peak * (4 - index)) / 4);
  return (
    <div
      className="finance-chart finance-light-period"
      role="group"
      aria-label={label}
      style={{ height }}
    >
      <div className="finance-light-axis">
        {ticks.map((value) => (
          <small key={value}>{axis(value)}</small>
        ))}
      </div>
      <div className="finance-light-months">
        {data.map((month) => (
          <div key={month.key} className="finance-light-month" onClick={() => onSelect(month.key)}>
            {series.map(({ key, name, color }) => (
              <i
                key={key}
                title={`${tooltipLabel(month.key)} · ${name} ${format(month[key])}`}
                style={{
                  height: Math.max(0, ((month[key] ?? 0) / peak) * 100) + '%',
                  background: key === 'expenses' && month.over ? 'var(--chart-over-budget)' : color,
                }}
              />
            ))}
            {Number.isFinite(month.limit) && (
              <span
                style={{ insetBlockEnd: (month.limit / peak) * 100 + '%' }}
                title={`${limitLabel}: ${format(month.limit)}`}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
