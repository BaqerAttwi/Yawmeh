import React from 'react';
import { CircleHelp } from 'lucide-react';
import { FriendlyDateInput } from './FriendlyDateInput.jsx';
import { RingChart } from './FinanceCharts.jsx';
import { workspaceText } from '../lib/workspace-text.js';

export function Stat({ icon: Icon, label, value, foot, color }) {
  return (
    <section className="stat-card">
      <div>
        <span>{label}</span>
        <span className={'stat-icon ' + color}>
          <Icon size={17} />
        </span>
      </div>
      <h2>{value}</h2>
      <p>{foot}</p>
    </section>
  );
}
export function CardTitle({ title, subtitle, action }) {
  return (
    <div className="card-heading">
      <div>
        <h3>{title}</h3>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
export function HelpNote({ language, children }) {
  const t = workspaceText(language);
  return (
    <details className="help-note">
      <summary aria-label={t('More information')} title={t('More information')}>
        <CircleHelp size={16} aria-hidden="true" />
      </summary>
      <div>{children}</div>
    </details>
  );
}
export function Empty({ text, children }) {
  return (
    <div className={children ? 'empty actionable-empty' : 'empty'}>
      {children && (
        <img
          className="empty-watch"
          src="/branding/yawmeh-watch-64.webp"
          alt=""
          width="40"
          height="40"
          decoding="async"
        />
      )}
      <p>{text}</p>
      {children && <div className="button-row">{children}</div>}
    </div>
  );
}
export function Donut({
  percent,
  center,
  label,
  tone = 'chart-1',
  accessibleLabel,
  value,
  total,
  format,
}) {
  const progress = Math.min(Math.max(percent, 0), 100);
  return (
    <div className="donut" role="img" aria-label={accessibleLabel || `${center} ${label}`}>
      <RingChart
        value={value ?? progress}
        total={total ?? 100}
        name={label}
        color={`var(--${tone})`}
        format={format}
      />
      <div className="donut-label">
        <strong>{center}</strong>
        <small>{label}</small>
      </div>
    </div>
  );
}
export function Field({ label, type, language, ...props }) {
  return (
    <label className="field">
      <span>{label}</span>
      {type === 'date' ? (
        <FriendlyDateInput {...props} language={language} />
      ) : (
        <input type={type} {...props} />
      )}
    </label>
  );
}
