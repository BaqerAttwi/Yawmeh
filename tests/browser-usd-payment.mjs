import assert from 'node:assert/strict';
import { once } from 'node:events';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createApp } from '../server/src/app.js';
import { workspaceText } from '../client/src/lib/workspace-text.js';
import { formText } from '../shared/companion-form-language.js';
import { today } from '../shared/domain.js';
import { memoryDatabase } from './helpers/memory-db.js';

const module = process.env.PLAYWRIGHT_MODULE || 'playwright';
const { chromium, webkit } = await import(isAbsolute(module) ? pathToFileURL(module).href : module);
const engine = process.env.LAYOUT_BROWSER || 'chrome';
const browser = await (engine === 'webkit'
  ? webkit.launch()
  : chromium.launch({ channel: engine }));
try {
  for (const width of [360, 1280])
    for (const language of ['en', 'ar'])
      for (const colorScheme of ['light', 'dark']) {
        const user = {
          id: 1,
          name: 'Test member',
          email: 'payments@example.test',
          role: 'user',
          active: true,
          permissions: ['money'],
          current_rate: 89500,
        };
        const records = {
          entries: [
            {
              id: 1,
              user_id: 1,
              title: 'Cash',
              type: 'income',
              currency: 'USD',
              amount: 30,
              saved: 0,
              date: today(),
            },
          ],
        };
        const server = createApp({
          db: memoryDatabase(records, [user]),
          authStore: { session: async () => user, listSessions: async () => [] },
          recoveryOptions: null,
        }).listen(0, '127.0.0.1');
        await once(server, 'listening');
        const url = 'http://127.0.0.1:' + server.address().port;
        const context = await browser.newContext({
          viewport: { width, height: 850 },
          colorScheme,
          reducedMotion: 'reduce',
        });
        try {
          await context.route('https://**/*', (route) => route.abort());
          await context.addCookies([{ name: 'daywell_session', value: 'a'.repeat(64), url }]);
          const t = workspaceText(language),
            form = (label) => formText(label, language);
          const page = await context.newPage(),
            errors = [];
          page.on('pageerror', (error) => errors.push(error.message));
          await page.goto(url + '/?lang=' + language);
          await page.locator('.workspace-page-header').waitFor();
          if (width <= 700) await page.locator('.phone-navigation .sidebar-toggle').click();
          await page.locator('.sidebar [data-tour="nav-money"]').click();
          await page.locator('[data-tour="add-expense"]').click();
          const dialog = page.locator('dialog[open]');
          await dialog.locator('[name=title]').fill('Lira purchase');
          await dialog.locator('[name=currency]').selectOption('LBP');
          await dialog.locator('[name=amount]').fill('100000');
          const save = dialog.getByRole('button', { name: form('Save transaction'), exact: true });
          const pay = dialog.getByRole('button', { name: new RegExp(form('Pay from USD')) });
          await save.click();
          await pay.waitFor();
          assert.match(await pay.innerText(), /\$1\.12/);
          assert.equal(records.entries.length, 1, 'The first click only offers payment');
          await dialog.locator('[name=amount]').fill('200000');
          await pay.waitFor({ state: 'hidden' });
          await dialog.locator('[name=amount]').fill('100000');
          await save.click();
          await pay.click();
          await dialog.waitFor({ state: 'hidden' });
          const entry = records.entries.find((record) => record.title === 'Lira purchase');
          assert.equal(entry.amount, 1.12);
          assert.equal(entry.original_amount, 100000);
          assert.equal(entry.original_currency, 'LBP');
          await page
            .locator('tr')
            .filter({ hasText: 'Lira purchase' })
            .getByText(t('Paid from USD'), { exact: false })
            .waitFor();
          assert.deepEqual(errors, []);
          console.log(
            engine,
            width,
            language,
            colorScheme,
            'confirmed USD payment and original LBP amount'
          );
        } finally {
          await context.close();
          server.closeAllConnections();
          await new Promise((resolve) => server.close(resolve));
        }
      }
} finally {
  await browser.close();
}
