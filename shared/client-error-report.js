export const clientErrorMessages = [
  'Unclassified client error',
  'ReferenceError',
  'TypeError',
  'TypeError: value is not a function',
  'RangeError',
  'SyntaxError',
  'Chunk load failed',
];
export const clientErrorComponents = [
  'App',
  'Workspace',
  'Reports',
  'UserManager',
  'MonthlyMoney',
  'PeriodChart',
  'ReportValueChart',
  'Settings',
  'Companion',
  'ChunkLoader',
  'Window',
  'Promise',
];
export const clientErrorRoutes = [
  '/',
  '/index.html',
  '/sign-in',
  '/privacy',
  '/terms',
  '/offline.html',
  'other',
];
export const clientErrorVersion = /^(?:[a-f0-9]{12}|\d{1,3}\.\d{1,3}\.\d{1,3}|development)$/;
export const clientErrorFrame =
  /^\/assets\/[A-Za-z][A-Za-z0-9_-]{0,49}-[A-Za-z0-9_-]{8}\.js:\d{1,8}:\d{1,8}$/;

// Error messages, function names, URL parameters and source paths can contain user data.
// Only ship a known error class and coordinates inside same-origin production assets.
export function clientErrorReport(error, { component, route, origin, version }) {
  let message = 'Unclassified client error';
  const name = error?.name;
  if (component === 'ChunkLoader') message = 'Chunk load failed';
  else if (name === 'TypeError' && / is not a function\b/.test(error.message))
    message = 'TypeError: value is not a function';
  else if (['ReferenceError', 'TypeError', 'RangeError', 'SyntaxError'].includes(name))
    message = name;

  const stack = [];
  if (typeof error?.stack === 'string') {
    for (const line of error.stack.slice(0, 8192).split('\n')) {
      const match = line.match(/(https?:\/\/[^\s)]+):(\d+):(\d+)\)?\s*$/);
      if (!match) continue;
      try {
        const url = new URL(match[1]);
        const frame = `${url.pathname}:${match[2]}:${match[3]}`;
        if (url.origin === origin && !url.search && !url.hash && clientErrorFrame.test(frame))
          stack.push(frame);
      } catch {}
      if (stack.length === 5) break;
    }
  }
  return {
    message,
    stack,
    component: clientErrorComponents.includes(component) ? component : 'Window',
    route: clientErrorRoutes.includes(route) ? route : 'other',
    version:
      typeof version === 'string' && clientErrorVersion.test(version) ? version : 'development',
  };
}
