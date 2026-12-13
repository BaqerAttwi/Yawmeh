const arabicErrors = {
  'Something went wrong. Please try again in a minute.': 'صار في مشكلة. جرّب مرّة تانية بعد دقيقة.',
  'An account with this email already exists.': 'في حساب بهالإيميل من قبل.',
  'This record already exists.': 'هالسجل موجود من قبل.',
};

export const planRequiredEvent = 'yawmeh:plan-required';
export function signalPlanRequired(status, code) {
  if (status !== 402 || code !== 'plan_required') return false;
  globalThis.window?.dispatchEvent(new Event(planRequiredEvent));
  return true;
}

export async function request(path, method = 'GET', body, { timeoutMs = 20000, signal } = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const cancel = () => controller.abort();
  if (signal?.aborted) cancel();
  else signal?.addEventListener('abort', cancel, { once: true });
  try {
    const response = await fetch('/api' + path, {
      method,
      credentials: 'same-origin',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    let result;
    try {
      result = await response.json();
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      throw new Error('The server is unavailable. Please try again shortly.');
    }
    if (!response.ok) {
      signalPlanRequired(response.status, result.code);
      const message = result.error || 'Request failed.';
      const error = new Error(
        globalThis.document?.documentElement?.lang === 'ar' && Object.hasOwn(arabicErrors, message)
          ? arabicErrors[message]
          : message
      );
      error.status = response.status;
      error.code = result.code;
      error.allowance = result.allowance;
      throw error;
    }
    return result;
  } catch (error) {
    if (error.name !== 'AbortError' || signal?.aborted) throw error;
    const failure = new Error('The connection is taking too long. Please try again.');
    failure.code = 'request_timeout';
    throw failure;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', cancel);
  }
}
