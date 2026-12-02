import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../../server/src/app.js';
import { clientErrorReport } from '../../shared/client-error-report.js';

const report = {
  message: 'TypeError: value is not a function',
  stack: ['/assets/App-Abc12345.js:12:34'],
  component: 'Workspace',
  route: '/',
  version: '123456abcdef',
};

test('browser crash reports keep only safe diagnostics and at most five frames', () => {
  const origin = 'https://example.test';
  const error = {
    name: 'TypeError',
    message: 'test@example.test is not a function',
    stack: [
      'TypeError: test@example.test is not a function',
      '    at test@example.test (https://example.test/assets/App-Abc12345.js:12:34)',
      '    at https://example.test/assets/App-Abc12345.js?email=test@example.test:2:3',
      '    at https://foreign.test/assets/App-Abc12345.js:2:3',
      ...Array(8).fill('    at https://example.test/assets/App-Abc12345.js:34:56'),
    ].join('\n'),
  };
  const actual = clientErrorReport(error, { ...report, origin, route: '/private-record/123' });
  assert.deepEqual(actual, {
    ...report,
    route: 'other',
    stack: [...report.stack, ...Array(4).fill('/assets/App-Abc12345.js:34:56')],
  });
});

test('the public error endpoint validates, bounds and rate-limits its logs', async (t) => {
  const logs = [];
  t.mock.method(console, 'warn', (...args) => logs.push(args.join(' ')));
  const server = createApp({ db: {}, authStore: {}, recoveryOptions: null }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const url = 'http://127.0.0.1:' + server.address().port + '/api/client-errors';
  const post = (value, headers = {}) =>
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(value),
    });
  assert.equal((await post(report, { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  assert.equal((await post({ ...report, email: 'private@example.test' })).status, 400);
  assert.equal((await post({ ...report, message: 'private@example.test' })).status, 400);
  assert.equal(
    (await post({ ...report, stack: ['https://example.test/private:1:2'] })).status,
    400
  );
  assert.equal((await post({ ...report, message: 'x'.repeat(2048) })).status, 413);
  assert.equal(logs.length, 0);
  for (let index = 0; index < 6; index++) assert.equal((await post(report)).status, 204);
  assert.equal((await post(report)).status, 429);
  assert.deepEqual(logs, Array(6).fill('[client-error] ' + JSON.stringify(report)));
});
