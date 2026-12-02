import { workspaceText } from './workspace-text.js';
import '../styles/offline-status.css';

const icons = {
  offline: 'M3 3l18 18 M5 12a12 12 0 0 1 3-2 M12 8a12 12 0 0 1 7 3 M8 16a6 6 0 0 1 8 0 M12 20h.01',
  pending: 'M12 8v4l3 2 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
  syncing: 'M20 7h-5 M20 7v-5 M20 7a9 9 0 0 0-16 4 M4 17h5 M4 17v5 M4 17a9 9 0 0 0 16-4',
  synced: 'M8 12l3 3 5-6 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
  review: 'M12 8v5 M12 16h.01 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
};

export function offlineStatus(
  language,
  {
    offline,
    pending = 0,
    review = 0,
    syncing = false,
    synced = 0,
    saved = false,
    unready = false,
    accountRequired = false,
    action,
    retry,
    reviewAction,
  }
) {
  const t = workspaceText(language);
  const counted = (singular, plural, count) => {
    const form = new Intl.PluralRules(language || 'en').select(count);
    return t(language === 'ar' ? `${plural} (${form})` : form === 'one' ? singular : plural, {
      count,
    });
  };
  if (accountRequired)
    return { kind: 'review', text: t('Sign in to your original workspace to sync.'), action };
  if (syncing) return { kind: 'syncing', text: t('Syncing entries…') };
  if (saved && offline)
    return {
      kind: 'offline',
      text: t('Saved offline · will sync when you’re back online'),
      action,
    };
  if (pending)
    return {
      kind: offline ? 'offline' : 'pending',
      text: counted('1 entry waiting to sync', '{count} entries waiting to sync', pending),
      action: offline ? action : retry,
    };
  if (review)
    return {
      kind: 'review',
      text: counted('1 entry needs review', '{count} entries need review', review),
      action: reviewAction,
    };
  if (offline) return { kind: 'offline', text: t('You’re offline'), action };
  if (unready)
    return { kind: 'pending', text: t('Offline capture isn’t ready on this device yet') };
  return {
    kind: 'synced',
    text: synced
      ? counted('1 entry synced', '{count} entries synced', synced)
      : t('All entries synced'),
    action,
  };
}

class OfflineStatusRow extends HTMLElement {
  #icon;
  #text;
  #link;
  #button;
  #run;
  #nodes;

  constructor() {
    super();
    const svg = 'http://www.w3.org/2000/svg';
    const graphic = document.createElementNS(svg, 'svg');
    graphic.setAttribute('viewBox', '0 0 24 24');
    graphic.setAttribute('aria-hidden', 'true');
    this.#icon = document.createElementNS(svg, 'path');
    graphic.append(this.#icon);
    this.#text = document.createElement('span');
    this.#text.setAttribute('role', 'status');
    this.#link = document.createElement('a');
    this.#button = document.createElement('button');
    this.#button.type = 'button';
    this.#button.addEventListener('click', () => this.#run?.());
    // React can supply the status before the element is connected.
    this.#nodes = [graphic, this.#text, this.#link, this.#button];
  }

  connectedCallback() {
    this.append(...this.#nodes);
  }

  set status(value) {
    if (!value) return;
    this.dataset.kind = value.kind;
    this.#icon.setAttribute('d', icons[value.kind]);
    if (this.#text.textContent !== value.text) this.#text.textContent = value.text;
    const action = value.action;
    this.#link.hidden = !action?.href;
    if (action?.href) {
      this.#link.href = action.href;
      this.#link.textContent = action.label;
    }
    this.#button.hidden = !action?.run;
    this.#button.disabled = !!action?.disabled;
    if (action?.run) this.#button.textContent = action.label;
    this.#run = action?.run;
  }
}

customElements.define('offline-status-row', OfflineStatusRow);
