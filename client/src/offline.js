import './styles/tokens.css';
import './styles/offline.css';
import './components/friendly-date-input.css';
import { friendlyDate } from './lib/friendly-date.js';
import './lib/theme.js';
import { applyPalette, getPalette } from './lib/palette.js';
import { today } from '../../shared/local-date.js';
import {
  canSyncOffline,
  newOfflineEntry,
  offlineAccount,
  offlineTitle,
  pendingEntries,
  queueChanged,
  storeOfflineEntry,
  syncOfflineEntries,
} from './lib/offline-entries.js';
import { request } from './lib/request.js';
import { offlineStatus } from './lib/offline-status.js';
import { workspaceText } from './lib/workspace-text.js';

applyPalette(getPalette());

const form = document.querySelector('#entry'),
  task = document.querySelector('#task'),
  note = document.querySelector('#note');
const intro = document.querySelector('#intro'),
  queue = document.querySelector('#queue'),
  list = queue.querySelector('ul');
const status = document.querySelector('#pending'),
  error = document.querySelector('#error');
const account = offlineAccount();
let language = navigator.language?.startsWith('ar') ? 'ar' : 'en';
try {
  language = localStorage.getItem('yawmeh:workspace-language:live:' + account?.id) || language;
} catch {}
const t = workspaceText(language);
document.documentElement.lang = language;
document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
document.title = t('Offline capture') + ' · yawmeh.me';
for (const node of document.querySelectorAll('[data-offline-text]'))
  node.textContent = t(node.textContent);
form.elements.category.placeholder = t(form.elements.category.placeholder);

let syncing = false,
  synced = 0,
  needsAccount = false,
  lastCapture = null;
const retry = { label: t('Sync now'), run: () => void sync() };
const workspace = { label: t('Return to workspace'), href: '/' };
const viewQueue = {
  label: t('View pending records'),
  run: () => {
    queue.open = true;
    queue.querySelector('summary').focus();
  },
};

function activeProfile() {
  const profile = offlineAccount();
  return account && profile?.id === account.id ? profile : null;
}
function allowed(record) {
  const profile = activeProfile();
  return (
    !!profile &&
    canSyncOffline(record, { money: !!profile.currencies?.length, tasks: !!profile.tasks })
  );
}
function updatePending() {
  const profile = activeProfile();
  form.hidden = !profile?.currencies?.length;
  task.hidden = note.hidden = !profile?.tasks;
  const records = profile ? pendingEntries(profile.id).filter(allowed) : [];
  const review = records.filter((record) => record.error).length;
  const pending = records.length - review;
  const offline = !navigator.onLine;
  status.hidden = !profile;
  if (profile)
    status.status = offlineStatus(language, {
      offline,
      pending,
      review,
      syncing,
      synced,
      retry,
      reviewAction: workspace,
      accountRequired: pending > 0 && needsAccount,
      action: needsAccount || !offline ? workspace : pending ? viewQueue : undefined,
    });
  if (lastCapture) {
    const record = records.find((candidate) => candidate.value.offline_sync.id === lastCapture.id);
    lastCapture.row.hidden = !profile || (!record && !lastCapture.synced);
    if (!lastCapture.row.hidden) {
      lastCapture.row.status = offlineStatus(language, {
        offline,
        pending: record && !record.error ? 1 : 0,
        review: record?.error ? 1 : 0,
        syncing: syncing && !!record && !record.error,
        synced: lastCapture.synced ? 1 : 0,
        saved: !!record && !record.error,
        accountRequired: !!record && !record.error && needsAccount,
        retry,
        reviewAction: workspace,
        action: needsAccount || lastCapture.synced ? workspace : viewQueue,
      });
    }
  }
  queue.hidden = !records.length;
  list.replaceChildren(
    ...records.map((record) => {
      const item = document.createElement('li');
      const title = document.createElement('bdi');
      title.textContent = offlineTitle(record);
      item.append(title, ' · ' + t(record.error ? 'Needs review' : 'Pending sync'));
      return item;
    })
  );
}
async function sync() {
  if (
    syncing ||
    !activeProfile() ||
    !navigator.onLine ||
    !pendingEntries(account.id).some((record) => !record.error && allowed(record))
  )
    return;
  syncing = true;
  needsAccount = false;
  updatePending();
  try {
    const result = await syncOfflineEntries(
      account.id,
      (value, kind) => request('/' + kind, 'POST', value),
      (record) => {
        synced++;
        if (lastCapture?.id === record.value.offline_sync.id) lastCapture.synced = true;
      },
      allowed
    );
    needsAccount = !!result?.needsAccount;
  } catch {
    // Keep the local queue available to retry.
  } finally {
    syncing = false;
    updatePending();
  }
}
function bind(element, kind, parse, reset) {
  element.addEventListener('submit', (event) => {
    event.preventDefault();
    error.hidden = true;
    try {
      if (!allowed({ kind }))
        throw new Error('Your workspace changed. Reopen it before saving another record.');
      const value = parse(Object.fromEntries(new FormData(element)));
      const record = newOfflineEntry(account.id, value, kind);
      storeOfflineEntry(record);
      if (lastCapture) lastCapture.row.hidden = true;
      lastCapture = {
        id: record.value.offline_sync.id,
        row: element.querySelector('offline-status-row'),
        synced: false,
      };
      element.reset();
      reset?.();
      element.querySelector('input[type="date"]')?.dispatchEvent(new Event('change'));
      updatePending();
      void sync();
    } catch (failure) {
      error.textContent = t(failure.issues?.[0]?.message || failure.message);
      error.hidden = false;
    }
  });
}
// Native inputs check dates, amount bounds and lengths. The API validates the queued
// payload again at sync. Check whitespace-only input here before it enters the queue.
function requiredText(value) {
  const text = value.trim();
  if (!text) throw new Error('Enter some text before saving.');
  return text;
}
if (account)
  intro.textContent = t(
    'New records stay on this device and sync when you reconnect. Transaction balances are checked at sync.'
  );
if (account?.currencies?.length) {
  const fields = form.elements;
  for (const { code, rate } of account.currencies) {
    if (rate > 0)
      fields.currency.add(
        new Option(code, code, code === account.currency, code === account.currency)
      );
  }
  fields.date.defaultValue = fields.date.max = today();
  bind(
    form,
    'entries',
    (raw) => {
      const currency = account.currencies.find((item) => item.code === raw.currency);
      if (!currency || !Number.isFinite(currency.rate) || currency.rate <= 0)
        throw new Error('Choose a currency with an exchange rate.');
      if (raw.date > today()) throw new Error('Transactions cannot be dated in the future.');
      const category = raw.category.trim();
      return {
        ...raw,
        title: requiredText(raw.title),
        amount: Number(raw.amount),
        saved: 0,
        note: raw.note.trim(),
        category: category || 'Other',
        unit_rate: currency.rate,
        ...(raw.type === 'expense' && !category ? { category_review_requested: true } : {}),
      };
    },
    () => {
      fields.date.value = fields.date.max = today();
    }
  );
}
if (account?.tasks) {
  task.elements.due.defaultValue = today();
  bind(
    task,
    'tasks',
    (raw) => ({ ...raw, title: requiredText(raw.title), priority: 'medium', note: '' }),
    () => {
      task.elements.due.value = today();
    }
  );
  bind(note, 'inbox', (raw) => ({ text: requiredText(raw.text), captured_on: today() }));
}
for (const wrapper of document.querySelectorAll('.friendly-date-input')) {
  const input = wrapper.querySelector('input'),
    label = wrapper.querySelector('.friendly-date-label');
  const update = () => {
    wrapper.dataset.filled = Boolean(input.value);
    label.textContent = friendlyDate(input.value, undefined, language);
  };
  input.addEventListener('change', update);
  update();
}
updatePending();
window.addEventListener(queueChanged, updatePending);
window.addEventListener('storage', updatePending);
window.addEventListener('offline', updatePending);
window.addEventListener('online', () => {
  updatePending();
  void sync();
});
if (account) {
  setInterval(sync, 15000);
  void sync();
}
