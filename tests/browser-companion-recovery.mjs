// Isolated live-mode UI with mocked API responses; never calls a real AI provider.
import { openCompanionMore } from './helpers/companion-tools.mjs';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createApp } from '../server/src/app.js';
import { demoData } from '../client/src/features/demo/data.js';
import { visibleData } from '../shared/access.js';
import { today } from '../shared/domain.js';
const module = process.env.PLAYWRIGHT_MODULE || 'playwright';
const { chromium } = await import(isAbsolute(module) ? pathToFileURL(module).href : module);
const server = createApp({ db: {}, authStore: {}, recoveryOptions: null }).listen(0, '127.0.0.1');
await once(server, 'listening');
const browser = await chromium.launch({ headless: true, channel: 'msedge' }),
  errors = [];
try {
  for (const width of [375, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } }),
      calls = [],
      writes = [];
    page.setDefaultTimeout(8000);
    await page.context().addCookies([
      {
        name: 'daywell_session',
        value: 'a'.repeat(64),
        url: `http://127.0.0.1:${server.address().port}`,
        httpOnly: true,
        sameSite: 'Strict',
      },
    ]);
    const user = {
      id: 12345,
      name: 'Test',
      role: 'user',
      permissions: ['tasks', 'money'],
      active: true,
    };
    const current = today(),
      priorDate = Number(current.slice(0, 4)) - 1 + '-12-31';
    const data = demoData();
    data.entries.push({
      id: 12345,
      type: 'expense',
      title: 'Prior year taxi',
      category: 'Transport',
      date: priorDate,
      amount: 20,
    });
    await page.addInitScript(() => {
      localStorage.setItem('daywell-companion:live:12345:help-seen', 'yes');
      localStorage.setItem('yawmeh-start-here:v1:live:12345', 'done');
    });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/api/**', async (route) => {
      const request = route.request(),
        path = new URL(request.url()).pathname;
      if (path === '/api/data')
        return route.fulfill({ json: { ...visibleData(data, user), user } });
      if (path === '/api/auth/me') return route.fulfill({ json: { user } });
      if (path === '/api/companion/ai')
        return route.fulfill({
          json: { available: true, reason: null, model: 'gemini-3.8-flash' },
        });
      if (path === '/api/companion/chat') {
        calls.push(request.postDataJSON());
        if (calls.at(-1).reportFormat === 'analysis') {
          if (calls.length === 3)
            return route.fulfill({ status: 503, json: { code: 'provider_busy' } });
          return route.fulfill({
            json: {
              steps: [
                {
                  evidenceId: 'largest',
                  title: 'Review your transport cost',
                  evidence: `Taxi: $20.00 on ${priorDate}.`,
                  explanation: 'Check whether this ride is part of a regular route.',
                },
              ],
              recommendation: 'Compare options next time you take the same route.',
            },
          });
        }
        return calls.length === 1
          ? route.fulfill({ status: 503, json: { code: 'provider_quota' } })
          : route.fulfill({
              json: {
                answer: 'Recorded report for the selected dates.',
                recommendation: 'Review one optional cost before planning next week.',
                language: 'en',
                engine: 'gemini',
              },
            });
      }
      if (request.method() !== 'GET') writes.push(path);
      return route.fulfill({ json: { available: false, google: false } });
    });
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page.locator('.companion-launcher').click();
    const panel = page.locator('.companion-chat-panel');
    if (width <= 600)
      await panel.getByRole('button', { name: 'Companion settings', exact: true }).click();
    await panel.getByRole('button', { name: 'English', exact: true }).first().click();
    if (width <= 600) await panel.locator('.companion-tool-back').click();
    const ask = async (text) => {
      await page.locator('#companion-question').fill(text);
      await panel.getByRole('button', { name: 'Send message', exact: true }).click();
      await page.waitForFunction(
        () => document.querySelector('.companion-chat-log')?.getAttribute('aria-busy') === 'false'
      );
    };
    await ask('add Claude');
    await panel.getByText(/Do you mean a subscription for Claude/).waitFor();
    await ask('20 dollars');
    assert.match(await panel.locator('.companion-draft').innerText(), /\$20/);
    assert.equal(calls.length, 0);
    await ask('I spend');
    await panel.getByText(/What should I call this expense/).waitFor();
    await ask('Coffee $8');
    await panel.locator('.companion-draft').getByText('Coffee', { exact: true }).waitFor();
    assert.match(await panel.locator('.companion-draft').innerText(), /\$8/);
    await ask('I bought an iPhone 16 for $400');
    await panel.locator('.companion-draft').getByText('an iPhone 16', { exact: true }).waitFor();
    assert.match(await panel.locator('.companion-draft').innerText(), /\$400/);
    assert.equal(calls.length, 0);
    await ask('How can I save more?');
    await panel.getByText(/AI provider has reached a usage or rate limit/).waitFor();
    assert.equal(calls.length, 1);
    await ask('Bde zed subscription claude b 20 dollar');
    await panel.locator('.companion-draft').getByText('claude', { exact: true }).waitFor();
    assert.equal(calls.length, 1);
    assert.equal(await panel.getByText(/AI provider has reached a usage or rate limit/).count(), 0);
    await ask('Weekly report');
    await panel
      .getByText('Review one optional cost before planning next week.', { exact: true })
      .waitFor();
    assert.equal(calls.length, 2);
    assert.deepEqual(Object.keys(calls[1]).sort(), [
      'avatar',
      'end',
      'language',
      'question',
      'start',
    ]);
    await ask('Explain compound interest');
    assert.equal(calls.length, 2);
    await openCompanionMore(page);
    await panel.getByRole('button', { name: 'Examples', exact: true }).click();
    await panel.getByRole('searchbox', { name: 'Search examples' }).fill('taxi');
    assert.equal(await panel.locator('.companion-example-list button').count(), 1);
    await panel.getByRole('button', { name: /Record a payment in lira/ }).click();
    assert.equal(
      await page.locator('#companion-question').inputValue(),
      'I paid 150,000 LBP for a taxi'
    );
    await panel.getByRole('button', { name: 'Close companion chat', exact: true }).click();
    if (await page.locator('.app-shell').evaluate((el) => el.classList.contains('sidebar-closed')))
      await page.locator('.sidebar-toggle').click();
    await page.locator('.sidebar').getByRole('button', { name: 'Reports', exact: true }).click();
    const moneyFacts = page.locator('.report-summary-facts');
    const chart = page.getByRole('figure', { name: 'Income and spending chart' });
    await chart.waitFor();
    assert.match(await moneyFacts.innerText(), /\$1,935\.00 higher/);
    assert.deepEqual(await chart.locator('dd').allTextContents(), ['$2,150.00', '$215.00']);
    const categories = page.getByRole('figure', { name: 'Largest spending categories chart' });
    const review = page.getByText('Step-by-step review', { exact: true });
    assert.equal(await categories.isVisible(), false);
    await review.focus();
    await page.keyboard.press('Enter');
    await categories.waitFor();
    assert.equal(await categories.locator('dt').first().innerText(), 'Shopping');
    assert.equal(await categories.locator('dd').first().innerText(), '$89.00 · 41.4%');
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
      false
    );
    const metrics = await page
      .getByRole('table', { name: 'Statement totals', exact: true })
      .locator('tbody td')
      .allTextContents();
    assert.deepEqual(await chart.locator('dd').allTextContents(), metrics.slice(0, 2));
    assert.equal(await page.locator('.report-review-steps li').count(), 2);
    await page.getByRole('heading', { name: 'How to improve' }).waitFor();
    await page.getByText(/Review your Shopping purchases/).waitFor();
    await page.getByText('View detailed reports and export', { exact: true }).click();
    await page.getByRole('combobox', { name: 'Detailed report' }).selectOption('expenses');
    const categoryAction = page
      .getByRole('region', { name: 'Expenses by category table' })
      .getByRole('button', { name: /Add item to/ })
      .first();
    const category = (await categoryAction.getAttribute('aria-label')).replace('Add item to ', '');
    await categoryAction.click();
    const dialog = page.locator('dialog[open]');
    assert.equal(await dialog.locator('[name=category]').inputValue(), category);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    await page
      .getByRole('group', { name: 'Report area' })
      .getByRole('button', { name: 'Tasks', exact: true })
      .click();
    const taskChart = page.getByRole('figure', { name: 'Task status chart' });
    await taskChart.waitFor();
    const [completed, open, overdue] = (
      await page.locator('.report-metrics dd').allTextContents()
    ).map(Number);
    assert.deepEqual((await taskChart.locator('dd').allTextContents()).map(Number), [
      completed,
      open - overdue,
      overdue,
    ]);
    await review.click();
    await page.getByText('Count open tasks by due date.').waitFor();
    await page
      .getByRole('group', { name: 'Report area' })
      .getByRole('button', { name: 'Money', exact: true })
      .click();
    const period = page.getByRole('combobox', { name: 'Overview period' });
    const periodLabel = page.locator('.report-overview-header p');
    const overviewDate = (label) =>
      page
        .locator('.report-overview label')
        .filter({ hasText: label })
        .locator('input[type="date"]');
    await period.selectOption({ label: 'This year' });
    assert.match(await periodLabel.innerText(), /\b1 Jan\b/);
    assert.deepEqual(await chart.locator('dd').allTextContents(), ['$2,150.00', '$215.00']);
    await period.selectOption({ label: 'Specific date' });
    await overviewDate('Report date').fill(priorDate);
    assert.match(await periodLabel.innerText(), /\b31 Dec\b/);
    assert.deepEqual(await chart.locator('dd').allTextContents(), ['$0.00', '$20.00']);
    assert.match(await moneyFacts.innerText(), /Spending was \$20\.00 higher/);
    await period.selectOption({ label: 'Custom dates' });
    await overviewDate('End date').fill(current);
    assert.deepEqual(await chart.locator('dd').allTextContents(), ['$2,150.00', '$235.00']);
    await overviewDate('Report date').waitFor({ state: 'detached' });
    assert.equal(calls.length, 2, 'Reports only calls AI after the user asks');
    await period.selectOption({ label: 'Specific date' });
    await overviewDate('Report date').fill(priorDate);
    const explain = page.getByRole('button', { name: 'Explain with AI' });
    await explain.click();
    await page.getByRole('alert').filter({ hasText: 'Gemini is temporarily busy' }).waitFor();
    assert.deepEqual(await chart.locator('dd').allTextContents(), ['$0.00', '$20.00']);
    assert.deepEqual(calls.at(-1), {
      question: 'report',
      reportArea: 'money',
      reportFormat: 'analysis',
      language: 'en',
      avatar: 'sage',
      start: priorDate,
      end: priorDate,
    });
    await explain.click();
    await page.getByRole('heading', { name: 'AI step-by-step explanation' }).waitFor();
    await page.getByText(`Taxi: $20.00 on ${priorDate}.`, { exact: true }).waitFor();
    await page
      .getByText('Compare options next time you take the same route.', { exact: true })
      .waitFor();
    await period.selectOption({ label: 'This month' });
    assert.equal(
      await page.getByRole('heading', { name: 'AI step-by-step explanation' }).count(),
      0
    );
    assert.equal(calls.length, 4);
    if (await page.locator('.app-shell').evaluate((el) => el.classList.contains('sidebar-closed')))
      await page.locator('.sidebar-toggle').click();
    await page.locator('.sidebar').getByRole('button', { name: 'Money', exact: true }).click();
    await page
      .getByRole('group', { name: 'Money views' })
      .getByRole('button', { name: 'Items', exact: true })
      .click();
    await page
      .getByRole('region', { name: 'Groceries', exact: true })
      .getByRole('button', { name: 'Add item to Groceries' })
      .click();
    assert.equal(await dialog.locator('[name=category]').inputValue(), 'Groceries');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
      false
    );
    assert.deepEqual(writes, []);
    await page.close();
    console.log(`Companion recovery and local reports passed at ${width}px`);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
