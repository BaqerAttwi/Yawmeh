import { randomBytes } from 'node:crypto';

const cloudflare = 'https://challenges.cloudflare.com';
const actions = ['signup', 'resend_verification'];

export const turnstileConfigured = (env = process.env) =>
  Boolean(env.TURNSTILE_SITE_KEY?.trim() && env.TURNSTILE_SECRET_KEY?.trim());

export async function checkTurnstile(req, action, env = process.env, fetchToken = fetch) {
  if (!turnstileConfigured(env)) return true;
  const token = req.body?.turnstileToken;
  if (typeof token !== 'string' || !token.trim() || token.length > 2048) return false;
  try {
    const response = await fetchToken(cloudflare + '/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: env.TURNSTILE_SECRET_KEY.trim(), response: token }),
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return false;
    const result = await response.json();
    const hostname = env.APP_ORIGIN ? new URL(env.APP_ORIGIN).hostname : req.hostname;
    return result.success === true && result.action === action && result.hostname === hostname;
  } catch {
    return false;
  }
}

export function humanCheckPage(req, res, env = process.env) {
  if (!turnstileConfigured(env) || !actions.includes(req.query.action)) return res.sendStatus(404);
  const nonce = randomBytes(18).toString('base64');
  const language = req.query.lang === 'ar' ? 'ar' : 'en';
  const options = JSON.stringify({
    sitekey: env.TURNSTILE_SITE_KEY.trim(),
    action: req.query.action,
    language,
    theme: 'auto',
  }).replace(/</g, '\\u003c');
  res.set(
    'Content-Security-Policy',
    `default-src 'none'; script-src 'nonce-${nonce}' ${cloudflare}; frame-src ${cloudflare}; frame-ancestors 'self'; style-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'`
  );
  res.type('html')
    .send(`<!doctype html><html lang="${language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style nonce="${nonce}">body{margin:0}</style></head><body><div id="check"></div><script nonce="${nonce}">
    const container = document.querySelector('#check');
    const notify = (data) => parent.postMessage({ type: 'yawmeh-human-check', ...data }, location.origin);
    let widget, size;
    window.renderCheck = () => {
      const next = container.clientWidth < 300 ? 'compact' : 'flexible';
      if (next === size || !window.turnstile) return;
      size = next;
      if (widget !== undefined) window.turnstile.remove(widget);
      notify({ token: '', height: size === 'compact' ? 140 : 65 });
      widget = window.turnstile.render('#check', {
        ...${options}, size: next, callback: (token) => { if (size === next) notify({token}); },
        'error-callback': () => { if (size === next) notify({token: '', failed: true}); },
        'expired-callback': () => { if (size === next) notify({token: ''}); },
      });
    };
    new ResizeObserver(() => window.renderCheck()).observe(container);
    const script = document.createElement('script');
    script.nonce = document.currentScript.nonce;
    script.src = '${cloudflare}/turnstile/v0/api.js?render=explicit&onload=renderCheck';
    script.onerror = () => notify({token: '', failed: true});
    document.head.append(script);
  </script></body></html>`);
}
