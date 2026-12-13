import React, { useEffect, useState } from 'react';
import { request } from '../../lib/request.js';

const changed = 'yawmeh:ai-usage-changed';

export function refreshAIUsage() {
  window.dispatchEvent(new Event(changed));
}

export function useAIStatus(enabled = true) {
  const [status, setStatus] = useState(null);
  useEffect(() => {
    if (!enabled) return;
    let controller, timer;
    async function refresh() {
      controller?.abort();
      clearTimeout(timer);
      const current = (controller = new AbortController());
      try {
        const result = await request('/companion/ai', 'GET', undefined, { signal: current.signal });
        if (current.signal.aborted) return;
        setStatus(result);
        const delay = Date.parse(result.usage?.resetsAt) - Date.now();
        if (delay > 0) timer = setTimeout(refresh, delay + 250);
      } catch {
        if (!current.signal.aborted) setStatus({ available: false, reason: 'unavailable' });
      }
    }
    void refresh();
    window.addEventListener(changed, refresh);
    window.addEventListener('focus', refresh);
    return () => {
      controller?.abort();
      clearTimeout(timer);
      window.removeEventListener(changed, refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [enabled]);
  return enabled ? status : null;
}

export function AIUsesLeft({ usage, language }) {
  if (!Number.isInteger(usage?.remaining)) return null;
  const { remaining, limit } = usage;
  return (
    <small className="muted ai-uses-left">
      {language === 'ar'
        ? `باقي ${remaining} من ${limit} اليوم`
        : `${remaining} of ${limit} AI uses left today`}
    </small>
  );
}
