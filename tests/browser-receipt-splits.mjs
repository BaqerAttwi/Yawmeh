import assert from 'node:assert/strict';
import { once } from 'node:events';
import { isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createApp } from '../server/src/app.js';
import { demoData } from '../client/src/features/demo/data.js';
import { workspaceText } from '../client/src/lib/workspace-text.js';
import { memoryDatabase } from './helpers/memory-db.js';
import { entriesWithSplitsSQL } from '../server/src/database/receipt-splits.js';

const module = process.env.PLAYWRIGHT_MODULE || 'playwright';
const { chromium, webkit } = await import(isAbsolute(module) ? pathToFileURL(module).href : module);
const engine = process.env.LAYOUT_BROWSER || 'msedge';
const user = {
  id: 1,
  name: 'Receipt split tester',
  email: 'split@test.local',
  role: 'user',
  active: true,
  last_currency: 'LBP',
  current_rate: 89500,
  permissions: ['money', 'tasks', 'assistant'],
};
const seed = Object.fromEntries(
  Object.entries(demoData())
    .filter(([, value]) => Array.isArray(value))
    .map(([key, rows]) => [key, rows.map((row) => ({ ...row, user_id: 1 }))])
);
const records = {};
const db = memoryDatabase(records, [user]);
const query = db.query;
let schemaMissing = false;
db.query = (sql, args) => {
  if (schemaMissing && sql === entriesWithSplitsSQL) {
    throw Object.assign(new Error("Table 'daywell.entry_splits' doesn't exist"), {
      code: 'ER_NO_SUCH_TABLE',
    });
  }
  return query(sql, args);
};
const server = createApp({
  db,
  authStore: { session: async () => user, listSessions: async () => [] },
  recoveryOptions: null,
}).listen(0, '127.0.0.1');
await once(server, 'listening');
const url = `http://127.0.0.1:${server.address().port}`;
const longItem = 'مجموعة هدايا صغيرة من المتجر لأفراد العائلة';
const renamedItem = 'مجموعة هدايا لأفراد العائلة';
const custom = 'Field supplies';
let browser;

try {
  browser =
    engine === 'webkit'
      ? await webkit.launch()
      : await chromium.launch({ headless: true, channel: engine });
  for (const width of [360, 1280])
    for (const language of ['en', 'ar'])
      for (const colorScheme of ['light', 'dark']) {
        const title = language === 'ar' ? 'دكّان الحيّ' : 'Corner Market';
        user.last_currency = 'LBP';
        for (const key of Object.keys(records)) records[key] = structuredClone(seed[key] || []);
        records.budgets.push({
          ...seed.budgets[0],
          id: 90,
          title: 'Gifts budget',
          category: 'Gifts',
          amount: 1.5,
        });
        records.items.push({ id: 90, user_id: 1, title: 'Supplies', category: custom, amount: 10 });
        const t = workspaceText(language);
        const context = await browser.newContext({
          viewport: { width, height: 850 },
          colorScheme,
          reducedMotion: 'reduce',
          serviceWorkers: 'block',
        });
        await context.route('https://**/*', (route) => route.abort());
        await context.route('**/api/companion/ai', (route) =>
          route.fulfill({ json: { available: true } })
        );
        let scan = 0;
        const requests = [];
        await context.route('**/api/companion/receipt', (route) => {
          requests.push(route.request().postDataJSON().categories);
          const first = scan++ === 0;
          return route.fulfill({
            json: {
              merchant: first ? title : 'Second receipt',
              amount: 12.51,
              currency: 'USD',
              tax: 1.5,
              service: 0.25,
              discount: 1.24,
              taxIncluded: false,
              items: [
                { title: first ? longItem : renamedItem, amount: 6.5, category: 'Shopping' },
                { title: 'Soap', amount: 1.5, category: 'Shopping' },
                { title: 'Book', amount: 4, category: first ? custom : 'Learning' },
              ],
            },
          });
        });
        await context.addInitScript((language) => {
          localStorage.setItem('yawmeh:workspace-language:live:1', language);
          localStorage.setItem('daywell-companion:live:1:language', language);
        }, language);
        await context.addCookies([{ name: 'daywell_session', value: 'a'.repeat(64), url }]);
        const page = await context.newPage(),
          errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await page.goto(url);
        const form = page.locator('dialog[open]');
        const scanButton = t('Scan receipt');
        async function uploadReceipt() {
          await form
            .getByRole('button', { name: language === 'ar' ? 'اختار صورة' : 'Choose photo' })
            .waitFor();
          await page.waitForFunction(
            () =>
              !Array.from(document.querySelectorAll('dialog[open] .companion-tools button')).some(
                (button) => button.disabled
              )
          );
          const png = await page.evaluate(
            () => document.createElement('canvas').toDataURL('image/png').split(',')[1]
          );
          await form
            .locator('.companion-tools input[type=file]')
            .last()
            .setInputFiles({
              name: 'receipt.png',
              mimeType: 'image/png',
              buffer: Buffer.from(png, 'base64'),
            });
          await form.getByRole('region', { name: t('Receipt items') }).waitFor();
        }
        async function go(name) {
          if (width <= 700) await page.locator('.phone-navigation .sidebar-toggle').click();
          if (name === 'Reports') await page.locator('.sidebar [data-tour="nav-reports"]').click();
          else await page.locator('.sidebar').getByRole('button', { name, exact: true }).click();
        }
        await page
          .locator(width <= 700 ? '.phone-add' : '.today-actions [data-tour="today-add"]')
          .click();
        if (width <= 700) await page.locator('[data-action="more"]').click();
        await form
          .locator('.transaction-choices button')
          .filter({ has: page.getByText(t('Expense'), { exact: true }) })
          .click();
        assert.equal(
          await form.locator('.expense-amount-currency [name=currency]').inputValue(),
          'LBP'
        );
        await page.keyboard.press('Escape');
        await form.waitFor({ state: 'hidden' });
        await page
          .locator(width <= 700 ? '.phone-add' : '.today-actions [data-tour="today-add"]')
          .click();
        if (width <= 700) await page.locator('[data-action="more"]').click();
        const firstAction = form.locator('.transaction-choices button').first();
        assert.equal((await firstAction.innerText()).trim(), scanButton);
        await firstAction.click();
        await form.getByRole('button', { name: t('Back'), exact: true }).click();
        await firstAction.click();
        await uploadReceipt();
        assert.ok(requests[0].includes(custom));
        assert.equal(requests[0].includes('Shopping'), false);
        await form.getByText(t('Discount'), { exact: false }).waitFor();
        await form.getByText(t('Tax'), { exact: false }).waitFor();
        await form.getByText(t('Service charge'), { exact: false }).waitFor();
        await form.getByText(t('Adjustment spread across items'), { exact: false }).waitFor();
        assert.equal(await form.locator('.receipt-split-group').count(), 2);
        const group = (category) =>
          form.locator('.receipt-split-group').filter({
            has: page.getByLabel(t('Change category for {category}', { category: t(category) }), {
              exact: true,
            }),
          });
        await group('Shopping').locator('summary').click();
        const split = form.getByRole('group', { name: t('Item {number}', { number: 1 }) });
        assert.equal(await split.getByLabel(t('Item name')).inputValue(), longItem);
        assert.equal(await split.getByLabel(t('Amount'), { exact: true }).inputValue(), '6.78');
        await group('Shopping').locator('.receipt-group-picker select').selectOption('Gifts');
        await group('Gifts').locator('summary').click();
        await group(custom).locator('summary').click();
        const book = form.getByRole('group', { name: t('Item {number}', { number: 3 }) });
        await book.getByLabel(t('Category')).selectOption('Learning');
        await split.getByLabel(t('Amount'), { exact: true }).fill('5.78');
        await form.getByText(t('Still to assign'), { exact: false }).waitFor();
        const save = form.getByRole('button', { name: /^(Save transaction|احفظ العملية)$/ });
        await save.click();
        await form.getByRole('alert').waitFor();
        assert.equal(
          records.entries.some((entry) => entry.title === title),
          false
        );
        await form.getByRole('button', { name: t('Spread the difference across items') }).click();
        await form.getByText(t('Split total matches'), { exact: false }).waitFor();
        assert.equal(await split.getByLabel(t('Amount'), { exact: true }).inputValue(), '6.28');
        assert.equal(
          await form.evaluate((dialog) => dialog.scrollWidth <= dialog.clientWidth + 1),
          true
        );
        await save.click();
        await form.waitFor({ state: 'hidden' });
        const entry = records.entries.find((entry) => entry.title === title);
        assert.equal(entry.amount, 12.51);
        assert.deepEqual(
          records.entry_splits
            .filter((line) => line.entry_id === entry.id)
            .map((line) => [line.amount, line.category]),
          [
            [6.28, 'Gifts'],
            [1.7, 'Gifts'],
            [4.53, 'Learning'],
          ]
        );

        await go('Reports');
        await page.locator('[data-tour="history-tab"]').click();
        const history = page.locator('.history-record').filter({ hasText: title });
        await page.locator('.history-controls select').nth(1).selectOption('Learning');
        await history.getByText(t('Receipt items'), { exact: true }).click();
        await history.getByText(longItem, { exact: true }).waitFor();
        if (process.env.RECEIPT_SCREENSHOT_DIR && width === 360 && colorScheme === 'light') {
          await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
          await page.screenshot({
            path: join(
              process.env.RECEIPT_SCREENSHOT_DIR,
              'yawmeh-saved-receipt-' + language + '.png'
            ),
            style:
              '.history-controls,.insight-pad>.currency-report,.companion-dock,.toast {display:none!important}',
          });
        }
        await history.getByRole('button', { name: t('Edit {name}', { name: title }) }).click();
        await form.getByText(t('Edit receipt items'), { exact: true }).click();
        const firstItem = form.locator('.receipt-edit-items fieldset').first();
        assert.match(await firstItem.locator('legend').innerText(), /6\.28/);
        assert.equal(await firstItem.locator('input[type=number]').count(), 0);
        await firstItem.getByLabel(t('Item name')).fill(renamedItem);
        await firstItem.getByLabel(t('Category')).selectOption(custom);
        await form.getByRole('button', { name: t('Save changes') }).click();
        await form.waitFor({ state: 'hidden' });
        assert.deepEqual(
          records.entry_splits.find((line) => line.entry_id === entry.id),
          {
            entry_id: entry.id,
            line_number: 1,
            amount: 6.28,
            category: custom,
            title: renamedItem,
          }
        );
        assert.equal(records.entries.find((record) => record.id === entry.id).amount, 12.51);

        await go('Money');
        if (width <= 700) await page.locator('.budget-notices-compact summary').click();
        await page
          .locator('.budget-notice')
          .filter({ hasText: 'Gifts budget' })
          .locator('.budget-notice-status')
          .waitFor();
        await page
          .getByRole('group', { name: t('Money views') })
          .getByRole('button', { name: t('Budgets'), exact: true })
          .click();
        await page
          .locator('.item-tile')
          .filter({ hasText: 'Gifts budget' })
          .getByText('$1.70', { exact: false })
          .waitFor();

        await go('Reports');
        await page.locator('.report-details>summary').click();
        await page.locator('.report-details select').first().selectOption('expenses');
        const reportRow = page.locator('.report-details tbody tr').filter({ hasText: custom });
        await reportRow.getByText('$6.28', { exact: true }).waitFor();
        await go('Overview');
        await go('Overview');
        await page
          .locator('.overview-tabs')
          .getByRole('button', { name: t('Today'), exact: true })
          .click();
        if (width <= 700) {
          await page.locator('.phone-add').click();
          await page.locator('[data-action="more"]').click();
          await form
            .locator('.transaction-choices button')
            .filter({ has: page.getByText(t('Expense'), { exact: true }) })
            .click();
        } else
          await page
            .locator('.today-actions .button-row')
            .getByRole('button', { name: t('Log expense'), exact: true })
            .click();
        assert.equal(
          await form.locator('.expense-amount-currency [name=currency]').inputValue(),
          'USD'
        );
        await form.locator('[name=currency]').selectOption('LBP');
        assert.match(
          await form.locator('.expense-amount-currency label').first().innerText(),
          /LBP/
        );
        assert.ok(
          (await form.locator('.expense-amount-currency [name=amount]').boundingBox()).width > 0
        );
        await form.getByRole('button', { name: scanButton, exact: true }).click();
        await uploadReceipt();
        await group(custom).locator('summary').click();
        assert.equal(await split.getByLabel(t('Category')).inputValue(), custom);
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          true
        );
        assert.deepEqual(errors, []);
        await context.close();
        console.log(`Split receipt workflow passed at ${width}px in ${language}, ${colorScheme}.`);
      }
  schemaMissing = true;
  const context = await browser.newContext({ viewport: { width: 360, height: 850 } });
  await context.route('https://**/*', (route) => route.abort());
  await context.addCookies([{ name: 'daywell_session', value: 'a'.repeat(64), url }]);
  const page = await context.newPage();
  await page.goto(url);
  const response = await context.request.get(url + '/api/data');
  assert.equal(response.status(), 503);
  assert.equal((await response.json()).code, 'RECEIPT_SCHEMA_MISSING');
  await page
    .getByRole('alert')
    .filter({ hasText: 'The workspace needs a database update for receipt items.' })
    .waitFor();
  await context.close();
  console.log('The missing receipt table shows a visible workspace setup error.');
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
