import assert from 'node:assert/strict';
import { once } from 'node:events';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createApp } from '../server/src/app.js';
import { memoryDatabase } from './helpers/memory-db.js';

const source = process.env.PLAYWRIGHT_MODULE || 'playwright';
const { chromium, webkit } = await import(isAbsolute(source) ? pathToFileURL(source).href : source);
const engine = process.env.LAYOUT_BROWSER || 'chrome';
const browser = await (engine === 'webkit'
  ? webkit.launch()
  : chromium.launch({ channel: engine }));
try {
  for (const width of [360, 1280])
    for (const language of ['en', 'ar'])
      for (const colorScheme of ['light', 'dark']) {
        const ar = language === 'ar',
          t = (en, arabic) => (ar ? arabic : en);
        const users = [],
          emails = [];
        const db = memoryDatabase({}, users);
        const authStore = {
          session: async () => users[0],
          listSessions: async () => [],
          remove: async () => {
            users.length = 0;
            return true;
          },
          findByEmail: async (email) => users.find((user) => user.email === email),
          create: async (values) => {
            users.push({ id: 1, role: 'user', ...values });
            return 1;
          },
          issueVerification: async () => {},
          verifyEmail: async () => {
            users[0].email_verified = true;
            return { active: false };
          },
        };
        const app = createApp({
          db,
          authStore,
          recoveryOptions: null,
          signupOptions: {
            notifyOwner: async () => true,
            sendGreeting: async (email, name, token) => {
              emails.push(token);
              return true;
            },
          },
        });
        const server = app.listen(0, '127.0.0.1');
        await once(server, 'listening');
        const origin = 'http://127.0.0.1:' + server.address().port;
        const context = await browser.newContext({
          viewport: { width, height: 800 },
          colorScheme,
          reducedMotion: 'reduce',
        });
        try {
          await context.route('https://**/*', (route) => route.abort());
          const page = await context.newPage(),
            errors = [],
            authResponses = [];
          page.setDefaultTimeout(12000);
          page.on('pageerror', (error) => errors.push(error.message));
          page.on('response', (response) => {
            const { pathname } = new URL(response.url());
            if (pathname.startsWith('/api/auth/'))
              authResponses.push([pathname, response.status()]);
          });
          async function layout() {
            await page.waitForFunction(
              (dir) => document.documentElement.dir === dir,
              ar ? 'rtl' : 'ltr'
            );
            await page.waitForFunction(() =>
              getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()
            );
            const overflow = await page.evaluate(() =>
              document.documentElement.scrollWidth <= innerWidth + 1
                ? null
                : {
                    page: location.pathname,
                    width: innerWidth,
                    scroll: document.documentElement.scrollWidth,
                    overflow: [...document.querySelectorAll('body *')]
                      .map((el) => [
                        el.tagName,
                        el.className?.baseVal || el.className,
                        el.getBoundingClientRect().right,
                      ])
                      .filter(([, , end]) => end > innerWidth + 1)
                      .slice(0, 8),
                  }
            );
            assert.equal(overflow, null, JSON.stringify(overflow));
            const currentTone = await page.evaluate(() => {
              const probe = document.createElement('span');
              probe.style.color = 'light-dark(rgb(1, 2, 3), rgb(4, 5, 6))';
              document.body.append(probe);
              const color = getComputedStyle(probe).color;
              probe.remove();
              return color === 'rgb(1, 2, 3)' ? 'light' : color === 'rgb(4, 5, 6)' ? 'dark' : null;
            });
            assert.equal(currentTone, colorScheme);
          }
          const missing = await page.request.get(origin + '/missing-launch-page');
          assert.equal(missing.status(), 404);
          assert.equal(
            missing.headers()['permissions-policy'],
            'camera=(self), microphone=(self), geolocation=(), payment=()'
          );
          const landing = await page.goto(origin + '/?lang=' + language);
          assert.equal(landing.status(), 200);
          assert.equal(
            await page.locator('meta[property="og:image"]').getAttribute('content'),
            'https://yawmeh.me/branding/og-1200x630' + (ar ? '-ar' : '') + '.png'
          );
          assert.ok(await page.locator('link[rel="alternate"][hreflang="ar"]').count());
          await page.locator('.launch-hero').waitFor();
          assert.equal(await page.locator('.landing-phone-list li').count(), 3);
          assert.ok((await page.locator('.launch-language').boundingBox()).height >= 44);
          await page
            .getByRole('heading', {
              name: t('Your day and your money. One calm place.', 'نهارك ومصرياتك. بمحلّ واحد.'),
            })
            .waitFor();
          await layout();
          await page.locator('.landing-tour summary').click();
          assert.equal(
            await page.locator('video source').getAttribute('src'),
            '/guides/getting-started.' + language + '.mp4'
          );
          assert.equal(await page.locator('video track').getAttribute('srclang'), language);
          assert.equal(await page.locator('[aria-label="[PRICING]"]').isVisible(), false);
          for (const [path, label] of [
            ['privacy', t('Privacy policy', 'الخصوصيّة')],
            ['terms', t('Terms of use', 'الشروط')],
          ]) {
            await page.getByRole('link', { name: label, exact: true }).click();
            await page.waitForURL('**/' + path + '?lang=' + language);
            assert.ok(
              await page.locator('.launch-legal a[href="mailto:baqer.atwi@gmail.com"]').count()
            );
            await layout();
            await page.goBack();
          }
          await page
            .locator('.landing-nav')
            .getByRole('link', { name: t('Sign in', 'سجّل دخول'), exact: true })
            .click();
          await page
            .getByRole('heading', { name: t('Welcome back', 'أهلا فيك من جديد') })
            .waitFor();
          await layout();
          if (width <= 700) {
            const toggle = await page.locator('.auth-language').boundingBox();
            assert.ok(toggle.width >= 44 && toggle.height >= 44);
          }
          await page.goBack();
          await page
            .locator('.landing-nav')
            .getByRole('link', { name: t('Start free', 'بلّش مجّانًا'), exact: true })
            .click();
          await page.getByRole('heading', { name: t('Start fresh', 'بلّش من جديد') }).waitFor();
          await layout();
          await page.locator('[name=name]').fill(t('Launch Member', 'عضو تجريبي'));
          await page.locator('[name=email]').fill('test@example.test');
          await page.locator('[name=password]').fill('TestOnly123!');
          await page.locator('[name=confirm]').fill('TestOnly123!');
          await page
            .getByRole('button', { name: t('Create account', 'اعمل حساب'), exact: true })
            .click();
          await page
            .getByRole('heading', { name: t('You’re on the list', 'إنت عاللائحة') })
            .waitFor()
            .catch(async (error) => {
              error.message +=
                ' ' +
                JSON.stringify({
                  authResponses,
                  visibleError: await page.locator('.signup-panel .error').allTextContents(),
                  invalidFields: await page
                    .locator('.signup-panel input:invalid')
                    .evaluateAll((fields) =>
                      fields.map((field) => [field.name, field.validationMessage])
                    ),
                });
              throw error;
            });
          assert.equal(users[0].active, false);
          assert.equal(users[0].email_verified, false);
          await layout();
          assert.equal(emails.length, 1);
          await page.goto(origin + '/api/auth/verify-email?token=' + emails[0]);
          await page.getByRole('heading', { name: t('Verify your email', 'أكّد إيميلك') }).waitFor();
          await layout();
          await page.getByRole('button', { name: t('Verify my email', 'أكّد إيميلي') }).click();
          await page.getByText(t('Your email is verified.', 'تأكّدنا من إيميلك.')).waitFor();
          await layout();
          users[0].active = true;
          await context.addCookies([
            { name: 'daywell_session', value: 'a'.repeat(64), url: origin },
          ]);
          await page.goto(origin + '/?lang=' + language);
          await page.locator('.workspace-page-header').waitFor();
          const firstRun = page
            .locator('.actionable-empty')
            .filter({ hasText: t('Start with one task.', 'ابدأ بمهمة واحدة.') });
          const defaultLogo = firstRun.locator('.empty-character .assistant-icon-logo');
          await defaultLogo.waitFor();
          assert.equal(await defaultLogo.getAttribute('src'), '/branding/yawmeh-watch-64.webp');
          async function visit(destination) {
            if (width <= 700) await page.locator('.sidebar-toggle').click();
            await page.locator(`.sidebar [data-tour="nav-${destination}"]`).click();
            await layout();
          }
          for (const destination of ['overview', 'money', 'tasks', 'reports']) {
            await visit(destination);
            const tabs = page.locator('.workspace-tabs button');
            await tabs.first().waitFor();
            const count = await tabs.count();
            for (let i = 0; i < count; i++) {
              await tabs.nth(i).click();
              await layout();
            }
          }
          await page.locator('.companion-launcher').click();
          await page.locator('.companion-chat-panel').waitFor();
          await layout();
          await page
            .locator('.companion-chat-panel')
            .getByRole('button', { name: t('Close companion chat', 'إغلاق المحادثة'), exact: true })
            .click();
          await page.locator('.companion-chat-panel').waitFor({ state: 'hidden' });
          for (const [look, label] of [
            ['sage', t('Sage', 'سيج')],
            ['nova', t('Nova', 'نوفا')],
            ['pip', t('Pip', 'بيب')],
            ['logo', t('Yawmeh logo', 'شعار يومِه')],
          ]) {
            await visit('settings');
            const options = page.locator('.companion-look-options');
            assert.equal(await options.getByRole('button').count(), 4);
            const option = options.getByRole('button', { name: label, exact: true });
            await option.click();
            assert.equal(await option.getAttribute('aria-pressed'), 'true');
            await visit('tasks');
            const empty = page.locator('.task-list .empty-character');
            if (look === 'logo') {
              await empty.locator('.assistant-icon-logo').waitFor();
            } else {
              const artwork = empty.locator('.assistant-icon-artwork');
              await artwork.waitFor();
              assert.ok(
                (await artwork.evaluate((icon) => getComputedStyle(icon).backgroundImage)).includes(
                  '/characters/' + look + '-wave.webp'
                )
              );
            }
          }
          await visit('settings');
          await page.getByRole('heading', { name: t('Export my data', 'صدّر بياناتي') }).waitFor();
          await layout();
          for (const [button, extension] of [
            [t('Export JSON', 'صدّر JSON'), '.json'],
            [t('Transactions CSV', 'حركات المصاري CSV'), '.csv'],
            [t('Tasks CSV', 'المهمّات CSV'), '.csv'],
          ]) {
            const downloading = page.waitForEvent('download');
            await page.getByRole('button', { name: button, exact: true }).click();
            assert.ok((await downloading).suggestedFilename().endsWith(extension));
          }
          await page.getByText(t('Delete my account', 'احذف حسابي'), { exact: true }).click();
          await page.locator('details input[name=password]').fill('TestOnly123!');
          await page
            .getByRole('button', { name: t('Confirm permanent deletion', 'أكّد الحذف النهائي') })
            .click();
          await page
            .getByText(t('Your account was deleted.', 'انحذف حسابك.'), { exact: true })
            .waitFor();
          assert.deepEqual(errors, []);
          console.log(
            engine,
            width,
            language,
            colorScheme,
            'public pages, signup, empty workspace and Companion looks, verification, exports and password-confirmed deletion passed'
          );
        } finally {
          await context.close();
          server.closeAllConnections();
          await new Promise((resolve) => server.close(resolve));
        }
      }
} finally {
  await browser.close();
}
