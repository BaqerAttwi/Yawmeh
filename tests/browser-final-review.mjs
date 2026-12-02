import assert from 'node:assert/strict';
import { openCompanionMore } from './helpers/companion-tools.mjs';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { createApp } from '../server/src/app.js';
import { demoData } from '../client/src/features/demo/data.js';
import { workspaceText } from '../client/src/lib/workspace-text.js';
import { memoryDatabase } from './helpers/memory-db.js';

const module = process.env.PLAYWRIGHT_MODULE || 'playwright';
const { chromium } = await import(isAbsolute(module) ? pathToFileURL(module).href : module);
const user = {
  id: 1,
  name: 'Review Tester',
  email: 'final-review@test.local',
  role: 'user',
  active: true,
  permissions: ['money', 'tasks', 'assistant'],
  current_rate: 89000,
};
const longTitle =
  'تسوية مصروفات المشروع المشترك ومراجعة الفواتير والمشتريات مع الفريق قبل إغلاق الحسابات الشهرية';
const data = demoData(),
  date = data.entries[3].date;
const seed = Object.fromEntries(
  Object.entries(data)
    .filter(([, rows]) => Array.isArray(rows))
    .map(([key, rows]) => [key, rows.map((row) => ({ ...row, user_id: 1 }))])
);
for (const entry of seed.entries) entry.exchange_rate = user.current_rate;
const lastDay = new Date(date.slice(0, 7) + '-01T00:00:00Z');
lastDay.setUTCDate(0);
const priorEnd = lastDay.toISOString().slice(0, 10);
seed.entries.push(
  {
    ...seed.entries[3],
    id: 901,
    title: longTitle,
    amount: 987654321,
    currency: 'USD',
    exchange_rate: 89000,
  },
  {
    ...seed.entries[3],
    id: 902,
    title: 'مصروف بالليرة اللبنانية',
    amount: 987654321,
    currency: 'LBP',
    exchange_rate: 89000,
  },
  { ...seed.entries[3], id: 904, date: priorEnd, amount: 987654321, currency: 'USD' }
);
seed.budgets.push({
  ...seed.budgets[0],
  id: 903,
  title: longTitle,
  start: date,
  end: date,
  amount: 50,
});
seed.budgets.push({
  ...seed.budgets[0],
  id: 904,
  title: longTitle,
  start: priorEnd.slice(0, 7) + '-01',
  end: priorEnd,
  amount: 100,
});
seed.goals = [
  {
    id: 1,
    user_id: 1,
    title: longTitle,
    target_amount: 987654321,
    monthly_amount: 100,
    target_date: null,
  },
];
seed.subscriptions[0] = { ...seed.subscriptions[0], title: longTitle, amount: 987654321 };
const records = {};
const server = createApp({
  db: memoryDatabase(records, [user]),
  authStore: { session: async () => user, listSessions: async () => [] },
  recoveryOptions: null,
}).listen(0, '127.0.0.1');
await once(server, 'listening');
const url = `http://127.0.0.1:${server.address().port}`;
const zooms = (process.env.REVIEW_ZOOM || '1,2').split(',').map(Number);
const widths = (process.env.REVIEW_WIDTH || '360,1280').split(',').map(Number);
const languages = (process.env.REVIEW_LANGUAGE || 'en,ar').split(',');
const schemes = (process.env.REVIEW_SCHEME || 'light,dark').split(',');

function resetRecords(populated) {
  for (const key of Object.keys(records))
    records[key] = populated ? structuredClone(seed[key] || []) : [];
}

async function openContext(browser, { zoom, width, scheme }) {
  const options = {
    viewport: { width, height: 900 },
    colorScheme: scheme,
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  };
  if (zoom === 1) return { context: await browser.newContext(options), cleanup: async () => {} };
  const tempRoot = resolve(tmpdir());
  const profile = await mkdtemp(join(tempRoot, 'yawmeh-edge-review-'));
  assert.equal(dirname(profile), tempRoot);
  const cleanup = () =>
    rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
  try {
    await mkdir(join(profile, 'Default'));
    // Chromium stores the default partition's browser zoom in the profile.
    await writeFile(
      join(profile, 'Default', 'Preferences'),
      JSON.stringify({ partition: { default_zoom_level: { x: Math.log(zoom) / Math.log(1.2) } } })
    );
    const context = await chromium.launchPersistentContext(profile, {
      ...options,
      headless: true,
      channel: 'msedge',
    });
    return { context, cleanup };
  } catch (error) {
    await cleanup();
    throw error;
  }
}

let browser;
try {
  if (zooms.includes(1)) browser = await chromium.launch({ headless: true, channel: 'msedge' });
  for (const zoom of zooms)
    for (const width of widths)
      for (const language of languages)
        for (const scheme of schemes) {
          const t = workspaceText(language),
            mobile = width / zoom <= 700;
          const scenario = `${width}px ${language} ${scheme} ${zoom * 100}% zoom`;
          resetRecords(true);
          const { context, cleanup } = await openContext(browser, { zoom, width, scheme });
          try {
            await context.route('https://**/*', (route) => route.abort());
            await context.route('**/api/companion/ai', (route) =>
              route.fulfill({ json: { available: true } })
            );
            await context.route('**/api/companion/receipt', (route) =>
              route.fulfill({ json: { merchant: longTitle, amount: 987654321, currency: 'LBP' } })
            );
            await context.addInitScript((language) => {
              localStorage.setItem('yawmeh:workspace-language:live:1', language);
              localStorage.setItem('daywell-companion:live:1:language', language);
            }, language);
            await context.addCookies([{ name: 'daywell_session', value: 'a'.repeat(64), url }]);
            const page = context.pages()[0] || (await context.newPage());
            page.setDefaultTimeout(12000);
            const errors = [];
            page.on('pageerror', (error) => errors.push(error.message));
            await page.goto(url);
            assert.deepEqual(
              await page.evaluate(() => [innerWidth, devicePixelRatio, visualViewport.scale]),
              [width / zoom, zoom, 1],
              scenario
            );
            async function fits(name, locator) {
              await locator.waitFor();
              const bounds = await locator.evaluate((element) => {
                const { left, right, width } = element.getBoundingClientRect();
                return {
                  left,
                  right,
                  width,
                  window: innerWidth,
                  page: document.documentElement.scrollWidth,
                };
              });
              if (!(
                bounds.width > 0 &&
                bounds.left >= -1 &&
                bounds.right <= bounds.window + 1 &&
                bounds.page <= bounds.window + 1
              )) {
                const overflowing = await page.evaluate(() =>
                  [...document.querySelectorAll('body *')]
                    .flatMap((node) => {
                      const box = node.getBoundingClientRect();
                      const parent = node.parentElement;
                      if (!box.width || (box.right <= innerWidth + 1 && box.left >= -1) || !parent)
                        return [];
                      return [
                        {
                          node: node.tagName,
                          classes: node.getAttribute('class'),
                          text: node.textContent.trim().slice(0, 40),
                          left: box.left,
                          right: box.right,
                        },
                      ];
                    })
                    .slice(0, 24)
                );
                assert.fail(`${scenario} ${name} ${JSON.stringify({ bounds, overflowing })}`);
              }
            }
            async function within(name, child, parent) {
              const [a, b] = await Promise.all([child.boundingBox(), parent.boundingBox()]);
              assert.ok(
                a && b && a.x >= b.x - 1 && a.x + a.width <= b.x + b.width + 1,
                `${scenario} ${name} ${JSON.stringify([a, b])}`
              );
            }
            async function go(name) {
              if (mobile) await page.locator('.phone-navigation .sidebar-toggle').click();
              if (name === 'Reports')
                await page.locator('.sidebar [data-tour="nav-reports"]').click();
              else
                await page.locator('.sidebar').getByRole('button', { name, exact: true }).click();
            }
            const tab = (name) =>
              page
                .locator('.overview-tabs')
                .getByRole('button', { name: t(name), exact: true })
                .click();
            const dashboard = page.locator('.monthly-money-dashboard-layout');
            const insight = page.locator('.budget-notice').filter({ hasText: longTitle }).last();
            assert.equal(await page.locator('.budget-notices').count(), 0);
            await tab('Dashboard');
            if (mobile) await page.locator('.budget-notices-compact summary').click();
            await fits('Dashboard', dashboard);
            const spending = dashboard.locator('.money-period-summary dd').first();
            assert.match(await spending.textContent(), /\$9\d\d,\d{3},\d{3}\.\d{2}/);
            await within('large USD total', spending, dashboard.locator('.money-period-summary'));
            await fits('Insights budget alert', insight);
            await within('long alert title', insight.locator('.budget-notice-status'), insight);

            await tab('Weekly review');
            const weekly = page.locator('.weekly-review .currency-report');
            await weekly.getByRole('combobox').selectOption('LBP');
            const weeklySummary = weekly.locator('.money-period-summary');
            await fits('Weekly review', weeklySummary);
            await weeklySummary.getByRole('heading', { name: /LBP/ }).waitFor();
            const weeklySpend = weeklySummary.locator('dd').first();
            assert.match(
              await weeklySpend.textContent(),
              /LBP[\s\u00a0]+\d{1,3},\d{3},\d{3},\d{3},\d{3}/
            );
            await within('large LBP total', weeklySpend, weeklySummary);

            await go('Reports');
            await page.locator('.report-details>summary').click();
            const detail = page.locator('.report-details'),
              report = detail.locator('.money-period-summary');
            await detail.locator('select').first().selectOption('cash-flow');
            await detail.getByRole('combobox', { name: t('Report currency') }).selectOption('LBP');
            await report.getByRole('heading', { name: /LBP/ }).waitFor();
            await fits('Reports cash flow', report);
            await within('report amount', report.locator('dd').first(), report);
            await detail.locator('select').first().selectOption('budgets');
            await detail
              .getByRole('combobox', { name: t('Period'), exact: true })
              .selectOption('last-month');
            await fits('Reports budget summary', report);
            await within(
              'budget report title',
              report.locator('.report-period-budget-title'),
              report
            );
            await fits('reports budget table', detail.locator('.report-table-wrap'));

            const launch = () => page.locator('.companion-launcher').click();
            const chat = page.locator('.companion-chat-panel'),
              form = page.locator('dialog[open]');
            await launch();
            await fits('Companion welcome', chat);
            const question = chat.locator('#companion-question');
            await question.fill(`Rename expense "${longTitle}" to ${longTitle} المحدّثة`);
            await question.press('Enter');
            const draft = chat.locator('.companion-reply').last().locator('.companion-draft');
            await fits('Companion proposed edit card', draft);
            await within('draft badge', draft.locator('.record-status'), draft);
            await chat
              .getByRole('button', {
                name: language === 'ar' ? 'راجع التغيير' : 'Review change',
                exact: true,
              })
              .click();
            await fits('proposed-edit dialog', form);
            await within(
              'proposed-edit confirmation',
              form.locator('.modal-footer .primary'),
              form
            );
            const cancel = form.getByRole('button', { name: t('Cancel'), exact: true });
            await within('proposed-edit cancellation', cancel, form);
            await cancel.click();

            async function companionAdd() {
              await launch();
              await openCompanionMore(page);
              await chat.locator('.companion-bottom-tools button').nth(2).click();
            }
            if (mobile) {
              await page.locator('.phone-add').click();
              await page.locator('[data-action="more"]').click();
              await fits('phone Quick Add', form);
              await form.getByRole('button', { name: new RegExp(t('Expense')) }).click();
            } else {
              await companionAdd();
              await chat
                .locator('.companion-add-grid')
                .getByRole('button', { name: language === 'ar' ? 'مصروف' : 'Expense', exact: true })
                .click();
            }
            await fits('Quick Add form', form);
            await within('Quick Add confirmation', form.locator('.modal-footer .primary'), form);
            await form.locator('.modal-heading button.icon-button').click();

            await companionAdd();
            const png = await page.evaluate(
              () => document.createElement('canvas').toDataURL('image/png').split(',')[1]
            );
            await chat
              .locator('input[type=file]')
              .last()
              .setInputFiles({
                name: 'receipt.png',
                mimeType: 'image/png',
                buffer: Buffer.from(png, 'base64'),
              });
            await fits('Receipt review', form);
            assert.equal(await form.locator('[name=title]').inputValue(), longTitle);
            assert.equal(await form.locator('[name=amount]').inputValue(), '987654321');
            await within('receipt confirmation', form.locator('.modal-footer .primary'), form);
            await form.locator('.modal-heading button.icon-button').click();
            await go('Money');
            const receipt = page
              .locator('.money-review[open] .money-review-row')
              .filter({ hasText: longTitle })
              .first();
            await fits('long receipt title', receipt);
            await within('receipt title', receipt.locator('strong'), receipt);
            const moneyTab = (name) =>
              page
                .getByRole('group', { name: t('Money views') })
                .getByRole('button', { name: t(name), exact: true })
                .click();
            await moneyTab('Goals');
            const forecast = page.locator('section.card').filter({
              has: page.getByRole('heading', {
                name: t('When could you reach your goals?'),
                exact: true,
              }),
            });
            await fits('Insights savings forecast', forecast);
            await within(
              'long forecast title',
              forecast.getByRole('heading', { name: longTitle, exact: true }),
              forecast
            );
            await moneyTab('Subscriptions');
            const subscription = page
              .locator('.subscription-review-row')
              .filter({ hasText: longTitle });
            await fits('Insights subscription projection', subscription);

            resetRecords(false);
            await page.reload();
            const next = page.locator('.today-next-empty');
            await next.getByText(t('No upcoming tasks'), { exact: true }).waitFor();
            await page.getByRole('button', { name: t('Add my first task'), exact: true }).click();
            await form.waitFor();
            await form.locator('.modal-heading button.icon-button').click();
            await tab('Dashboard');
            await fits('empty Dashboard', dashboard);
            await dashboard.getByText(t('No limit'), { exact: true }).waitFor();
            assert.equal(await page.locator('.budget-notice').count(), 0);
            await tab('Weekly review');
            await fits('empty Weekly review', weeklySummary);
            await page.getByText(t('No purchases recorded this week.'), { exact: true }).waitFor();
            await go('Reports');
            await page
              .getByText(t('No income or expenses recorded for this period.'), { exact: true })
              .waitFor();
            await fits('empty Reports', page.locator('.report-overview'));

            await page.waitForFunction(
              () =>
                navigator.serviceWorker.controller && localStorage.getItem('yawmeh:offline-account')
            );
            const menu = page.locator('.sync-menu');
            await menu.locator('summary').first().click();
            await fits('empty sync menu', menu.locator('offline-status-row'));
            await menu.getByText(t('All entries synced'), { exact: true }).waitFor();
            await context.setOffline(true);
            await menu.getByText(t('You’re offline'), { exact: true }).waitFor();
            await page.reload();
            await page.getByRole('heading', { name: t('Offline capture') }).waitFor();
            const offline = page.locator('#entry');
            await fits('empty Offline Capture', offline);
            await offline.getByLabel(t('Description')).fill(longTitle);
            await offline.getByLabel(t('Amount')).fill('987654321');
            await offline
              .getByRole('button', { name: t('Save on this device'), exact: true })
              .click();
            await fits('Offline Capture save status', offline.locator('offline-status-row'));
            await offline
              .getByText(t('Saved offline · will sync when you’re back online'), { exact: true })
              .waitFor();
            await context.setOffline(false);
            await page
              .locator('#pending')
              .getByText(language === 'ar' ? 'سجل واحد بحاجة إلى مراجعة' : '1 entry needs review', {
                exact: true,
              })
              .waitFor();
            await fits('offline rejected entry', page.locator('#pending'));
            assert.deepEqual(errors, []);
            console.log(`Final review passed at ${scenario}.`);
          } finally {
            await context.close();
            await cleanup();
          }
        }
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
