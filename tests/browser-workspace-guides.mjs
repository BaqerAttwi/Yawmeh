import assert from 'node:assert/strict';
import { once } from 'node:events';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createApp } from '../server/src/app.js';
import { demoData } from '../client/src/features/demo/data.js';
import { memoryDatabase } from './helpers/memory-db.js';

const module = process.env.PLAYWRIGHT_MODULE || 'playwright';
const { chromium, webkit } = await import(isAbsolute(module) ? pathToFileURL(module).href : module);
const engine = process.env.LAYOUT_BROWSER || 'chrome';
const user = {
  id: 1,
  name: 'Guide tester',
  email: 'guide@test.local',
  role: 'user',
  active: true,
  permissions: ['money', 'tasks', 'assistant'],
};
const taskUser = { ...user, id: 2, permissions: ['tasks'] };
const records = Object.fromEntries(
  Object.entries(demoData())
    .filter(([, rows]) => Array.isArray(rows))
    .map(([key, rows]) => [key, rows.map((row) => ({ ...row, user_id: 1 }))])
);
let browser, server;

try {
  browser = await (engine === 'webkit' ? webkit.launch() : chromium.launch({ channel: 'chrome' }));
  for (const width of [360, 1280])
    for (const language of ['en', 'ar']) {
      server = createApp({
        db: memoryDatabase(records, [user, taskUser]),
        authStore: { session: async () => (width === 360 && language === 'ar' ? taskUser : user) },
        recoveryOptions: null,
      }).listen(0, '127.0.0.1');
      await once(server, 'listening');
      const base = `http://127.0.0.1:${server.address().port}`;
      const ar = language === 'ar',
        taskOnly = width === 360 && ar;
      const context = await browser.newContext({
        viewport: { width, height: 800 },
        reducedMotion: 'reduce',
      });
      await context.route('https://**/*', (route) => route.abort());
      await context.addInitScript(
        ({ id, language }) => {
          localStorage.setItem('yawmeh:workspace-language:live:' + id, language);
          localStorage.setItem('daywell-companion:live:' + id + ':language', language);
          localStorage.setItem('daywell-companion:live:' + id + ':help-seen', 'yes');
        },
        { id: taskOnly ? 2 : 1, language }
      );
      const page = await context.newPage(),
        errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.goto(`${base}/sign-in`);
      await page.getByText('Account help / مساعدة بالحساب', { exact: true }).click();
      assert.equal(await page.locator('.invite-note[open] ol[lang="ar"]').count(), 1);
      await context.addCookies([{ name: 'daywell_session', value: 'a'.repeat(64), url: base }]);
      await page.reload();
      const launcher = page.locator('.companion-launcher');
      const chat = page.locator('.companion-chat-panel');
      async function ask(question) {
        const messages = chat.locator('.companion-reply');
        const index = await messages.count();
        await chat.locator('#companion-question').fill(question);
        await chat.getByRole('button', { name: ar ? 'إرسال الرسالة' : 'Send message' }).click();
        const reply = messages.nth(index);
        await reply.waitFor();
        return reply;
      }
      await launcher.click();
      const libraryReply = await ask(ar ? 'فرجيني خطوة بخطوة' : 'Show me step by step');
      await libraryReply
        .getByRole('button', { name: ar ? 'شوف كلّ الأدلة' : 'Browse all guides' })
        .click();
      const catalog = chat.locator('.companion-guides-catalog');
      const search = catalog.getByRole('textbox');
      await search.fill(ar ? 'ايصال' : 'receipt');
      if (taskOnly) {
        await catalog.getByRole('status').waitFor();
        assert.equal(await catalog.getByRole('button').count(), 0);
      } else {
        assert.ok((await catalog.getByRole('button').count()) >= 2);
      }
      if (width === 360) {
        await page.evaluate(() => {
          Object.defineProperty(window.visualViewport, 'height', {
            configurable: true,
            value: 390,
          });
          window.visualViewport.dispatchEvent(new Event('resize'));
        });
        await chat.locator('.companion-guides-catalog').waitFor();
        await page.evaluate(() => {
          delete window.visualViewport.height;
          window.visualViewport.dispatchEvent(new Event('resize'));
        });
      }
      if (width <= 600) await chat.locator('.companion-tool-back').click();
      else
        await chat
          .getByRole('button', { name: ar ? 'شوف كلّ الأدلة' : 'Browse all guides' })
          .click();
      const reply = await ask(ar ? 'كيف ضيف مهمة؟' : 'How do I record an expense?');
      await reply.getByText(ar ? 'اقرأ الخطوات' : 'Read the steps', { exact: true }).click();
      assert.ok((await reply.locator('details[open] ol li').count()) >= 2);
      await reply
        .getByRole('button', { name: ar ? 'بلّش الدليل خطوة بخطوة' : 'Start step-by-step guide' })
        .click();
      const coach = page.locator('.companion-coach');
      await page.locator(`[data-tour="${ar ? 'add-task' : 'add-expense'}"].tour-target`).waitFor();
      await coach.getByRole('button', { name: ar ? 'جرّب هلّق' : 'Do it now' }).click();
      await page.locator('dialog[open]').waitFor();
      await page.keyboard.press('Escape');
      await coach.getByRole('button', { name: ar ? 'كمّل' : 'Next', exact: true }).click();
      assert.equal(
        await coach.getByRole('button', { name: ar ? 'جرّب هلّق' : 'Do it now' }).count(),
        0
      );
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        true
      );
      assert.deepEqual(errors, []);
      await context.close();
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      server = null;
      console.log(`${engine} ${width}px ${language} help catalog, chat reply and guide passed.`);
    }
} finally {
  await browser?.close();
  server?.closeAllConnections();
  server?.close();
}
