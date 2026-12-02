import { workspaceText } from '../client/src/lib/workspace-text.js';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createApp } from '../server/src/app.js';
import { demoData } from '../client/src/features/demo/data.js';
import { memoryDatabase } from './helpers/memory-db.js';

const module = process.env.PLAYWRIGHT_MODULE || 'playwright';
const { chromium, webkit } = await import(isAbsolute(module) ? pathToFileURL(module).href : module);
const user = {
  id: 1,
  name: 'Chart Tester',
  email: 'charts@test.local',
  role: 'user',
  active: true,
  permissions: ['money', 'tasks'],
  current_rate: 89000,
};
const records = Object.fromEntries(
  Object.entries(demoData())
    .filter(([, value]) => Array.isArray(value))
    .map(([key, value]) => [key, value.map((row) => ({ ...row, user_id: 1 }))])
);
const previousMonthEnd = new Date(records.budgets[0].start + 'T00:00:00Z');
previousMonthEnd.setUTCDate(0);
const previousEnd = previousMonthEnd.toISOString().slice(0, 10),
  previousStart = previousEnd.slice(0, 7) + '-01';
records.entries.push({
  ...records.entries[3],
  id: 999,
  date: previousEnd,
  amount: 150,
  currency: 'USD',
});
records.budgets.push({
  ...records.budgets[0],
  id: 999,
  start: previousStart,
  end: previousEnd,
  amount: 100,
});
records.budgets.push({
  ...records.budgets[0],
  id: 998,
  title: 'Grocery budget alert',
  start: records.entries[3].date,
  end: records.entries[3].date,
  amount: 50,
});
const server = createApp({
  db: memoryDatabase(records, [user]),
  authStore: { session: async () => user, listSessions: async () => [] },
  recoveryOptions: null,
}).listen(0, '127.0.0.1');
await once(server, 'listening');
const url = `http://127.0.0.1:${server.address().port}`;
const screenshotDir = process.env.CHART_SCREENSHOT_DIR;
let browser;
try {
  const engine = process.env.LAYOUT_BROWSER || 'msedge';
  browser =
    engine === 'webkit'
      ? await webkit.launch()
      : await chromium.launch({ headless: true, channel: engine });
  if (screenshotDir) await mkdir(screenshotDir, { recursive: true });
  for (const width of [1280, 360])
    for (const scheme of ['light', 'dark'])
      for (const rtl of [false, true]) {
        const t = workspaceText(rtl ? 'ar' : 'en');
        const context = await browser.newContext({
          viewport: { width, height: 900 },
          colorScheme: scheme,
          reducedMotion: 'reduce',
        });
        await context.route('https://**/*', (route) => route.abort());
        if (rtl)
          await context.addInitScript(() =>
            localStorage.setItem('yawmeh:workspace-language:live:1', 'ar')
          );
        await context.addCookies([{ name: 'daywell_session', value: 'a'.repeat(64), url }]);
        const page = await context.newPage(),
          errors = [];
        page.setDefaultTimeout(10000);
        page.on('pageerror', (error) => errors.push(error.message));
        await page.goto(url);
        await page.locator('.today-lead').waitFor();
        assert.equal(
          await page.evaluate(() =>
            performance
              .getEntriesByType('resource')
              .some((entry) => entry.name.includes('/RechartsViews-'))
          ),
          false
        );
        await page.locator('[data-tour="today-dashboard"]').scrollIntoViewIfNeeded();
        const monthly = page.getByRole('region', { name: t('Monthly money') });
        if (width <= 700) await page.locator('.budget-notices-compact summary').click();
        const alert = page.locator('.budget-notice').filter({ hasText: 'Grocery budget alert' });
        await alert.locator('.budget-notice-status').waitFor();
        assert.ok(
          (await alert.locator('.budget-notice-status').textContent()).includes(
            rtl ? 'تخطّيت الميزانية' : 'over budget'
          )
        );
        await alert.locator('.budget-notice-status .lucide-circle-alert').waitFor();
        const alertSummary = alert.locator('.money-period-summary');
        assert.deepEqual(await alertSummary.locator('dt').allTextContents(), [
          t('Spent'),
          t('Limit'),
        ]);
        assert.equal(
          await alertSummary.locator('dd').nth(1).textContent(),
          new Intl.NumberFormat(rtl ? 'ar' : 'en-US', {
            style: 'currency',
            currency: 'USD',
          }).format(50)
        );
        assert.equal(
          await alertSummary
            .locator('.money-period-dot')
            .evaluate((el) => getComputedStyle(el).backgroundColor),
          await alert.getByRole('progressbar').evaluate((el) => getComputedStyle(el).accentColor)
        );
        const monthButtons = monthly
          .getByRole('group', { name: 'Select a month' })
          .getByRole('button');
        const chart = monthly.locator('.finance-chart');
        await chart.locator('.recharts-surface').waitFor();
        const chartColors = () =>
          chart.evaluate((el) =>
            [
              '--primary',
              '--income',
              '--chart-expense',
              '--savings',
              '--budget-limit',
              '--danger',
            ].map((token) => getComputedStyle(el).getPropertyValue(token))
          );
        const originalChartColors = await chartColors();
        const summary = monthly.locator('.money-period-summary');
        const budget = summary.locator('.money-period-status');
        const monthHeading = summary.getByRole('heading');
        const initialMonth = await monthHeading.textContent();
        assert.ok(initialMonth.includes('USD'));
        for (const label of ['Spent', 'Saved', 'Limit'])
          await summary.getByText(t(label), { exact: true }).waitFor();
        await budget.getByText(t('Remaining'), { exact: false }).waitFor();
        const [summaryBounds, chartBounds] = await Promise.all([
          summary.boundingBox(),
          chart.boundingBox(),
        ]);
        assert.ok(summaryBounds && chartBounds);
        if (width === 360) assert.ok(summaryBounds.y + summaryBounds.height <= chartBounds.y);
        else if (rtl) assert.ok(chartBounds.x + chartBounds.width <= summaryBounds.x);
        else assert.ok(summaryBounds.x + summaryBounds.width <= chartBounds.x);
        if (screenshotDir && width === 360)
          await monthly.screenshot({ path: `${screenshotDir}/${rtl ? 'ar' : 'en'}-${scheme}.png` });
        assert.equal(await chart.getAttribute('data-rtl'), String(rtl));
        const axis = chart.locator('.recharts-surface text').first();
        await axis.waitFor();
        const axisSide = await axis.evaluate((el) => {
          const bounds = el.closest('svg').getBoundingClientRect(),
            ticks = el.getBoundingClientRect();
          return { midpoint: bounds.left + bounds.width / 2, x: ticks.left };
        });
        assert.equal(axisSide.x > axisSide.midpoint, rtl, JSON.stringify(axisSide));
        assert.equal(await monthButtons.count(), 6);
        if (width <= 700)
          await monthButtons
            .nth(4)
            .evaluate((button) => button.scrollIntoView({ block: 'center', inline: 'nearest' }));
        await monthButtons.nth(4).click();
        assert.notEqual(await monthHeading.textContent(), initialMonth);
        assert.equal(await monthButtons.nth(4).getAttribute('aria-pressed'), 'true');
        assert.equal((await budget.textContent()).trim(), t('Over by') + ' $50.00');
        await budget.locator('.lucide-circle-alert').waitFor();
        const overBar = chart.locator('.recharts-bar-rectangle path[fill="var(--danger)"]:visible');
        const spendingDot = summary
          .locator('dt')
          .filter({ hasText: t('Spent') })
          .locator('.money-period-dot');
        assert.equal(
          await spendingDot.evaluate((el) => getComputedStyle(el).backgroundColor),
          await overBar.evaluate((el) => getComputedStyle(el).fill)
        );
        await monthly.getByText(t('Compare monthly totals'), { exact: true }).click();
        assert.ok(
          (await monthly.locator('tbody tr').nth(4).textContent()).includes(
            '$150.00' + t('Over budget')
          )
        );
        const tableBox = await monthly.locator('table').boundingBox();
        const monthlyBox = await monthly.boundingBox();
        assert.ok(
          tableBox.x >= monthlyBox.x &&
            tableBox.x + tableBox.width <= monthlyBox.x + monthlyBox.width
        );
        await monthly.getByText(t('Compare monthly totals'), { exact: true }).click();
        const highlight = await monthly.locator('.monthly-money-highlight span').boundingBox();
        const selectedButton = await monthButtons.nth(4).boundingBox();
        assert.ok(
          highlight &&
            selectedButton &&
            Math.abs(
              highlight.x + highlight.width / 2 - selectedButton.x - selectedButton.width / 2
            ) < 1
        );
        const bar = chart
          .locator('.recharts-bar-rectangle path[fill="var(--chart-expense)"]:visible')
          .last();
        await bar.hover();
        await chart.getByRole('status').getByText(/\$\d/).first().waitFor();
        assert.equal(await chart.getAttribute('data-slot'), 'chart');
        assert.ok(
          (await chart.locator('[data-slot="chart-tooltip"] [data-indicator="dot"]').count()) > 0
        );
        await bar.click();
        assert.equal(await monthButtons.last().getAttribute('aria-pressed'), 'true');
        await monthly.locator('.monthly-money-header h2').click();
        await chart.getByRole('status').waitFor({ state: 'hidden' });
        await bar.scrollIntoViewIfNeeded();
        await page.evaluate(
          () =>
            new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        );
        await bar.hover();
        await chart.getByRole('status').waitFor();
        await page.evaluate(() => window.scrollBy(0, 20));
        await chart.getByRole('status').waitFor({ state: 'hidden' });
        assert.equal(
          await chart.locator('line[stroke="var(--budget-limit)"][stroke-dasharray]').count(),
          2
        );
        await page
          .locator('.filterbar')
          .getByRole('button', { name: t('Tasks'), exact: true })
          .click();
        const completion = page
          .locator('.card')
          .filter({ has: page.getByRole('heading', { name: 'Task completion', exact: true }) });
        const ring = completion.locator('.finance-ring svg');
        await ring.waitFor();
        const [ringBox, cardBox, headingBox] = await Promise.all([
          ring.boundingBox(),
          completion.boundingBox(),
          completion.locator('.card-heading').boundingBox(),
        ]);
        assert.ok(
          ringBox.y >= headingBox.y + headingBox.height &&
            ringBox.x >= cardBox.x &&
            ringBox.x + ringBox.width <= cardBox.x + cardBox.width
        );
        assert.ok(ringBox.y + ringBox.height <= cardBox.y + cardBox.height);
        await page
          .locator('.filterbar')
          .getByRole('button', { name: t('All overview'), exact: true })
          .click();

        await page.getByText(t('More dashboard details'), { exact: true }).click();
        const currency = page
          .getByRole('heading', { name: t('Money report'), exact: true })
          .locator('xpath=ancestor::section[1]');
        await currency.getByText(t('Chart breakdown'), { exact: true }).click();
        await currency.locator('.finance-light-values').waitFor();

        async function go(name) {
          if (width <= 700) await page.locator('.sidebar-toggle').click();
          if (name === 'Reports') await page.locator('.sidebar [data-tour="nav-reports"]').click();
          else await page.locator('.sidebar').getByRole('button', { name, exact: true }).click();
        }
        await go('Money');
        const originalTitle = records.entries.find((entry) => entry.id === 4).title;
        const updatedTitle = 'Updated groceries ' + [width, scheme, rtl ? 'RTL' : 'LTR'].join(' ');
        const transaction = page.locator('tr').filter({ hasText: originalTitle });
        const transactionAmount = await transaction.locator('.amount').textContent();
        await transaction
          .getByRole('button', { name: t('Edit {name}', { name: originalTitle }) })
          .click();
        const editor = page.getByRole('dialog', { name: t('Edit transaction') });
        await editor.locator('[name=title]').fill(updatedTitle);
        await editor
          .getByRole('combobox', { name: t('Category') })
          .selectOption({ label: t('Add a custom category') });
        await editor.getByRole('textbox', { name: t('Custom category') }).fill('Household');
        await editor.locator('[name=note]').fill('Receipt checked');
        await editor.getByRole('button', { name: t('Save changes'), exact: true }).click();
        await editor.waitFor({ state: 'hidden' });
        const edited = page.locator('tr').filter({ hasText: updatedTitle });
        await edited
          .locator(width <= 700 ? '.register-mobile-note' : '.register-details')
          .getByText('Receipt checked', { exact: true })
          .waitFor();
        assert.equal(await edited.locator('.amount').textContent(), transactionAmount);
        const range = page.locator('.date-range');
        assert.equal(await range.getAttribute('dir'), 'ltr');
        const [startBox, endBox] = await Promise.all([
          range.locator('input').first().boundingBox(),
          range.locator('input').last().boundingBox(),
        ]);
        assert.ok(startBox.x < endBox.x);
        for (const label of await range.locator('.friendly-date-label').allTextContents()) {
          assert.ok(label.length > 0 && !/^\d{4}-\d{2}-\d{2}$/.test(label));
          if (rtl) assert.match(label, /\p{Script=Arabic}/u);
        }
        if (rtl) await page.getByText('5 مصاريف', { exact: true }).waitFor();
        await page
          .locator('.transaction-register .card-heading')
          .getByRole('button', { name: t('Income'), exact: true })
          .click();
        let dialog = page.locator('dialog[open]');
        await dialog.locator('[name=amount]').fill('500');
        await dialog.locator('[name=saved]').fill('200');
        await dialog.locator('.finance-detail-chart .finance-light-values').waitFor();
        await dialog.getByRole('button', { name: /^(Cancel|إلغاء|إلغِ)$/ }).click();

        await go('Reports');
        await page.locator('[data-tour="history-tab"]').click();
        await page
          .locator('.history-record')
          .filter({ hasText: updatedTitle })
          .getByRole('button', { name: t('Edit {name}', { name: updatedTitle }) })
          .click();
        assert.equal(await editor.locator('[name=category]').inputValue(), 'Household');
        await editor.getByRole('button', { name: t('Cancel'), exact: true }).click();
        await go('Overview');
        await page
          .locator('.overview-tabs')
          .getByRole('button', { name: t('Today'), exact: true })
          .click();
        assert.equal(await page.locator('.budget-notices:not(.today-dashboard *)').count(), 0);
        const summaryCards = page.locator('.today-money-summary > section');
        assert.equal(await summaryCards.count(), width <= 700 ? 1 : 2);
        await page.locator('.today-lead .spending-breakdown summary').waitFor();
        const positions = await summaryCards.evaluateAll((items) =>
          items.map((item) => item.getBoundingClientRect().y)
        );
        assert.ok(positions.every((y) => y === positions[0]));
        await summaryCards.first().getByRole('progressbar').waitFor();
        assert.equal(await page.locator('.today-more').getAttribute('open'), null);
        await page.locator('.today-more>summary').click();
        await page.locator('.spending-breakdown summary').click();
        await page.locator('.spending-breakdown .finance-light-values').waitFor();
        await page.locator('.today-metrics .finance-light-ring').first().waitFor();

        async function checkPeriodLayout(summary, figure) {
          const [a, b] = await Promise.all([summary.boundingBox(), figure.boundingBox()]);
          assert.ok(a && b);
          if (width === 360) assert.ok(a.y + a.height <= b.y);
          else if (rtl) assert.ok(b.x + b.width <= a.x);
          else assert.ok(a.x + a.width <= b.x);
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            true
          );
        }
        await page
          .locator('.overview-tabs')
          .getByRole('button', { name: t('Weekly review'), exact: true })
          .click();
        const weekly = page.locator('.weekly-review .currency-report');
        const weeklySummary = weekly.locator('.money-period-summary');
        await weeklySummary.getByRole('heading', { name: /USD/ }).waitFor();
        for (const [index, key] of ['spent', 'saved'].entries()) {
          assert.equal(
            await weeklySummary.locator('dd').nth(index).textContent(),
            await weekly.locator(`[data-money="${key}"] strong`).textContent()
          );
        }
        assert.deepEqual(await weeklySummary.locator('dt').allTextContents(), [
          t('Spent'),
          t('Saved'),
        ]);
        const weeklyChart = weekly.locator('.currency-report-chart');
        await weeklyChart.getByText(t('Chart breakdown'), { exact: true }).click();
        await weeklyChart.locator('.finance-light-values').waitFor();
        await checkPeriodLayout(weeklySummary, weeklyChart);

        await go('Reports');
        await page.locator('.report-review-chart .recharts-surface').first().waitFor();
        await page.getByText(t('View detailed reports and export'), { exact: true }).click();
        await page.locator('.report-details select').first().selectOption('cash-flow');
        await page.locator('.report-details .recharts-surface').waitFor();
        await page
          .getByText(
            t('Income and expenses · Latest 12 recorded months · In {currency}', {
              currency: 'USD',
            }),
            { exact: true }
          )
          .waitFor();
        assert.deepEqual(await page.locator('.report-chart-key span').allTextContents(), [
          t('Income'),
          t('Expenses'),
        ]);
        assert.equal(
          await page.locator('.report-details .finance-chart').getAttribute('aria-label'),
          t('Monthly income and expenses')
        );
        const reportSummary = page.locator('.report-details .money-period-summary');
        await reportSummary.getByRole('heading', { name: /USD/ }).waitFor();
        assert.deepEqual(await reportSummary.locator('dt').allTextContents(), [
          t('Spent'),
          t('Saved'),
        ]);
        assert.equal(await reportSummary.locator('dd').nth(1).textContent(), '$850.00');
        await checkPeriodLayout(reportSummary, page.locator('.report-details .report-chart'));
        await page.locator('.report-details select').first().selectOption('budgets');
        await page.locator('.report-details select').nth(1).selectOption('last-month');
        assert.equal(
          (await reportSummary.locator('.money-period-status').textContent()).trim(),
          t('Over by') + ' $50.00'
        );
        await reportSummary.locator('.lucide-circle-alert').waitFor();
        await go('Settings');
        const swatches = page.getByRole('group', { name: rtl ? 'لون التطبيق' : 'App color' });
        const labels = rtl
          ? ['ليموني', 'محيطي', 'مرجاني', 'زمردي']
          : ['Lime', 'Ocean', 'Coral', 'Emerald'];
        const paletteNames = ['ocean', 'coral', 'emerald'];
        const lightCards = [
          [11, 42, 28],
          [11, 27, 58],
          [23, 23, 28],
          [10, 90, 67],
        ];
        const darkCards = [
          [19, 49, 31],
          [16, 36, 77],
          [30, 30, 37],
          [10, 90, 67],
        ];
        const paletteCardColor = () =>
          page.evaluate(() => {
            const probe = document.createElement('span');
            probe.style.backgroundColor = 'var(--spend-card)';
            document.body.append(probe);
            const context = document.createElement('canvas').getContext('2d');
            context.fillStyle = getComputedStyle(probe).backgroundColor;
            context.fillRect(0, 0, 1, 1);
            probe.remove();
            return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
          });
        const cards = scheme === 'dark' ? darkCards : lightCards;
        const matchesColor = (actual, expected) =>
          actual.every((channel, i) => Math.abs(channel - expected[i]) <= 1);
        assert.ok(matchesColor(await paletteCardColor(), cards[0]));
        for (const [index, name] of paletteNames.entries()) {
          const swatch = swatches.getByRole('button', { name: labels[index + 1] });
          await swatch.focus();
          await swatch.press('Space');
          assert.equal(await swatch.getAttribute('aria-pressed'), 'true');
          assert.equal(await page.locator('html').getAttribute('data-palette'), name);
          const actualCard = await paletteCardColor();
          assert.ok(matchesColor(actualCard, cards[index + 1]));
        }
        await page.reload();
        await go('Settings');
        assert.equal(
          await swatches.getByRole('button', { name: labels[3] }).getAttribute('aria-pressed'),
          'true'
        );
        await go('Overview');
        const [heroColor, amountColor] = await page
          .locator('.spending-breakdown summary')
          .evaluate((el) => {
            const context = document.createElement('canvas').getContext('2d');
            context.fillStyle = getComputedStyle(el).backgroundColor;
            context.fillRect(0, 0, 1, 1);
            return [
              [...context.getImageData(0, 0, 1, 1).data].slice(0, 3),
              getComputedStyle(el.querySelector('.balance-hero-value')).color,
            ];
          });
        assert.ok(matchesColor(heroColor, cards[3]));
        assert.equal(amountColor, 'rgb(255, 255, 255)');
        await page.locator('[data-tour="today-dashboard"]').scrollIntoViewIfNeeded();
        await chart.locator('.recharts-surface').waitFor();
        assert.deepEqual(await chartColors(), originalChartColors);
        await go('Settings');
        await swatches.getByRole('button', { name: labels[0] }).click();
        assert.equal(await page.locator('html').getAttribute('data-palette'), null);
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          true
        );
        assert.deepEqual(errors, []);
        await context.close();
        console.log(`Financial charts passed at ${width}px, ${scheme}, ${rtl ? 'RTL' : 'LTR'}.`);
      }
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
