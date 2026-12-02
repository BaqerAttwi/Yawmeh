import assert from 'node:assert/strict';
import { once } from 'node:events';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createApp } from '../server/src/app.js';
import { memoryDatabase } from './helpers/memory-db.js';

const source = process.env.PLAYWRIGHT_MODULE || 'playwright';
const { chromium, webkit } = await import(isAbsolute(source) ? pathToFileURL(source).href : source);
const engine = process.env.LAYOUT_BROWSER || 'chrome';
const user = {
  id: 1,
  name: 'Test account',
  email: 'recovery@test.local',
  active: true,
  role: 'user',
  permissions: ['money', 'tasks'],
};
const server = createApp({
  db: memoryDatabase({}, [user]),
  authStore: { session: async () => user, listSessions: async () => [] },
  recoveryOptions: null,
}).listen(0, '127.0.0.1');
await once(server, 'listening');
const url = `http://127.0.0.1:${server.address().port}`;
let browser;

try {
  browser =
    engine === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: engine });
  async function workspace(language) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 850 },
      serviceWorkers: 'block',
      reducedMotion: 'reduce',
    });
    await context.addCookies([{ name: 'daywell_session', value: 'a'.repeat(64), url }]);
    await context.addInitScript(
      (language) => localStorage.setItem('yawmeh:workspace-language:live:1', language),
      language
    );
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    return { page, context };
  }

  {
    const { page, context } = await workspace('en');
    await page.route('**/assets/App-*.js', (route) =>
      route.fulfill({
        contentType: 'text/javascript',
        body: 'export default function App(){throw new TypeError("private error detail")}',
      })
    );
    const diagnostic = page.waitForEvent('console', {
      predicate: (message) => message.text().startsWith('[ui-error]'),
    });
    await page.goto(url);
    const fallback = page.locator('.ui-error-card');
    await fallback
      .getByRole('heading', { name: 'Something went wrong. Reload the page.' })
      .waitFor();
    assert.ok(await fallback.getByRole('button', { name: 'Reload' }).isVisible());
    assert.deepEqual(await (await diagnostic).args()[1].jsonValue(), {
      name: 'TypeError',
      component: 'Workspace',
    });
    assert.equal(await page.evaluate(() => sessionStorage.getItem('yawmeh:chunk-reload')), null);
    await context.close();
  }

  {
    const { page, context } = await workspace('ar');
    await page.route('**/assets/Reports-*.js', (route) =>
      route.fulfill({
        contentType: 'text/javascript',
        body: 'export function Reports(){throw new Error("private report detail")}',
      })
    );
    const diagnostic = page.waitForEvent('console', {
      predicate: (message) => message.text().startsWith('[ui-error]'),
    });
    await page.goto(url);
    await page.locator('[data-tour="nav-reports"]').click();
    const fallback = page.locator('.ui-error-card');
    await fallback.getByRole('button', { name: 'حدّث الصفحة' }).waitFor();
    assert.equal(await fallback.getAttribute('dir'), 'rtl');
    assert.ok(await page.locator('.app-shell').isVisible());
    assert.deepEqual(await (await diagnostic).args()[1].jsonValue(), {
      name: 'Error',
      component: 'Reports',
    });
    await context.close();
  }

  {
    const { page, context } = await workspace('en');
    const route = '**/assets/Reports-*.js';
    await page.route(route, (request) =>
      request.fulfill({
        status: 404,
        headers: { 'cache-control': 'no-store' },
        body: 'Asset missing',
      })
    );
    let navigations = 0;
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame()) navigations++;
    });
    await page.goto(url);
    const reports = page.locator('[data-tour="nav-reports"]');
    const automatic = page.waitForEvent('load');
    await reports.click();
    await automatic;
    assert.equal(await page.evaluate(() => sessionStorage.getItem('yawmeh:chunk-reload')), '1');
    await reports.click();
    const reload = page.locator('.ui-error-card').getByRole('button', { name: 'Reload' });
    await reload.waitFor();
    assert.equal(navigations, 2, 'a missing chunk causes one automatic refresh');
    await page.unroute(route);
    const manual = page.waitForEvent('load');
    await reload.click();
    await manual;
    await reports.click();
    await page.getByRole('heading', { name: 'Money at a glance' }).waitFor();
    assert.equal(navigations, 3);
    await context.close();
  }
  console.log(
    `${engine}: throwing children show bilingual fallbacks, and stale lazy chunks reload only once.`
  );
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
