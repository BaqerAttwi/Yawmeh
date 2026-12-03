import assert from 'node:assert/strict';
import { once } from 'node:events';
import { chromium } from 'playwright';
import { createApp } from '../server/src/app.js';
import { contactMetadata } from '../shared/contact.js';
import { tokenHash } from '../server/src/modules/auth/passwords.js';
import { contactDatabase } from './helpers/contact-db.js';
import { memoryDatabase } from './helpers/memory-db.js';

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
const { db } = contactDatabase();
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
        const { db, rows } = contactDatabase(memoryDatabase({}, [owner]));
        const app = createApp({
          db,
          authStore,
          recoveryOptions: null,
          companionOptions: { env: {} },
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
          const publicRow = rows[0];
          assert.deepEqual(
            [publicRow.name, publicRow.email, publicRow.topic, publicRow.message],
            ['Sample Visitor', 'visitor@example.test', 'project', 'Sample project']
          );
          await context.addCookies([{ name: 'daywell_session', value: ownerToken, url: origin }]);
          await page.goto(origin + '/?lang=' + language + '#view=help');
          const help = page
            .locator('.workspace-contact')
            .filter({ has: page.locator('.help-message-card') });
          const helpContext = help.locator('.help-context');
          const helpLabel = language === 'ar' ? 'المساعدة والتواصل' : 'Help & contact';
          await helpContext.waitFor();
          assert.ok((await helpContext.textContent()).startsWith(helpLabel));
          const date = helpContext.locator('time');
          const iso = await date.getAttribute('datetime');
          const dateLabel = new Intl.DateTimeFormat(language === 'ar' ? 'ar-LB' : 'en-GB', {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            timeZone: 'UTC',
          })
            .format(new Date(iso + 'T12:00:00Z'))
            .replace(',', '');
          assert.equal(await date.textContent(), dateLabel);
          const guide = help.locator('.help-guides');
          const guideStyles = await guide.evaluate((card, wide) => {
            const probe = document.createElement('span');
            probe.style.background = 'var(--hero)';
            probe.style.color = 'var(--hero-fg)';
            card.append(probe);
            const { backgroundColor, color } = getComputedStyle(probe);
            const styles = {
              expectedBackground: backgroundColor,
              expectedText: color,
              actualBackground: getComputedStyle(card).backgroundColor,
              headingText: getComputedStyle(card.querySelector('h2')).color,
              searchLabel: getComputedStyle(card.querySelector('.field > span')).color,
              expectedPadding: getComputedStyle(card)
                .getPropertyValue(wide ? '--space-5' : '--space-4')
                .trim(),
              actualPadding: getComputedStyle(card).paddingInlineStart,
            };
            probe.remove();
            return styles;
          }, width > 700);
          assert.equal(guideStyles.actualBackground, guideStyles.expectedBackground);
          assert.equal(guideStyles.headingText, guideStyles.expectedText);
          assert.equal(guideStyles.searchLabel, guideStyles.expectedText);
          assert.ok(parseFloat(guideStyles.actualPadding) > 0);
          assert.equal(guideStyles.actualPadding, guideStyles.expectedPadding);
          const composer = await help.locator('.help-message-card').boundingBox();
          const historyColumn = await help.locator('.help-side').boundingBox();
          if (width === 1280) {
            assert.ok(Math.abs(composer.y - historyColumn.y) < 2);
            assert.ok(Math.abs(composer.width / historyColumn.width - 1.5) < 0.05);
          } else {
            assert.ok(historyColumn.y >= composer.y + composer.height);
            assert.ok(Math.abs(composer.width - historyColumn.width) < 2);
          }
          assert.equal(await help.locator('a[href^="https://wa.me/96112345678?text="]').count(), 1);
          const ownerPage = await page.goto(
            origin + '/?lang=' + language + '&case=inbox#view=messages'
          );
          assert.match(await ownerPage.text(), /data-has-session-cookie="true"/);
          const inbox = page.locator('.owner-contact-inbox');
          await inbox.waitFor();
          await inbox.locator('.owner-message-row').first().click();
          await inbox
            .locator('.owner-message-body')
            .getByText('Sample project', { exact: true })
            .waitFor();
          await inbox
            .getByRole('button', {
              name: language === 'ar' ? 'علّمها كمعالَجة' : 'Mark handled',
              exact: true,
            })
            .click();
          const undo = inbox.getByRole('button', {
            name: language === 'ar' ? 'رجّعها كغير معالَجة' : 'Mark unhandled',
          });
          await undo.waitFor();
          assert.equal(publicRow.handled, true);
          await undo.click();
          await inbox
            .getByRole('button', {
              name: language === 'ar' ? 'علّمها كمعالَجة' : 'Mark handled',
              exact: true,
            })
            .waitFor();
          assert.equal(publicRow.handled, false);

          async function navigate(name) {
            if (width === 360) await page.locator('.phone-navigation .sidebar-toggle').click();
            await page.locator('[data-tour="nav-' + name + '"]').click();
          }
          await navigate('help');
          await helpContext.waitFor();
          assert.ok(
            (await helpContext.textContent()).startsWith(language === 'ar' ? 'الرسائل' : 'Messages')
          );
          await guide.locator('input').fill('receipt');
          assert.ok((await guide.getByRole('button').count()) > 1);
          await guide
            .getByRole('button', { name: language === 'ar' ? 'اسأل يومِه' : 'Ask Yawmeh' })
            .click();
          const chat = page.locator('.companion-chat-panel');
          await chat.waitFor();
          await chat.getByRole('button', { name: /close companion chat|إغلاق المحادثة/i }).click();
          await chat.waitFor({ state: 'hidden' });
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            true
          );
          assert.equal(await help.getByRole('checkbox').isChecked(), true);
          const messageField = help.locator('textarea');
          const initialPrompt = await messageField.getAttribute('placeholder');
          await help.locator('.help-topic-chips label').nth(1).click();
          assert.notEqual(await messageField.getAttribute('placeholder'), initialPrompt);
          await messageField.fill('Workspace question');
          await help.locator('.help-message-form button[type=submit]').click();
          await help.locator('.help-sent').waitFor();
          const workspaceRow = rows[0];
          assert.equal(workspaceRow.user_id, owner.id);
          assert.equal(workspaceRow.page, 'messages');
          assert.equal(workspaceRow.lang, language);
          assert.match(workspaceRow.app_build, /^\d{4}-\d{2}-\d{2}$/);
          const history = help.locator('.help-message-history');
          await history.getByText('Workspace question', { exact: true }).first().waitFor();
          assert.equal(await history.getByText('Sample project', { exact: true }).count(), 0);

          await navigate('messages');
          await inbox.locator('.owner-message-row').first().click();
          await inbox.locator('.owner-reply-form textarea').fill('Sample owner reply');
          await inbox.locator('.owner-reply-form button[type=submit]').click();
          await inbox.locator('.owner-reply-form [role=status]').waitFor();
          assert.equal(workspaceRow.reply, 'Sample owner reply');
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            true
          );
          await navigate('help');
          await help.locator('.help-reply').getByText('Sample owner reply').waitFor();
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
