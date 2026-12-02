import assert from 'node:assert/strict';
import { once } from 'node:events';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createApp } from '../server/src/app.js';
import { workspaceText } from '../client/src/lib/workspace-text.js';
import { memoryDatabase } from './helpers/memory-db.js';

const module = process.env.PLAYWRIGHT_MODULE || 'playwright';
const { chromium } = await import(isAbsolute(module) ? pathToFileURL(module).href : module);
const user = {
  id: 1,
  name: 'Offline Tester',
  email: 'offline@test.local',
  role: 'user',
  active: true,
  permissions: ['money', 'tasks'],
};
const records = {};
const server = createApp({
  db: memoryDatabase(records, [user]),
  authStore: { session: async () => user },
  recoveryOptions: null,
}).listen(0, '127.0.0.1');
await once(server, 'listening');
const url = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({ headless: true, channel: 'msedge' });
  for (const width of [360, 1280])
    for (const language of ['en', 'ar'])
      for (const colorScheme of ['light', 'dark']) {
        const t = workspaceText(language);
        for (const table of ['entries', 'tasks', 'inbox']) records[table].length = 0;
        const context = await browser.newContext({
          viewport: { width, height: 844 },
          colorScheme,
          reducedMotion: 'reduce',
        });
        await context.route('https://**/*', (route) => route.abort());
        await context.addInitScript(
          (language) => localStorage.setItem('yawmeh:workspace-language:live:1', language),
          language
        );
        await context.addCookies([{ name: 'daywell_session', value: 'a'.repeat(64), url }]);
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await page.goto(url);
        await page.waitForFunction(
          () => navigator.serviceWorker.controller && localStorage.getItem('yawmeh:offline-account')
        );
        const syncMenu = page.locator('.sync-menu');
        const summary = syncMenu.locator('summary').first();
        const menuStatus = syncMenu.locator('offline-status-row');
        const status = page.locator('#pending');
        const visibleStatus = (row, label) => row.getByText(t(label), { exact: true }).waitFor();
        const counted = (row, en, ar) =>
          row.getByText(language === 'ar' ? ar : en, { exact: true }).waitFor();
        await summary.getByText(t('Synced · works offline'), { exact: true }).waitFor();
        await summary.click();
        await visibleStatus(menuStatus, 'All entries synced');
        const captureLink = menuStatus.getByRole('link', { name: t('Open offline capture') });
        await captureLink.waitFor();
        assert.ok((await captureLink.boundingBox()).height >= 44);
        await summary.click();
        await context.setOffline(true);
        await summary.click();
        await visibleStatus(menuStatus, 'You’re offline');
        await page.reload();
        await page.getByRole('heading', { name: t('Offline capture') }).waitFor();
        assert.equal(
          await page.locator('html').getAttribute('dir'),
          language === 'ar' ? 'rtl' : 'ltr'
        );
        assert.equal(
          await page.locator('html').evaluate((node) => getComputedStyle(node).colorScheme),
          colorScheme
        );
        const entry = page.locator('#entry'),
          task = page.locator('#task'),
          note = page.locator('#note');
        const saveButton = entry.getByRole('button', {
          name: t('Save on this device'),
          exact: true,
        });
        await entry.getByLabel(t('Type')).selectOption('income');
        await entry.getByLabel(t('Description')).fill('Offline income');
        await entry.getByLabel(t('Amount')).fill('10');
        await saveButton.click();
        await counted(status, '1 entry waiting to sync', 'سجل واحد بانتظار المزامنة');
        const entryStatus = entry.locator('offline-status-row');
        await visibleStatus(entryStatus, 'Saved offline · will sync when you’re back online');
        assert.equal(await entryStatus.locator('svg').getAttribute('aria-hidden'), 'true');
        assert.equal((await entryStatus.locator('svg').boundingBox()).width, 16);
        const [saveBox, statusBox] = await Promise.all([
          saveButton.boundingBox(),
          entryStatus.boundingBox(),
        ]);
        assert.ok(
          statusBox.y >= saveBox.y + saveBox.height &&
            statusBox.y - saveBox.y - saveBox.height <= 24
        );
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          true
        );
        await entryStatus.getByRole('button', { name: t('View pending records') }).click();
        assert.equal(await page.locator('#queue').getAttribute('open'), '');
        await page.reload();
        await counted(status, '1 entry waiting to sync', 'سجل واحد بانتظار المزامنة');
        await entry.getByLabel(t('Description')).fill('Coffee');
        await entry.getByLabel(t('Amount')).fill('3');
        await saveButton.click();
        await counted(status, '2 entries waiting to sync', 'سجلان بانتظار المزامنة');
        await task.getByLabel(t('Task name')).fill('Offline task');
        await task.getByRole('button', { name: t('Save task on this device') }).click();
        await visibleStatus(
          task.locator('offline-status-row'),
          'Saved offline · will sync when you’re back online'
        );
        await note.getByLabel(t('Note'), { exact: true }).fill('Offline inbox note');
        await note.getByRole('button', { name: t('Save note on this device') }).click();
        await visibleStatus(
          note.locator('offline-status-row'),
          'Saved offline · will sync when you’re back online'
        );
        await page.reload();
        await counted(status, '4 entries waiting to sync', '4 سجلات بانتظار المزامنة');
        await page.getByText(t('Pending records'), { exact: true }).click();
        await page
          .getByText('Offline inbox note · ' + t('Pending sync'), { exact: true })
          .waitFor();
        assert.equal(records.entries.length, 0);
        let failedOnce = false;
        await context.route('**/api/entries', async (route) => {
          if (route.request().method() === 'POST' && !failedOnce) {
            failedOnce = true;
            return route.fulfill({ status: 503, json: { error: 'Temporary test outage' } });
          }
          return route.continue();
        });
        await context.setOffline(false);
        const syncButton = status.getByRole('button', { name: t('Sync now') });
        await syncButton.waitFor();
        assert.ok((await syncButton.boundingBox()).height >= 44);
        await syncButton.click();
        await counted(status, '4 entries synced', 'تمت مزامنة 4 سجلات');
        assert.deepEqual(
          records.entries.map((entry) => entry.title),
          ['Offline income', 'Coffee']
        );
        assert.deepEqual(
          records.tasks.map((task) => task.title),
          ['Offline task']
        );
        assert.deepEqual(
          records.inbox.map((note) => note.text),
          ['Offline inbox note']
        );
        await status.getByRole('link', { name: t('Return to workspace') }).click();
        await summary.getByText(t('Synced · works offline'), { exact: true }).waitFor();
        assert.equal(
          await page.evaluate(
            () =>
              Object.keys(localStorage).filter((key) => key.startsWith('yawmeh:offline-entry:'))
                .length
          ),
          0
        );
        await context.setOffline(true);
        if (width <= 700) {
          await page.locator('.phone-add').click();

          await page.locator('[data-action="more"]').click();
          await page
            .locator('.quick-add-dialog')
            .getByRole('button', { name: new RegExp('^' + t('Expense')) })
            .click();
        } else await page.getByRole('button', { name: t('Log expense'), exact: true }).click();
        const dialog = page.getByRole('dialog');
        await dialog.locator('[name=title]').fill('Expense over balance');
        await dialog.locator('[name=amount]').fill('20');
        await dialog.locator('.expense-category-chip').first().click();
        await dialog.getByRole('button', { name: /^(Save transaction|احفظ العملية)$/ }).click();
        if (width <= 700) await page.locator('.toast [data-record-status="device"]').waitFor();
        else
          await visibleStatus(
            page.locator('.toast offline-status-row'),
            'Saved offline · will sync when you’re back online'
          );
        await summary.click();
        await counted(menuStatus, '1 entry waiting to sync', 'سجل واحد بانتظار المزامنة');
        failedOnce = false;
        await context.setOffline(false);
        await menuStatus.getByRole('button', { name: t('Sync now') }).click();
        await counted(menuStatus, '1 entry needs review', 'سجل واحد بحاجة إلى مراجعة');
        const review = page.locator('main').getByRole('region', { name: t('Offline queue') });
        await menuStatus.getByRole('link', { name: t('Review pending records') }).click();
        await summary.click();
        await review.getByText('Expense over balance', { exact: true }).waitFor();
        await review.getByText(/Insufficient spending balance/).waitFor();
        assert.equal(records.entries.length, 2);
        await review.getByRole('button', { name: t('Edit'), exact: true }).click();
        const correction = review.getByRole('form', { name: t('Edit pending record') });
        await correction.getByLabel(t('Description')).fill('Corrected expense');
        await correction.getByLabel(t('Amount ({currency})', { currency: 'USD' })).fill('5');
        await correction.getByRole('button', { name: t('Save correction') }).click();
        await review
          .getByText(t('Pending records ({count})', { count: 1 }), { exact: true })
          .waitFor({ state: 'hidden' });
        assert.deepEqual(
          records.entries.map((entry) => entry.title),
          ['Offline income', 'Coffee', 'Corrected expense']
        );
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          true
        );
        assert.deepEqual(errors, []);
        console.log(`Offline capture and sync passed at ${width}px, ${language}, ${colorScheme}.`);
        await context.close();
      }
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
