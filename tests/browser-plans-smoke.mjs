import assert from 'node:assert/strict';
import { once } from 'node:events';
import { chromium, webkit } from 'playwright';
import { createApp } from '../server/src/app.js';
import { tokenHash } from '../server/src/modules/auth/passwords.js';
import { today } from '../shared/local-date.js';
import { memoryDatabase } from './helpers/memory-db.js';

const token = 'd'.repeat(64);
const env = {
  PLANS_ENABLED: 'true',
  COMPANION_AI_ENABLED: 'true',
  GEMINI_API_KEY: 'fixture',
  PRO_PRICE_MONTH_USD: '4.50',
  PRO_PRICE_YEAR_USD: '39',
  PAYMENT_WHISH_NUMBER: '12345678',
  WHATSAPP_NUMBER_INTERNATIONAL_NO_PLUS: '96181123456',
};
const engine = process.env.LAYOUT_BROWSER;
const browser =
  engine === 'webkit'
    ? await webkit.launch()
    : await chromium.launch(engine ? { channel: engine } : {});
process.env.COOKIE_SECURE = 'false';

try {
  for (const width of process.env.SMOKE_WIDTHS?.split(',').map(Number) || [360, 390, 768, 1280])
    for (const language of ['en', 'ar'])
      for (const colorScheme of ['light', 'dark']) {
        const ar = language === 'ar';
        const member = {
          id: 1,
          name: 'Sample account',
          email: 'sample@example.test',
          role: 'user',
          active: true,
          email_verified: true,
          permissions: ['money', 'tasks', 'assistant'],
          payment_status: 'unpaid',
        };
        const rows = [];
        const db = memoryDatabase(
          {
            entries: [
              {
                id: 1,
                user_id: 1,
                date: today(),
                type: 'income',
                currency: 'USD',
                amount: 20,
                title: 'Example income',
              },
            ],
          },
          [member]
        );
        const original = db.query;
        db.query = async (sql, args = []) => {
          if (sql.includes('FROM payment_requests WHERE user_id=')) return [rows];
          if (sql.startsWith('INSERT INTO payment_requests')) {
            const [user, plan_length, method, amount_usd, reference, note] = args;
            assert.equal(user, 1);
            rows.push({
              id: 1,
              plan_length,
              method,
              amount_usd,
              reference,
              note,
              status: 'pending',
            });
            return [{ insertId: 1 }];
          }
          return original(sql, args);
        };
        const server = createApp({
          db,
          recoveryOptions: null,
          authStore: {
            session: async (hash) => (hash === tokenHash(token) ? member : null),
            listSessions: async () => [],
          },
          companionOptions: { env },
          paymentOptions: { env },
        }).listen(0, '127.0.0.1');
        await once(server, 'listening');
        const context = await browser.newContext({
          viewport: { width, height: 844 },
          colorScheme,
          reducedMotion: 'reduce',
          serviceWorkers: 'block',
        });
        const errors = [];
        try {
          const url = 'http://127.0.0.1:' + server.address().port;
          process.env.APP_ORIGIN = url;
          await context.addCookies([{ name: 'daywell_session', value: token, url }]);
          await context.addInitScript((locale) => {
            localStorage.setItem('yawmeh:workspace-language:live:1', locale);
            localStorage.setItem('daywell-companion:live:1:language', locale);
            localStorage.setItem('daywell-companion:live:1:help-seen', 'yes');
          }, language);
          const page = await context.newPage();
          page.setDefaultTimeout(10000);
          page.on('pageerror', (error) => errors.push(error.message));
          page.on('response', (response) => {
            if (response.status() >= 500)
              errors.push(`${response.status()} ${new URL(response.url()).pathname}`);
          });
          async function navigate(name) {
            if (width < 700) await page.locator('.phone-navigation .sidebar-toggle').click();
            await page.locator('.sidebar [data-tour="nav-' + name + '"]').click();
          }
          await page.goto(url + '/?lang=' + language);
          await page.locator('.today-screen').waitFor();
          await navigate('reports');
          const gate = page
            .locator('.ai-report-request > button')
            .filter({ has: page.locator('.plan-badge') });
          await gate.click();
          const upgrade = page.locator('.upgrade-sheet');
          await upgrade.waitFor();
          assert.equal(await upgrade.getAttribute('dir'), ar ? 'rtl' : 'ltr');
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            true
          );
          await upgrade.getByText('YW-1', { exact: true }).waitFor();
          assert.match(await upgrade.locator('a[href*="wa.me"]').getAttribute('href'), /YW-1/);
          await upgrade.locator('[name=reference]').fill('Example payment ' + width);
          await upgrade.locator('button[type=submit]').click();
          await upgrade
            .getByText(
              ar
                ? 'انبعت طلب الدفع لصاحب التطبيق ليراجعه.'
                : 'Payment request sent for owner review.'
            )
            .waitFor();
          assert.equal(rows[0].amount_usd, '4.50');
          assert.equal(rows[0].reference, 'Example payment ' + width);
          await upgrade.getByRole('button', { name: ar ? 'سكّر' : 'Close', exact: true }).click();
          await upgrade.waitFor({ state: 'hidden' });
          await page.locator('.companion-launcher:visible').click();
          const chat = page.locator('.companion-chat-panel');
          await chat
            .getByRole('button', { name: ar ? /قراءة الردود بصوت/ : /Read replies aloud/ })
            .click();
          await upgrade.waitFor();
          await page.keyboard.press('Escape');
          await upgrade.waitFor({ state: 'hidden' });
          await chat
            .getByRole('button', {
              name: ar ? 'إغلاق المحادثة' : 'Close companion chat',
              exact: true,
            })
            .click();
          await page.goto(url + '/?lang=' + language + '&check=scan#view=overview');
          await page.locator('.today-screen').waitFor();
          if (width < 700) {
            await page.locator('.phone-add').click();
            await page
              .locator('[data-action=scan]')
              .filter({ has: page.locator('.plan-badge') })
              .click();
          } else {
            await page.locator('[data-tour=today-add]:visible').first().click();
            await page
              .locator('.transaction-choices button')
              .filter({ has: page.locator('.plan-badge') })
              .click();
          }
          await upgrade.waitFor();
          await page.goto(url + '/?lang=' + language + '&check=plan');
          await page.locator('.today-screen').waitFor();
          await navigate('settings');
          const card = page.locator('.plan-card').first();
          await card.getByText(ar ? 'مجّاني' : 'Free', { exact: true }).waitFor();
          member.payment_status = 'paid';
          member.plan_expires_at = new Date(Date.now() + 2 * 86400000).toISOString();
          const refresh = page.waitForResponse((response) =>
            response.url().endsWith('/api/companion/ai')
          );
          await page.evaluate(() => window.dispatchEvent(new Event('focus')));
          await refresh;
          await card.getByText('Pro', { exact: true }).waitFor();
          await card.getByRole('status').waitFor();
          assert.deepEqual(errors, []);
          console.log('Plan smoke passed', width, language, colorScheme);
        } catch (error) {
          throw new Error(
            'Plan smoke failed at ' + width + 'px in ' + language + ' (' + colorScheme + ').',
            { cause: error }
          );
        } finally {
          await context.close();
          server.closeAllConnections();
          server.close();
        }
      }
} finally {
  await browser.close();
}
