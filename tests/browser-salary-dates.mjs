import assert from 'node:assert/strict';
import { once } from 'node:events';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createApp } from '../server/src/app.js';
import { workspaceText } from '../client/src/lib/workspace-text.js';
import { calendarDate } from '../client/src/lib/friendly-date.js';
import { memoryDatabase } from './helpers/memory-db.js';

const module = process.env.PLAYWRIGHT_MODULE || 'playwright';
const { chromium, webkit } = await import(isAbsolute(module) ? pathToFileURL(module).href : module);
const engine = process.env.LAYOUT_BROWSER || 'chrome';
const user = {
  id: 1,
  name: 'Example',
  email: 'salary@test.local',
  active: true,
  role: 'user',
  permissions: ['money', 'tasks'],
  current_rate: 89500,
};
const records = {
  entries: [
    {
      id: 1,
      user_id: 1,
      type: 'income',
      title: 'November income',
      date: '2026-11-27',
      currency: 'USD',
      amount: 1200,
      saved: 200,
      category: 'Salary',
    },
    {
      id: 2,
      user_id: 1,
      type: 'expense',
      title: 'November expense',
      date: '2026-11-28',
      currency: 'USD',
      amount: 50,
      category: 'Groceries',
    },
  ],
};
const baseline = structuredClone(records.entries);
const server = createApp({
  db: memoryDatabase(records, [user]),
  authStore: { session: async () => user, listSessions: async () => [] },
  recoveryOptions: null,
}).listen(0, '127.0.0.1');
await once(server, 'listening');
const url = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser =
    engine === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: engine });
  for (const width of [360, 1280])
    for (const language of ['en', 'ar']) {
      const t = workspaceText(language),
        ar = language === 'ar';
      const context = await browser.newContext({
        viewport: { width, height: 850 },
        reducedMotion: 'reduce',
        serviceWorkers: 'block',
      });
      await context.addInitScript(
        (language) => localStorage.setItem('yawmeh:workspace-language:live:1', language),
        language
      );
      await context.addCookies([{ name: 'daywell_session', value: 'a'.repeat(64), url }]);
      const page = await context.newPage(),
        errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.setDefaultTimeout(10000);
      await page.clock.setFixedTime(new Date('2026-12-03T12:00:00Z'));
      await page.goto(url);
      const form = page.locator('dialog[open]');
      const add = async () => {
        await page
          .locator(width === 360 ? '.phone-add' : '.today-actions [data-tour="today-add"]')
          .click();
        if (width === 360) await page.locator('[data-action="more"]').click();
      };
      for (const name of [
        'Income',
        'Savings you already have',
        'Withdraw from savings',
        'Expense',
      ]) {
        await add();
        await form
          .locator('.transaction-choices button')
          .filter({ has: page.getByText(t(name), { exact: true }) })
          .click();
        const date = form.locator('.money-date-field');
        await date.waitFor();
        assert.equal(
          await form
            .locator('[name=amount]')
            .evaluate((input) =>
              Boolean(
                input.compareDocumentPosition(input.form.querySelector('.money-date-field')) &
                Node.DOCUMENT_POSITION_FOLLOWING
              )
            ),
          true
        );
        assert.equal(
          await date.locator('time').textContent(),
          calendarDate('2026-12-03', language, '2026-12-03')
        );
        assert.equal(await form.locator('[name=unit_rate]').count(), 0);
        await form.locator('[name=currency]').selectOption('LBP');
        assert.equal(await form.locator('[name=unit_rate]').count(), 1);
        await form.locator('[name=currency]').selectOption('USD');
        assert.equal(await form.locator('[name=unit_rate]').count(), 0);
        await date.getByRole('button', { name: t('Yesterday'), exact: true }).click();
        assert.equal(await date.locator('[name=date]').inputValue(), '2026-12-02');
        if (name === 'Income') {
          await date.locator('.money-date-hint').waitFor();
          assert.deepEqual(
            await form
              .locator('[name=category] option')
              .evaluateAll((options) => options.map((option) => option.value)),
            ['Salary', 'Freelance', 'Gift', 'Other']
          );
          assert.equal(await form.locator('[name=category]').inputValue(), 'Salary');
        } else assert.equal(await date.locator('.money-date-hint').count(), 0);
        await date.getByRole('button', { name: t('Pick a date'), exact: true }).click();
        await date.locator('input[type=date]').fill('2026-11-28');
        assert.equal(
          await date.locator('time').textContent(),
          calendarDate('2026-11-28', language, '2026-12-03')
        );
        await date.getByRole('button', { name: t('Today'), exact: true }).click();
        assert.equal(await date.locator('[name=date]').inputValue(), '2026-12-03');
        if (name === 'Income') {
          await date.getByRole('button', { name: t('Pick a date'), exact: true }).click();
          await date.locator('input[type=date]').fill('2026-11-30');
          await date.getByRole('button', { name: t('Dismiss suggestion'), exact: true }).click();
          assert.equal(await date.locator('.money-date-hint').count(), 0);
          assert.equal(await date.locator('[name=date]').inputValue(), '2026-11-30');
          await form.locator('[name=title]').fill('Salary date example');
          await form.locator('[name=amount]').fill('100');
          await form.locator('.modal-footer .primary').click();
          await form.waitFor({ state: 'hidden' });
          assert.equal(
            records.entries.find((entry) => entry.title === 'Salary date example')?.date,
            '2026-11-30'
          );
        } else await page.keyboard.press('Escape');
      }
      if (width === 360) {
        const navigation = page.locator('.phone-navigation');
        assert.deepEqual(
          await navigation
            .locator(':scope>button')
            .evaluateAll((buttons) =>
              buttons.map((button) =>
                button.classList.contains('phone-add')
                  ? button.getAttribute('aria-label')
                  : button.textContent
              )
            ),
          ['Home', 'Money', 'Add', 'Tasks', 'More'].map((label) => t(label))
        );
        const centers = await navigation.locator('button').evaluateAll((buttons) =>
          buttons.map((button) => {
            const { x, width } = button.getBoundingClientRect();
            return x + width / 2;
          })
        );
        assert.ok(Math.abs(centers[2] - width / 2) < 1);
        assert.ok(
          centers.every(
            (center, index) =>
              index === 0 || (ar ? center < centers[index - 1] : center > centers[index - 1])
          )
        );
        await navigation.locator('.sidebar-toggle').click();
        assert.equal(
          await page.locator('.sidebar nav button').first().getAttribute('data-tour'),
          'nav-reports'
        );
      }
      await page.locator('.sidebar [data-tour="nav-reports"]').click();
      if (width === 360)
        assert.equal(
          await page.locator('.phone-navigation .sidebar-toggle').getAttribute('aria-current'),
          'page'
        );
      await page.locator('.report-overview select').first().selectOption('last-month');
      await page
        .getByRole('table', { name: t('Statement totals'), exact: true })
        .getByText('$1,300.00', { exact: true })
        .waitFor();
      let sentLanguage;
      await page.route('**/api/companion/chat', (route) => {
        sentLanguage = route.request().postDataJSON().language;
        return route.fulfill({
          json: {
            summary: ar ? 'المصروف ٥٠ دولار.' : 'Spending was $50.',
            steps: [
              {
                title: ar ? 'ليش' : 'Why',
                evidenceId: 'drivers',
                evidence: 'Groceries',
                explanation: ar
                  ? 'مشتريات البيت كانت أكبر فئة.'
                  : 'Groceries was the largest category.',
              },
            ],
            recommendation: ar ? 'راجع المصروف هالأسبوع.' : 'Review spending this week.',
          },
        });
      });
      await page
        .getByRole('button', { name: ar ? 'اشرح بالذكاء الاصطناعي' : 'Explain with AI' })
        .click();
      await page.getByRole('heading', { name: ar ? 'شو صار' : 'What happened' }).waitFor();
      assert.equal(sentLanguage, language);

      async function startScenario(current) {
        records.entries.length = 0;
        await page.clock.setFixedTime(new Date(current + 'T12:00:00Z'));
        await page.goto(url);
      }

      async function saveIncome(title, chosenDate, { expectedHint = false } = {}) {
        await add();
        await form
          .locator('.transaction-choices button')
          .filter({ has: page.getByText(t('Income'), { exact: true }) })
          .click();
        const date = form.locator('.money-date-field');
        await date.waitFor();
        assert.equal(await date.locator('.money-date-hint').isVisible(), expectedHint);
        if ((await date.locator('[name=date]').inputValue()) !== chosenDate) {
          await date.getByRole('button', { name: t('Pick a date'), exact: true }).click();
          await date.locator('input[type=date]').fill(chosenDate);
        }
        await form.locator('[name=title]').fill(title);
        await form.locator('[name=amount]').fill('25');
        assert.equal(await form.getByRole('alert').count(), 0);
        const saved = page.waitForResponse(
          (response) =>
            response.request().method() === 'POST' &&
            new URL(response.url()).pathname === '/api/entries'
        );
        await form.locator('.modal-footer .primary').click();
        assert.equal((await saved).status(), 201);
        await form.waitFor({ state: 'hidden' });
        assert.equal(records.entries.find((entry) => entry.title === title)?.date, chosenDate);
      }

      await startScenario('2026-11-30');
      for (const day of ['01', '08', '15', '22', '29'])
        await saveIncome('Weekly income ' + day, '2026-11-' + day);
      assert.equal(records.entries.length, 5);
      await startScenario('2026-11-15');
      await saveIncome('Mid-month income', '2026-11-15');
      await startScenario('2026-11-03');
      await saveIncome('First income, suggestion left open', '2026-11-03', { expectedHint: true });

      assert.deepEqual(errors, []);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true
      );
      await context.close();
      records.entries.splice(0, records.entries.length, ...structuredClone(baseline));
      console.log(
        engine,
        width,
        language,
        'money dates, advisory salary hint, income scenarios, and reports passed'
      );
    }
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
