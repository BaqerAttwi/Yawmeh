import assert from 'node:assert/strict';
import { once } from 'node:events';
import { chromium } from 'playwright';
import { createApp } from '../server/src/app.js';
import { contactMetadata } from '../shared/contact.js';
import { tokenHash } from '../server/src/modules/auth/passwords.js';
import { memoryDatabase } from './helpers/memory-db.js';

const submissions = [];
const handled = new Set();
const owner = {
  id: 1,
  name: 'Sample owner',
  email: 'owner@example.test',
  active: true,
  email_verified: true,
  role: 'admin',
  permissions: ['money', 'tasks'],
};
const ownerToken = 'a'.repeat(64);
const authStore = {
  session: async (hash) => (hash === tokenHash(ownerToken) ? owner : null),
  list: async () => [owner],
  usage: async () => ({ counts: {}, activity: [] }),
};
const workspace = memoryDatabase({}, [owner]);
const db = {
  async query(sql, args) {
    if (sql.includes('FROM contact_messages')) {
      return [
        submissions
          .map(([name, email, topic, message], index) => ({
            id: index + 1,
            created_at: '2026-12-02T16:00:00.000Z',
            name,
            email,
            topic,
            message,
            handled: handled.has(index + 1),
          }))
          .reverse(),
      ];
    }
    return workspace.query(sql, args);
  },
  async execute(sql, args) {
    if (sql.startsWith('UPDATE contact_messages')) {
      handled.add(Number(args[0]));
      return [{ affectedRows: 1 }];
    }
    assert.match(sql, /^INSERT INTO contact_messages/);
    submissions.push(args);
    return [{ insertId: submissions.length }];
  },
};
const server = createApp({
  db,
  authStore: {},
  recoveryOptions: null,
  contactOptions: { env: {} },
});
const configuredServer = createApp({
  db,
  authStore: {},
  recoveryOptions: null,
  contactOptions: { env: { WHATSAPP_NUMBER_INTERNATIONAL_NO_PLUS: '96112345678' } },
});
const browser = await chromium.launch(
  process.env.LAYOUT_BROWSER ? { channel: process.env.LAYOUT_BROWSER } : {}
);
try {
  for (const width of [360, 1280]) {
    for (const language of ['en', 'ar']) {
      for (const colorScheme of ['light', 'dark']) {
        // Use a fresh limiter per case while exercising the real submission endpoint.
        const app = createApp({
          db,
          authStore,
          recoveryOptions: null,
          contactOptions: { env: { WHATSAPP_NUMBER_INTERNATIONAL_NO_PLUS: '96112345678' } },
        });
        const listener = app.listen(0, '127.0.0.1');
        await once(listener, 'listening');
        const origin = 'http://127.0.0.1:' + listener.address().port;
        const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme });
        try {
          await context.addInitScript((locale) => {
            localStorage.setItem('yawmeh:workspace-language:live:1', locale);
          }, language);
          const page = await context.newPage();
          page.setDefaultTimeout(8000);
          const errors = [];
          page.on('pageerror', (error) => errors.push(error.message));
          const response = await page.goto(origin + '/contact?lang=' + language);
          assert.equal(response.status(), 200);
          assert.ok((await response.text()).includes(contactMetadata[language].description));
          await page
            .getByRole('heading', {
              level: 1,
              name: language === 'ar' ? 'تواصل معنا' : 'Contact us',
            })
            .waitFor();
          assert.equal(await page.title(), contactMetadata[language].title);
          assert.equal(
            await page.locator('html').getAttribute('dir'),
            language === 'ar' ? 'rtl' : 'ltr'
          );
          assert.equal(await page.locator('a[href^="https://wa.me/"]').count(), 2);
          const tiles = page.locator('.contact-bento');
          const bento = await tiles.boundingBox();
          const intro = await tiles.locator('.contact-intro').boundingBox();
          const whatsapp = await tiles.locator('.contact-whatsapp').boundingBox();
          const email = await tiles.locator('.contact-email').boundingBox();
          const project = await tiles.locator('#project').boundingBox();
          assert.ok(Math.abs(project.width - bento.width) <= 1);
          if (width === 360) {
            assert.ok(Math.abs(intro.width - bento.width) <= 1);
            assert.ok(whatsapp.y >= intro.y + intro.height);
            assert.ok(Math.abs(whatsapp.y - email.y) <= 1);
          } else {
            assert.ok(intro.width > whatsapp.width);
            assert.ok(Math.abs(whatsapp.y - intro.y) <= 1);
            assert.ok(Math.abs(email.y + email.height - intro.y - intro.height) <= 1);
          }
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            true
          );
          const message = page.locator('textarea[name=message]');
          assert.equal(await message.count(), 0);
          assert.equal(await page.locator('.contact-send').count(), 0);
          await page.locator('.contact-topics label').first().click();
          await message.waitFor();
          const originalPrompt = await message.getAttribute('placeholder');
          const reply = page.locator('.contact-reply');
          const originalReply = await reply.textContent();
          await page.locator('input[name=name]').fill('Sample Visitor');
          await page.locator('input[name=topic]:checked').press('ArrowDown');
          assert.notEqual(await reply.textContent(), originalReply);
          assert.notEqual(await message.getAttribute('placeholder'), originalPrompt);
          assert.equal(await page.locator('input[name=topic]:checked').inputValue(), 'project');
          assert.equal(await page.locator('input[name=name]').inputValue(), 'Sample Visitor');
          await page.locator('input[name=email]').fill('visitor@example.test');
          await message.fill('Sample project');
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            true
          );
          await page.emulateMedia({ reducedMotion: 'reduce' });
          for (const selector of ['.contact-pulse', '.contact-reply', '.contact-compose']) {
            assert.equal(
              await page.locator(selector).evaluate((node) => getComputedStyle(node).animationName),
              'none'
            );
          }
          await page.locator('.contact-form button[type=submit]').click();
          await page.locator('.contact-success').waitFor();
          assert.deepEqual(submissions.at(-1), [
            'Sample Visitor',
            'visitor@example.test',
            'project',
            'Sample project',
          ]);
          await context.addCookies([{ name: 'daywell_session', value: ownerToken, url: origin }]);
          const ownerPage = await page.goto(origin + '/?lang=' + language + '#view=users');
          assert.match(await ownerPage.text(), /data-has-session-cookie="true"/);
          const inbox = page.locator('.contact-inbox');
          await inbox
            .getByRole('heading', { name: language === 'ar' ? 'الرسائل' : 'Messages' })
            .waitFor();
          const latest = inbox.locator('li').first();
          await latest.getByText('Sample project', { exact: true }).waitFor();
          await latest.getByRole('button').click();
          await latest
            .getByText(language === 'ar' ? 'معالَجة' : 'Handled', { exact: true })
            .waitFor();
          assert.equal(handled.has(submissions.length), true);
          assert.deepEqual(errors, []);
          console.log('Contact passed', width, language, colorScheme);
        } catch (error) {
          const page = context.pages()[0];
          const content = await page.locator('body').innerText();
          throw new Error(
            `Contact failed at ${width}px in ${language} (${colorScheme}). ${content.slice(0, 400)}`,
            { cause: error }
          );
        } finally {
          await context.close();
          listener.closeAllConnections();
          listener.close();
        }
      }
    }
  }

  for (const [app, hasWhatsApp] of [
    [server, false],
    [configuredServer, true],
  ]) {
    const listener = app.listen(0, '127.0.0.1');
    await once(listener, 'listening');
    const origin = 'http://127.0.0.1:' + listener.address().port;
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      for (const path of ['/', '/privacy', '/terms', '/sign-in']) {
        await page.goto(origin + path + '?lang=en');
        await page.locator('a[href^="/contact?lang=en"]').first().waitFor();
      }
      await page.goto(origin + '/contact?lang=en');
      await page.locator('.contact-bento').waitFor();
      assert.equal(await page.locator('.contact-whatsapp').count(), hasWhatsApp ? 1 : 0);
      assert.equal(
        await page.locator('a[href^="https://wa.me/96112345678?text="]').count(),
        hasWhatsApp ? 2 : 0
      );
    } finally {
      await context.close();
      listener.closeAllConnections();
      listener.close();
    }
  }
} finally {
  await browser.close();
}
