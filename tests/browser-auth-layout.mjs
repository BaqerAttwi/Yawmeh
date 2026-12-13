import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createApp } from '../server/src/app.js';
import { workspaceText } from '../client/src/lib/workspace-text.js';

const source = process.env.PLAYWRIGHT_MODULE || 'playwright';
const { chromium, webkit } = await import(isAbsolute(source) ? pathToFileURL(source).href : source);
const screenshotDir = process.env.AUTH_SCREENSHOTS;
const engine = process.env.LAYOUT_BROWSER || 'chrome';
const browser = await (engine === 'webkit'
  ? webkit.launch()
  : chromium.launch({ channel: engine }));
const signupEnv = {};
const server = createApp({
  db: {},
  authStore: {},
  recoveryOptions: null,
  signupOptions: { env: signupEnv },
}).listen(0, '127.0.0.1');
await once(server, 'listening');
const url = 'http://127.0.0.1:' + server.address().port;

try {
  if (screenshotDir) await mkdir(screenshotDir, { recursive: true });
  for (const [width, height] of [
    [360, 640],
    [390, 700],
    [768, 900],
    [1280, 800],
  ]) {
    for (const language of ['en', 'ar']) {
      for (const colorScheme of ['light', 'dark']) {
        const t = workspaceText(language);
        const context = await browser.newContext({
          viewport: { width, height },
          colorScheme,
          reducedMotion: 'reduce',
          serviceWorkers: 'block',
          isMobile: width <= 390,
          hasTouch: width <= 390,
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await page.route('**/api/auth/options', (route) =>
          route.fulfill({
            json: { google: true, signupMode: 'approval' },
          })
        );
        await page.route('**/api/data', (route) => route.fulfill({ status: 401, json: {} }));
        await page.goto(url + '/sign-in?lang=' + language);
        const screen = page.locator('.auth-screen');
        const tabs = screen.getByRole('tablist');
        const signIn = tabs.getByRole('tab', { name: t('Sign in') });
        const create = tabs.getByRole('tab', { name: t('Create account') });
        await signIn.waitFor();
        assert.equal(await screen.getAttribute('dir'), language === 'ar' ? 'rtl' : 'ltr');
        assert.equal(
          await page.locator('html').evaluate((node) => getComputedStyle(node).colorScheme),
          colorScheme
        );

        async function checkMode(signup) {
          const google = screen.getByRole('link', {
            name: t(signup ? 'Sign up with Google' : 'Continue with Google'),
          });
          const submit = screen.getByRole('button', {
            name: t(signup ? 'Create account' : 'Sign in'),
            exact: true,
          });
          assert.equal(await (signup ? create : signIn).getAttribute('aria-selected'), 'true');
          await google.waitFor();
          const geometry = await screen.evaluate((node) => {
            const panel = node.querySelector('.auth-brand-panel').getBoundingClientRect();
            const sheet = node.querySelector('.auth-sheet').getBoundingClientRect();
            return {
              width: node.clientWidth,
              panelTop: panel.top - node.getBoundingClientRect().top,
              panelWidth: panel.width,
              sheetWidth: sheet.width,
              offset: sheet.top - panel.bottom,
              sameTop: sheet.top - panel.top,
            };
          });
          assert.equal(geometry.panelTop, 0);
          assert.ok(
            Math.abs(geometry.panelWidth - (width >= 960 ? geometry.width / 2 : geometry.width)) < 1
          );
          assert.ok(Math.abs(geometry.sheetWidth - geometry.panelWidth) < 1);
          assert.ok(
            width >= 960 ? Math.abs(geometry.sameTop) < 1 : Math.abs(geometry.offset + 16) < 1
          );
          assert.equal(await google.getAttribute('href'), '/api/auth/google');
          assert.equal(await screen.locator('input[name=email]').getAttribute('dir'), 'ltr');
          assert.equal(
            await screen
              .getByRole('link', { name: t('Privacy'), exact: true })
              .getAttribute('href'),
            '/privacy?lang=' + language
          );
          assert.equal(
            await screen.getByRole('link', { name: t('Terms'), exact: true }).getAttribute('href'),
            '/terms?lang=' + language
          );
          if (screenshotDir && [390, 1280].includes(width)) {
            await page.evaluate(() => document.fonts.ready);
            await page.screenshot({
              path: join(
                screenshotDir,
                `${signup ? 'create-account' : 'sign-in'}-${width}-${language}-${colorScheme}.png`
              ),
              fullPage: true,
              animations: 'disabled',
            });
          }
          for (const control of [
            google,
            screen.locator('input[name=email]'),
            screen.locator('input[name=password]'),
            submit,
          ]) {
            await control.scrollIntoViewIfNeeded();
            const box = await control.boundingBox();
            assert.ok(box && box.x >= 0 && box.x + box.width <= width + 1);
            assert.ok(box.y >= -1 && box.y + box.height <= height + 1);
          }
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        }

        await checkMode(false);
        await create.click();
        await page.evaluate(() => scrollTo(0, 0));
        await checkMode(true);
        const password = screen.locator('input[name=password]');
        await password.fill('OnlyForTests123!');
        assert.equal(await screen.getByRole('meter').getAttribute('aria-valuenow'), '4');
        const eye = screen.locator('.password-toggle').first();
        await eye.click();
        assert.equal(await password.getAttribute('type'), 'text');
        await eye.click();
        assert.equal(await password.getAttribute('type'), 'password');
        if (width === 390 && colorScheme === 'light') {
          await screen.locator('input[name=name]').fill('Sample name');
          await screen.locator('input[name=email]').fill('sample@example.test');
          const confirmation = screen.locator('input[name=confirm]');
          await confirmation.fill('Different123!');
          const signupSubmit = screen.getByRole('button', {
            name: t('Create account'),
            exact: true,
          });
          await signupSubmit.click();
          await screen.getByRole('alert').locator('svg').waitFor();
          assert.equal(await confirmation.getAttribute('aria-invalid'), 'true');

          await page.route('**/api/auth/signup', async (route) => {
            assert.deepEqual(route.request().postDataJSON(), {
              name: 'Sample name',
              email: 'sample@example.test',
              password: 'OnlyForTests123!',
              language,
              turnstileToken: '',
              website: '',
            });
            await route.fulfill({
              status: 409,
              json: { error: 'An account with this email already exists.' },
            });
          });
          await confirmation.fill('OnlyForTests123!');
          await signupSubmit.click();
          await page.waitForSelector('input[name=email][aria-invalid=true]');
          await screen.getByRole('alert').waitFor();
        }
        await create.press('ArrowLeft');
        assert.equal(await signIn.getAttribute('aria-selected'), 'true');
        await screen
          .getByRole('button', {
            name: language === 'ar' ? 'نسيت كلمة السرّ؟' : 'Forgot password?',
            exact: true,
          })
          .click();
        const recovery = screen.locator('.auth-recovery');
        await recovery.locator('input[type=email]').waitFor();
        if (width === 390 && colorScheme === 'light') {
          await page.route('**/api/auth/forgot-password', async (route) => {
            assert.deepEqual(route.request().postDataJSON(), { email: 'sample@example.test' });
            await route.fulfill({ json: { message: 'Check your email.' } });
          });
          await recovery.locator('input[type=email]').fill('sample@example.test');
          await recovery.locator('button[type=submit]').click();
          await recovery.getByRole('status').waitFor();
        }
        await screen
          .getByRole('button', {
            name: language === 'ar' ? 'ارجع لتسجيل الدخول' : 'Back to sign in',
          })
          .click();
        await signIn.waitFor();

        if (width === 360) {
          await screen.locator('input[name=password]').focus();
          await page.setViewportSize({ width, height: 340 });
          for (const control of [
            screen.locator('input[name=password]'),
            screen.locator('.auth-submit'),
          ]) {
            await control.scrollIntoViewIfNeeded();
            const box = await control.boundingBox();
            assert.ok(box && box.y >= -1 && box.y + box.height <= 341);
          }
        }
        if (width === 390 && colorScheme === 'light') {
          for (const query of ['request=1', 'mode=signup']) {
            await page.goto(url + '/sign-in?lang=' + language + '&' + query);
            await create.waitFor();
            assert.equal(await create.getAttribute('aria-selected'), 'true');
          }
        }
        assert.deepEqual(errors, []);
        console.log(`${engine} ${width}×${height} ${language} ${colorScheme} passed`);
        await context.close();
      }
    }
  }
  Object.assign(signupEnv, { TURNSTILE_SITE_KEY: 'fixture', TURNSTILE_SECRET_KEY: 'fixture' });
  for (const width of [280, 320, 360, 1280]) {
    for (const language of ['en', 'ar']) {
      for (const colorScheme of ['light', 'dark']) {
        const context = await browser.newContext({
          viewport: { width, height: 720 },
          colorScheme,
          serviceWorkers: 'block',
        });
        try {
          await context.route('https://challenges.cloudflare.com/**', (route) =>
            route.fulfill({
              contentType: 'application/javascript',
              body: "window.turnstile={render:(selector,opts)=>{const widget=document.querySelector(selector);widget.textContent=opts.size;return selector;},remove:selector=>{document.querySelector(selector).textContent='';}};window.renderCheck();",
            })
          );
          const page = await context.newPage();
          await page.goto(`${url}/sign-in?request=1&lang=${language}`);
          const check = page.locator('.auth-human-check');
          async function assertWidget(currentWidth) {
            const compact = currentWidth < 360;
            const frame = check.contentFrame();
            await frame.getByText(compact ? 'compact' : 'flexible', { exact: true }).waitFor();
            await page.locator(`.auth-human-check[height="${compact ? 140 : 65}"]`).waitFor();
            const box = await check.boundingBox();
            assert.ok(
              box && box.width >= (compact ? 150 : 300) && box.height >= (compact ? 140 : 65)
            );
            assert.equal(
              await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
              true
            );
          }
          await assertWidget(width);
          if (width === 280) {
            await page.setViewportSize({ width: 360, height: 720 });
            await assertWidget(360);
            await page.setViewportSize({ width, height: 720 });
            await assertWidget(width);
          }
          console.log(`${engine} Turnstile ${width}px ${language} ${colorScheme} passed`);
        } finally {
          await context.close();
        }
      }
    }
  }
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
