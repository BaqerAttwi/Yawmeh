import { clientErrorReport } from '../../../shared/client-error-report.js';

const sent = new Set();
export function reportClientError(error, component) {
  if (!import.meta.env.PROD || sent.size >= 10) return;
  try {
    const body = JSON.stringify(
      clientErrorReport(error, {
        component,
        route: location.pathname,
        origin: location.origin,
        version: import.meta.env.VITE_APP_VERSION,
      })
    );
    if (sent.has(body)) return;
    sent.add(body);
    void fetch('/api/client-errors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      referrerPolicy: 'origin',
      keepalive: true,
      body,
    }).catch(() => {});
  } catch {}
}
