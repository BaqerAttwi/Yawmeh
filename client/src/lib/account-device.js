import {
  offlineAccount,
  pendingEntries,
  rememberOfflineAccount,
  removeOfflineEntry,
} from './offline-entries.js';

export function clearAccountDevice(id) {
  try {
    for (const record of pendingEntries(id)) removeOfflineEntry(record);
    if (String(offlineAccount()?.id) === String(id)) rememberOfflineAccount(null);
    const scoped = ['daywell-companion:live:' + id + ':', 'yawmeh:receipt-review:' + id + ':'];
    const keys = ['yawmeh:workspace-language:live:' + id];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && scoped.some((prefix) => key.startsWith(prefix))) keys.push(key);
    }
    for (const key of keys) localStorage.removeItem(key);
  } catch {}
}
