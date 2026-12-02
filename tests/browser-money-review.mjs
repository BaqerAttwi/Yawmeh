import assert from 'node:assert/strict';
import { openCompanionMore } from './helpers/companion-tools.mjs';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createApp } from '../server/src/app.js';
import { demoData } from '../client/src/features/demo/data.js';
import { workspaceText } from '../client/src/lib/workspace-text.js';
import { memoryDatabase } from './helpers/memory-db.js';
import { addDays } from '../shared/planner.js';

const module = process.env.PLAYWRIGHT_MODULE || 'playwright';
const { chromium, webkit } = await import(isAbsolute(module) ? pathToFileURL(module).href : module);
const engine = process.env.LAYOUT_BROWSER || 'msedge';
const user = {
  id: 1,
  name: 'Review Tester',
  email: 'review@test.local',
  role: 'user',
  active: true,
  permissions: ['money', 'tasks', 'assistant'],
  current_rate: 89000,
};
const data = demoData();
const records = Object.fromEntries(
  Object.entries(data)
    .filter(([, value]) => Array.isArray(value))
    .map(([key, value]) => [key, value.map((row) => ({ ...row, user_id: 1 }))])
);
records.entries.push({
  ...records.entries[3],
  id: 999,
  title: 'Old Other expense',
  category: 'Other',
});
const legacy = {
  ...records.entries[3],
  id: 1000,
  title: 'Expense awaiting category',
  category: 'Other',
  category_review_requested: true,
  reviewed: false,
};
records.entries.push(legacy);
const reportDate = '2024-01-15';
const reportCategories = [
  'Other',
  'Small category',
  'Category three',
  'Category four',
  'Category five',
  'Category six',
  'Category seven',
  'فئة طويلة للمصاريف المشتركة بين أفراد العيلة',
];
for (const [index, category] of reportCategories.entries()) {
  records.entries.push({
    ...records.entries[3],
    id: 1100 + index,
    title: 'Report example ' + index,
    amount: index + 1,
    category,
    date: reportDate,
    currency: 'USD',
  });
}
for (let index = 0; index < 10; index++) {
  records.entries.push({
    ...records.entries[3],
    id: 1200 + index,
    title: 'Frequent example ' + index,
    amount: 1,
    category: 'Frequent category',
    date: '2024-01-14',
    currency: 'USD',
  });
}
for (let index = 0; index < 12; index++) {
  records.entries.push({
    ...records.entries[3],
    id: 1300 + index,
    title: 'Other example ' + index,
    amount: 1,
    category: 'Other',
    date: '2024-01-14',
    currency: 'USD',
  });
}
const server = createApp({
  db: memoryDatabase(records, [user]),
  authStore: { session: async () => user, listSessions: async () => [] },
  recoveryOptions: null,
}).listen(0, '127.0.0.1');
await once(server, 'listening');
const url = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser =
    engine === 'webkit'
      ? await webkit.launch()
      : await chromium.launch({ headless: true, channel: engine });
  for (const width of [1280, 360])
    for (const language of ['en', 'ar'])
      for (const colorScheme of ['light', 'dark']) {
        const t = workspaceText(language);
        const existing = records.entries.find((entry) => entry.id === legacy.id);
        Object.assign(existing, { reviewed: false, category_review_requested: true });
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
        const title = `Receipt queue ${width} ${language} ${colorScheme}`;
        await context.route('**/api/companion/receipt', (route) =>
          route.fulfill({ json: { merchant: title, amount: 12.5, currency: 'USD' } })
        );
        if (language === 'ar')
          await context.addInitScript(() =>
            localStorage.setItem('yawmeh:workspace-language:live:1', 'ar')
          );
        await context.addInitScript(
          (language) => localStorage.setItem('daywell-companion:live:1:language', language),
          language
        );
        await context.addCookies([{ name: 'daywell_session', value: 'a'.repeat(64), url }]);
        const page = await context.newPage(),
          errors = [],
          scripts = new Set();
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('request', (request) => {
          if (request.resourceType() === 'script') scripts.add(new URL(request.url()).pathname);
        });
        await page.goto(url);
        const today = page.locator('.today-screen');
        await today.getByText(t('Spending money'), { exact: true }).first().waitFor();
        assert.equal(
          await today
            .getByText(t('Spending money'), { exact: true })
            .filter({ visible: true })
            .count(),
          1
        );
        assert.equal(await today.locator('[data-tour="today-add"]').count(), width === 360 ? 0 : 1);
        assert.equal((await today.locator('.first-record .empty button').count()) <= 1, true);
        assert.ok(
          ![...scripts].some((path) => /\/(?:RechartsViews|MonthlyMoney)-/.test(path)),
          'Today requested a chart chunk'
        );
        const form = page.locator('dialog[open]');
        const draftStatus = form.locator('.modal-heading [data-record-status="draft"]');
        const savedDraft = t('Saved drafts ({count}) · Review', { count: 1 });
        const openAdd = async () => {
          await page
            .locator(width === 360 ? '.phone-add' : '.today-actions [data-tour="today-add"]')
            .click();
          if (width === 360) await page.locator('[data-action="more"]').click();
        };
        await openAdd();
        assert.equal(await draftStatus.count(), 0);
        const actions = await form.locator('.transaction-choices strong').allTextContents();
        assert.equal(actions[actions.indexOf(t('Expense')) + 1], t('Bill or subscription'));
        await form.getByText(t('Salary or any money you received'), { exact: true }).waitFor();
        await form
          .getByRole('button', { name: new RegExp('^' + t('Bill or subscription')) })
          .click();
        await form.locator('input[name="renewal"]').waitFor();
        await page.keyboard.press('Escape');
        await openAdd();
        await form.getByRole('button', { name: new RegExp('^' + t('Income')) }).click();
        await form
          .getByPlaceholder(
            language === 'ar' ? 'معاش أو أي مصاري قبضتها' : 'Salary or any money you received'
          )
          .waitFor();
        await page.keyboard.press('Escape');
        async function status(container, state, label) {
          const chip = container
            .locator(`[data-record-status="${state}"]`)
            .filter({ hasText: t(label) });
          await chip.waitFor();
          assert.equal(await chip.locator('svg').getAttribute('aria-hidden'), 'true');
        }
        async function keyboard(height) {
          await page.evaluate((height) => {
            Object.defineProperty(window.visualViewport, 'height', {
              configurable: true,
              get: () => height,
            });
            window.visualViewport.dispatchEvent(new Event('resize'));
          }, height);
        }
        await page.locator('.companion-launcher').click();
        if (width === 360) {
          const panel = page.locator('.companion-chat-panel');
          await page.waitForFunction(() => {
            const panel = document.querySelector('.companion-chat-panel').getBoundingClientRect();
            const bar = document.querySelector('.phone-navigation');
            return panel.bottom <= innerHeight && getComputedStyle(bar).visibility === 'hidden';
          });
          await keyboard(300);
          await panel.and(page.locator('.companion-keyboard-open')).waitFor();
          const composer = await panel.locator('.companion-composer').boundingBox();
          assert.ok(composer.y + composer.height <= 300);
          await keyboard(850);
        }
        const beforeHelp = records.entries.length;
        const message = page.locator('#companion-question');
        await message.fill(language === 'ar' ? 'وين قائمة المراجعة؟' : 'Where is Needs review?');
        await message.press('Enter');
        await page
          .locator('.companion-reply-sections')
          .getByText(language === 'ar' ? 'كمّل الإيصالات المصوّرة' : 'Finish scanned receipt', {
            exact: false,
          })
          .waitFor();
        assert.equal(records.entries.length, beforeHelp);
        await openCompanionMore(page);
        await page.locator('.companion-bottom-tools button').nth(2).click();
        const photo = page.locator('.companion-tools input[type=file]').last();
        const png = await page.evaluate(
          () => document.createElement('canvas').toDataURL('image/png').split(',')[1]
        );
        await photo.setInputFiles({
          name: 'receipt.png',
          mimeType: 'image/png',
          buffer: Buffer.from(png, 'base64'),
        });
        await form.waitFor();
        await draftStatus.getByText(savedDraft, { exact: true }).waitFor();
        assert.equal(await form.locator('[name=title]').inputValue(), title);
        assert.equal(await form.locator('[name=amount]').inputValue(), '12.5');
        await form.locator('.modal-heading button.icon-button').click();
        assert.equal(records.entries.filter((entry) => entry.title === title).length, 0);
        await openAdd();
        await draftStatus.getByText(savedDraft, { exact: true }).waitFor();
        await form.getByRole('button', { name: new RegExp('^' + t('Expense')) }).click();
        await draftStatus.getByText(savedDraft, { exact: true }).waitFor();
        await page.keyboard.press('Escape');
        await page.reload();
        if (width <= 700) await page.locator('[data-phone-page="money"]').click();
        else await page.locator('.sidebar [data-tour="nav-money"]').click();
        const finish = t('Finish scanned receipt ({count})', { count: 1 });
        const queue = page.locator('.money-review').filter({ hasText: t('Needs review') });
        const receipts = page.locator('.money-review').filter({ hasText: finish });
        assert.equal(await receipts.getAttribute('open'), '');
        assert.equal(await queue.getByText('Old Other expense', { exact: true }).count(), 0);
        await receipts.getByRole('button', { name: t('Review receipt'), exact: true }).click();
        await draftStatus.getByText(savedDraft, { exact: true }).waitFor();
        assert.equal(await form.locator('[name=title]').inputValue(), title);
        assert.equal(await form.locator('[name=category]:checked').count(), 0);
        assert.equal(
          await form.locator('.expense-category-chips').first().locator('input').count(),
          6
        );
        assert.equal(
          await form.locator('.expense-category-chip').first().innerText(),
          'Frequent category'
        );
        await form.getByRole('button', { name: /^(Save transaction|احفظ العملية)$/ }).click();
        assert.equal(
          records.entries.some((item) => item.title === title),
          false
        );
        await form.locator('.expense-category-chip').first().click();
        await form.getByRole('button', { name: /^(Save transaction|احفظ العملية)$/ }).click();
        await form.waitFor({ state: 'hidden' });
        await status(page.locator('.toast'), 'workspace', 'Saved to workspace');
        assert.equal(
          await page.locator('.toast [data-record-status="workspace"]').evaluate((chip) => {
            const probe = document.createElement('span');
            Object.assign(probe.style, {
              backgroundColor: 'var(--success-soft)',
              borderColor: 'var(--success)',
              color: 'var(--text)',
            });
            chip.append(probe);
            const actual = getComputedStyle(chip),
              expected = getComputedStyle(probe);
            const matches =
              actual.backgroundColor === expected.backgroundColor &&
              actual.borderBlockStartColor === expected.borderBlockStartColor &&
              actual.color === expected.color;
            probe.remove();
            return matches;
          }),
          true
        );
        assert.equal(records.entries.filter((entry) => entry.title === title).length, 1);
        await receipts.waitFor({ state: 'hidden' });
        const row = queue.locator('.money-review-row').filter({ hasText: legacy.title });
        if ((await queue.getAttribute('open')) === null) await queue.locator('summary').click();
        await row.getByRole('button', { name: t('Review category'), exact: true }).click();
        assert.equal(await form.locator('[name=category]').inputValue(), 'Other');
        await form.getByRole('button', { name: t('Confirm review'), exact: true }).click();
        await row.waitFor({ state: 'hidden' });
        const entry = records.entries.find((item) => item.title === title);
        assert.equal(records.entries.find((item) => item.id === legacy.id).reviewed, true);
        assert.equal(entry.category_review_requested, undefined);
        assert.equal(entry.amount, 12.5);
        await page
          .locator('.transaction-register .card-heading')
          .getByRole('button', { name: t('Expense'), exact: true })
          .click();
        const deliberateOther = 'Intentional Other ' + title;
        await form.locator('[name=title]').fill(deliberateOther);
        await form.locator('[name=amount]').fill('1.25');
        const other = form
          .locator('.expense-category-chip')
          .filter({ has: page.locator('input[value=Other]') });
        assert.equal(await other.count(), 0);
        await form.getByRole('button', { name: t('More'), exact: true }).click();
        assert.equal(
          await form.locator('.expense-category-chip input').last().getAttribute('value'),
          'Other'
        );
        await other.click();
        await form.getByRole('button', { name: /^(Save transaction|احفظ العملية)$/ }).click();
        await form.waitFor({ state: 'hidden' });
        assert.equal(await queue.getByText(deliberateOther, { exact: true }).count(), 0);
        assert.equal(
          records.entries.find((item) => item.title === deliberateOther)?.category_review_requested,
          undefined
        );

        await page.locator('.companion-launcher').click();
        await message.fill(`Rename expense "${title}" to ${title} updated`);
        await message.press('Enter');
        await status(page.locator('.companion-reply').last(), 'draft', 'Draft to review');
        await page
          .getByRole('button', {
            name: language === 'ar' ? 'راجع التغيير' : 'Review change',
            exact: true,
          })
          .click();
        await status(form.locator('.modal-heading'), 'draft', 'Draft to review');
        assert.equal(entry.title, title);
        if (width === 360) {
          await keyboard(300);
          await form.and(page.locator('.record-review-keyboard')).waitFor();
          const submit = await form.locator('.modal-footer .primary').boundingBox();
          assert.ok(submit.y >= 0 && submit.y + submit.height <= 300);
        }
        await form
          .getByRole('button', {
            name: language === 'ar' ? 'أكّد التغيير' : 'Confirm change',
            exact: true,
          })
          .click();
        await form.waitFor({ state: 'hidden' });
        if (width === 360) await keyboard(850);
        await status(page.locator('.toast'), 'workspace', 'Saved to workspace');
        await page.locator('.companion-launcher').click();
        await status(page.locator('.companion-reply').last(), 'workspace', 'Saved to workspace');

        await page.locator('.companion-panel-header button').last().click();
        if (width === 360) await page.locator('.phone-navigation .sidebar-toggle').click();
        await page.locator('.sidebar [data-tour="nav-reports"]').click();
        const report = page.locator('.report-overview');
        await report.getByRole('combobox', { name: t('Overview period') }).selectOption('date');
        await report.locator('input[type=date]').fill(reportDate);
        const statement = report.getByRole('region', { name: t('Money statement'), exact: true });
        const totals = statement.getByRole('table', { name: t('Statement totals'), exact: true });
        assert.deepEqual(await totals.locator('tbody td').allTextContents(), [
          '$0.00',
          '$36.00',
          '$0.00',
          '$0.00',
          '-$36.00',
        ]);
        assert.equal(
          (await statement.locator('.statement-summary').textContent()).replace(
            /[\u2066\u2069]/g,
            ''
          ),
          t('You spent {amount}.', { amount: '$36.00' })
        );
        assert.equal(
          await statement.locator('.statement-spending details[open]').count(),
          width === 360 ? 3 : 8
        );
        await statement.getByText('Report example 7', { exact: true }).waitFor();
        assert.equal(await statement.locator('.statement-spent-total bdi').textContent(), '$36.00');
        assert.ok(
          await statement.evaluate(
            (node) =>
              node.getBoundingClientRect().width <= innerWidth &&
              [...node.querySelectorAll('.statement-table-wrap')].every(
                (wrap) => wrap.getBoundingClientRect().width <= innerWidth
              )
          )
        );
        const download = page.waitForEvent('download');
        await report.getByRole('button', { name: t('Export statement') }).click();
        const downloaded = await download;
        assert.equal(
          downloaded.suggestedFilename(),
          `yawmeh-statement-${reportDate}-${reportDate}.csv`
        );
        assert.match(
          await readFile(await downloaded.path(), 'utf8'),
          /"2024-01-15","Report example 7",8/
        );
        const categories = report.locator('.report-spending-categories');
        await categories.waitFor();
        assert.deepEqual(await categories.locator('dt').allTextContents(), [
          ...reportCategories.slice(2).reverse(),
          t('Other'),
        ]);
        assert.deepEqual(await categories.locator('dd bdi:first-child').allTextContents(), [
          '$8.00',
          '$7.00',
          '$6.00',
          '$5.00',
          '$4.00',
          '$3.00',
          '$3.00',
        ]);
        const percent = new Intl.NumberFormat(language === 'ar' ? 'ar-LB' : 'en', {
          style: 'percent',
          maximumFractionDigits: 1,
        });
        assert.deepEqual(
          await categories.locator('.report-category-share').allTextContents(),
          [8, 7, 6, 5, 4, 3, 3].map((amount) => percent.format(amount / 36))
        );
        assert.equal(await report.locator('.report-metrics').count(), 0);
        assert.equal(
          await categories.evaluate((node) =>
            node.previousElementSibling.matches('.money-statement')
          ),
          true
        );
        assert.equal(
          await categories.evaluate((node) =>
            Boolean(node.nextElementSibling.querySelector('.report-review-chart'))
          ),
          true
        );
        await report.locator('.recharts-surface').first().waitFor();
        assert.ok(
          [...scripts].some((path) => /\/RechartsViews-/.test(path)),
          'Reports did not load its chart chunk'
        );

        if (width === 360) {
          await page.locator('.phone-add').click();
          await page.locator('[data-action="more"]').click();
          assert.equal(await draftStatus.count(), 0);
          await form.getByRole('button', { name: new RegExp('^' + t('Expense')) }).click();
        } else {
          await page.locator('.companion-launcher').click();
          await openCompanionMore(page);
          await page.locator('.companion-bottom-tools button').nth(2).click();
          await page
            .locator('.companion-add-grid')
            .getByRole('button', { name: language === 'ar' ? 'مصروف' : 'Expense', exact: true })
            .click();
        }
        assert.equal(await draftStatus.count(), 0);
        await form.locator('[name=title]').fill(`Offline ${title}`);
        await form.locator('[name=amount]').fill('2.50');
        await form.locator('.expense-category-chip').first().click();
        await context.setOffline(true);
        await form.getByRole('button', { name: /^(Save transaction|احفظ العملية)$/ }).click();
        await form.waitFor({ state: 'hidden' });
        await status(page.locator('.toast'), 'device', 'Saved on this device');
        assert.equal(
          records.entries.some((item) => item.title === `Offline ${title}`),
          false
        );
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          true
        );
        assert.deepEqual(errors, []);
        console.log(
          `Companion review, Quick Add, and receipts passed at ${width}px in ${language}, ${colorScheme}.`
        );
        await context.close();
      }
  if (process.env.VITE_PUBLIC_DEMO === 'true') {
    const demo = await browser.newPage({ viewport: { width: 360, height: 850 } });
    await demo.goto(url + '/sign-in?lang=en');
    await demo.getByRole('button', { name: 'Try admin demo', exact: true }).click();
    await demo.locator('[data-phone-page="money"]').click();
    await demo.getByRole('button', { name: 'Edit Monthly salary', exact: true }).click();
    const dialog = demo.getByRole('dialog', { name: 'Edit transaction', exact: true });
    const date = dialog.locator('input[name=date]');
    const salary = await demo.evaluate(() =>
      JSON.parse(localStorage.getItem('daywell-demo')).entries.find(
        (entry) => entry.title === 'Monthly salary'
      )
    );
    assert.equal(await date.inputValue(), salary.date);
    const max = await date.getAttribute('max');
    await date.fill(addDays(max, 1));
    assert.equal(await date.evaluate((input) => input.validity.rangeOverflow), true);
    const corrected = addDays(salary.date, -1);
    await date.fill(corrected);
    await dialog.getByRole('button', { name: 'Save changes', exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
    const saved = await demo.evaluate(() =>
      JSON.parse(localStorage.getItem('daywell-demo')).entries.find(
        (entry) => entry.title === 'Monthly salary'
      )
    );
    assert.deepEqual(saved, { ...salary, date: corrected, category_review_requested: false });
    await demo.close();
    console.log('Editing a saved transaction date passed in the phone demo.');
  }
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
