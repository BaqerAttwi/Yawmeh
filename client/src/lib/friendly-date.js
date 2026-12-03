import { workspaceText } from './workspace-text.js';
import { today } from '../../../shared/local-date.js';

const dates = {
  en: new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }),
  ar: new Intl.DateTimeFormat('ar-LB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }),
};

const longDates = {
  en: new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }),
  ar: new Intl.DateTimeFormat('ar-LB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }),
};

export function friendlyDate(date, current = today(), language, { relative = true } = {}) {
  if (!date) return '';
  if (!relative) return calendarDate(date, language, current);
  const t = workspaceText(language);
  if (date === current) return t('Today');
  const next = new Date(current + 'T12:00:00Z');
  next.setUTCDate(next.getUTCDate() + 1);
  if (Number.isFinite(+next) && date === next.toISOString().slice(0, 10)) return t('Tomorrow');
  return calendarDate(date, language, current);
}

export function calendarDate(date, language, current = today()) {
  const value = new Date(date + 'T12:00:00Z');
  if (!Number.isFinite(+value)) return date;
  const formatters = date.slice(0, 4) === current.slice(0, 4) ? dates : longDates;
  return (language === 'ar' ? formatters.ar : formatters.en).format(value).replace(',', '');
}

export function friendlyDateRange(start, end, current, language) {
  return start === end
    ? friendlyDate(start, current, language)
    : [start, end]
        .filter(Boolean)
        .map((date) => friendlyDate(date, current, language))
        .join(' – ');
}

const dateKey = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const clocks = {
  en: new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit' }),
  ar: new Intl.DateTimeFormat('ar-LB', { hour: 'numeric', minute: '2-digit' }),
};

export function friendlyTimestamp(value, language, { showTime = true } = {}) {
  const date = new Date(
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:/.test(value)
      ? value.replace(' ', 'T') + 'Z'
      : value
  );
  if (!value || !Number.isFinite(+date)) return '';
  const day = friendlyDate(dateKey.format(date), dateKey.format(new Date()), language);
  return showTime ? day + ' · ' + clocks[language === 'ar' ? 'ar' : 'en'].format(date) : day;
}
