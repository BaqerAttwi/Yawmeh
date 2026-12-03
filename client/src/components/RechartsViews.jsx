import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Bar, CartesianGrid, ComposedChart, Line, Rectangle, XAxis, YAxis } from 'recharts';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from './Chart.jsx';

const grid = 'var(--border)';
const tick = { fill: 'var(--text-muted)', fontSize: 11 };
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
export const moneyAxis = (value) => compact.format(value / 100);
const media = () => window.matchMedia('(prefers-reduced-motion: reduce)');
function subscribeMotion(update) {
  const query = media();
  query.addEventListener('change', update);
  return () => query.removeEventListener('change', update);
}
function useChart() {
  const ref = useRef(null),
    [rtl, setRtl] = useState(false);
  const reduced = useSyncExternalStore(
    subscribeMotion,
    () => media().matches,
    () => true
  );
  useLayoutEffect(() => {
    const element = ref.current;
    const update = () => setRtl(getComputedStyle(element).direction === 'rtl');
    update();
    const observer = new MutationObserver(update);
    for (let node = element; node; node = node.parentElement)
      observer.observe(node, { attributes: true, attributeFilter: ['dir'] });
    return () => observer.disconnect();
  }, []);
  return {
    ref,
    rtl,
    motion: { isAnimationActive: !reduced, animationDuration: 480, animationEasing: 'ease-out' },
  };
}

function LimitMark({ cx, cy, value }) {
  if (!Number.isFinite(value) || !Number.isFinite(cx) || !Number.isFinite(cy)) return null;
  return (
    <line
      x1={cx - 12}
      x2={cx + 12}
      y1={cy}
      y2={cy}
      stroke="var(--budget-limit)"
      strokeWidth={2}
      strokeDasharray="4 3"
    />
  );
}

export function PeriodChart({
  data,
  series,
  format,
  axis = moneyAxis,
  periodLabel,
  tooltipLabel,
  limitLabel,
  onSelect,
  externalLabels = false,
  label,
  height = 210,
  domain,
  axisWidth = 40,
  dismissTooltip = false,
}) {
  const { ref, rtl, motion } = useChart();
  const [tooltipDismissed, setTooltipDismissed] = useState(false);
  useEffect(() => {
    if (!dismissTooltip) return;
    const dismiss = () => setTooltipDismissed(true);
    const outside = (event) => {
      if (!ref.current?.contains(event.target)) dismiss();
    };
    window.addEventListener('scroll', dismiss, true);
    document.addEventListener('pointerdown', outside, true);
    return () => {
      window.removeEventListener('scroll', dismiss, true);
      document.removeEventListener('pointerdown', outside, true);
    };
  }, [dismissTooltip, ref]);
  const resumeTooltip = () => setTooltipDismissed(false);
  const config = Object.fromEntries(
    series.map(({ key, name, color }) => [key, { label: name, color }])
  );
  if (limitLabel)
    config.limit = { label: limitLabel, color: 'var(--budget-limit)', indicator: 'dashed' };
  return (
    <ChartContainer
      config={config}
      containerRef={ref}
      className="finance-chart"
      style={{ height }}
      role="group"
      aria-label={label}
      data-rtl={rtl}
      onPointerDown={dismissTooltip ? resumeTooltip : undefined}
      onPointerMove={
        dismissTooltip
          ? (event) => {
              if (event.pointerType === 'mouse') resumeTooltip();
            }
          : undefined
      }
      onFocusCapture={dismissTooltip ? resumeTooltip : undefined}
    >
      <ComposedChart
        accessibilityLayer
        data={data}
        margin={{ top: 10, right: 0, left: 0, bottom: 3 }}
        barGap={3}
        maxBarSize={22}
        onClick={
          onSelect
            ? (state) => {
                if (state?.activeLabel !== undefined) onSelect(state.activeLabel);
              }
            : undefined
        }
      >
        <CartesianGrid vertical={false} stroke={grid} />
        <XAxis
          dataKey="key"
          reversed={rtl}
          tick={externalLabels ? false : tick}
          height={externalLabels ? 0 : 25}
          tickLine={false}
          axisLine={false}
          tickFormatter={periodLabel}
          interval={externalLabels ? 0 : 'preserveStartEnd'}
        />
        <YAxis
          orientation={rtl ? 'right' : 'left'}
          width={axisWidth}
          domain={domain || [0, 'auto']}
          allowDecimals
          tick={tick}
          tickLine={false}
          axisLine={false}
          tickFormatter={axis}
        />
        <ChartTooltip
          active={tooltipDismissed ? false : undefined}
          content={
            <ChartTooltipContent format={format} formatLabel={tooltipLabel || periodLabel} />
          }
          cursor={{ fill: 'var(--surface-2)', fillOpacity: 0.6 }}
          isAnimationActive={false}
          reverseDirection={{ x: rtl, y: false }}
        />
        {series.map(({ key, name, color }) => (
          <Bar
            key={key}
            dataKey={key}
            name={name}
            fill={color}
            shape={
              key === 'expenses'
                ? (props) => (
                    <Rectangle
                      {...props}
                      fill={props.payload.over ? 'var(--danger)' : color}
                      radius={[3, 3, 0, 0]}
                    />
                  )
                : undefined
            }
            radius={[3, 3, 0, 0]}
            {...motion}
          />
        ))}
        {limitLabel && (
          <Line
            dataKey="limit"
            name={limitLabel}
            stroke="none"
            dot={<LimitMark />}
            activeDot={false}
            isAnimationActive={false}
          />
        )}
      </ComposedChart>
    </ChartContainer>
  );
}

export function ValueChart({ data, format, axis = moneyAxis, label, scale, countAxis = false }) {
  const { ref, rtl, motion } = useChart();
  const rows = data.filter((item) => Number.isFinite(item.value));
  const values = rows.map((item) => item.value);
  const maximum = Math.max(1, scale || 0, ...values);
  const minimum = Math.min(0, ...values);
  if (!rows.length)
    return (
      <div
        ref={ref}
        className="finance-chart finance-comparison"
        role="group"
        aria-label={label}
        data-rtl={rtl}
      >
        <p className="muted">No values available to chart.</p>
      </div>
    );
  return (
    <ChartContainer
      containerRef={ref}
      className="finance-chart finance-comparison"
      style={{ height: Math.max(100, rows.length * 28 + 28) }}
      role="group"
      aria-label={label}
      data-rtl={rtl}
    >
      <ComposedChart
        accessibilityLayer
        data={rows}
        layout="vertical"
        margin={{ top: 3, right: 10, left: 10, bottom: 0 }}
        maxBarSize={12}
      >
        <CartesianGrid horizontal={false} stroke={grid} />
        <XAxis
          type="number"
          reversed={rtl}
          domain={[minimum, maximum]}
          allowDecimals={!countAxis}
          tick={tick}
          tickLine={false}
          axisLine={false}
          tickFormatter={axis}
        />
        <YAxis
          type="category"
          dataKey="name"
          orientation={rtl ? 'right' : 'left'}
          width={countAxis ? 144 : 100}
          tick={tick}
          tickLine={false}
          axisLine={false}
          tickFormatter={
            countAxis
              ? undefined
              : (value) => (value.length > 14 ? value.slice(0, 13) + '…' : value)
          }
        />
        <ChartTooltip
          content={<ChartTooltipContent format={format} />}
          cursor={{ fill: 'var(--surface-2)', fillOpacity: 0.6 }}
          isAnimationActive={false}
          reverseDirection={{ x: rtl, y: false }}
        />
        <Bar
          dataKey="value"
          name={label}
          shape={(props) => (
            <Rectangle
              {...props}
              fill={props.payload.color}
              radius={rtl ? [3, 0, 0, 3] : [0, 3, 3, 0]}
            />
          )}
          {...motion}
        />
      </ComposedChart>
    </ChartContainer>
  );
}
