import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createApp } from '../server/src/app.js';
import { publicLandingText } from '../client/src/features/auth/public-landing-text.js';

const server = createApp({ db: {}, authStore: {}, recoveryOptions: null }).listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const screenshots = process.env.LANDING_SCREENSHOTS;
let browser;

try {
  if (screenshots) await mkdir(screenshots, { recursive: true });
  browser = await chromium.launch(
    process.env.LAYOUT_BROWSER ? { channel: process.env.LAYOUT_BROWSER } : {}
  );
  for (const width of [360, 390, 768, 900, 1000, 1280, 1440]) {
    for (const language of ['en', 'ar']) {
      for (const colorScheme of ['light', 'dark']) {
        const text = publicLandingText[language];
        const context = await browser.newContext({
          viewport: { width, height: 900 },
          colorScheme,
          serviceWorkers: 'block',
          reducedMotion: 'reduce',
        });
        try {
          const page = await context.newPage();
          const errors = [];
          page.on('pageerror', (error) => errors.push(error.message));
          const assets = [];
          page.on('request', (request) => assets.push(new URL(request.url()).pathname));
          const response = await page.goto(origin + '/?lang=' + language, {
            waitUntil: 'networkidle',
          });
          assert.equal(response.status(), 200);
          await page.locator('#landing-title').waitFor();
          await page.evaluate(() => document.fonts.ready.then(() => true));
          assert.equal(await page.locator('h1').count(), 1);
          assert.ok((await page.locator('h1').textContent()).includes(text.heroSecond));
          assert.equal(
            await page.locator('html').getAttribute('dir'),
            language === 'ar' ? 'rtl' : 'ltr'
          );
          assert.equal(
            await page.locator('html').evaluate((node) => getComputedStyle(node).colorScheme),
            colorScheme
          );
          assert.ok(await page.locator('meta[name="description"]').getAttribute('content'));
          assert.ok(await page.locator('meta[property="og:title"]').getAttribute('content'));
          assert.ok(await page.locator('meta[property="og:image"]').getAttribute('content'));
          assert.ok(!(await page.title()).includes('undefined'));
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            true
          );
          if (width < 1100) {
            const phone = await page.locator('.landing-phone').boundingBox();
            for (const chip of await page.locator('.landing-chip').all()) {
              const box = await chip.boundingBox();
              assert.ok(box.y >= phone.y + phone.height + 6, 'A floating chip overlaps the phone');
            }
          }
          assert.ok(
            (await page.locator('.landing-marquee').textContent()).includes(
              'مصاريف بالدولار والليرة'
            )
          );
          assert.equal(
            await page.locator('.landing-nav .launch-language').getAttribute('href'),
            '/?lang=' + (language === 'ar' ? 'en' : 'ar')
          );
          assert.equal(await page.locator('.landing-nav [href="#features"]').count(), 1);
          assert.equal(await page.locator('.landing-nav [href="#how"]').count(), 1);
          const navLinks = await page
            .locator('.landing-nav-pages a')
            .evaluateAll((items) => items.map((item) => item.getBoundingClientRect().top));
          assert.ok(Math.abs(navLinks[0] - navLinks[2]) < 2);
          assert.equal(
            await page.locator('a[href="/sign-in?request=1&lang=' + language + '"]').count(),
            3
          );
          assert.equal(
            await page.locator('a[href="/contact?lang=' + language + '#project"]').count(),
            1
          );
          assert.equal(await page.locator('a[href="/privacy?lang=' + language + '"]').count(), 1);
          assert.equal(await page.locator('a[href="/terms?lang=' + language + '"]').count(), 1);
          assert.deepEqual(
            assets.filter((path) => /\/assets\/(App-|RechartsViews-)|^\/guides\//.test(path)),
            []
          );
          assert.equal(
            await page
              .locator('.landing-marquee-track')
              .evaluate((node) => getComputedStyle(node).animationName),
            'none'
          );

          if (screenshots && [390, 1440].includes(width)) {
            await page.screenshot({
              path: join(
                screenshots,
                'landing-' + width + '-' + language + '-' + colorScheme + '.png'
              ),
              fullPage: true,
              animations: 'disabled',
            });
          }

          const amount = page.locator('.landing-currency-value strong');
          assert.equal(await amount.textContent(), '$28.53');
          await page.getByRole('button', { name: 'LBP', exact: true }).click();
          assert.equal(await amount.textContent(), '2,553,250 LBP');
          await page.getByRole('button', { name: 'USD', exact: true }).click();
          assert.equal(await amount.textContent(), '$28.53');

          if (width === 768) await page.emulateMedia({ reducedMotion: 'no-preference' });
          const play = page.locator('.landing-play');
          await play.click();
          if (width === 768) {
            assert.equal(await play.isDisabled(), true);
            await page.locator('.landing-chat-draft[data-visible="true"]').waitFor();
          }
          assert.equal(await play.textContent(), text.replay);
          assert.equal(await page.locator('.landing-chat-draft').isVisible(), true);

          if (width === 390) {
            await page.locator('.landing-tour summary').click();
            assert.equal(
              await page.locator('.landing-tour video source').getAttribute('src'),
              '/guides/getting-started.' + language + '.mp4'
            );
            assert.equal(
              await page.locator('.landing-tour video track').getAttribute('srclang'),
              language
            );
            await page.locator('.landing-tour img').waitFor();
          }
          assert.deepEqual(errors, []);
          console.log('Landing passed', width, language, colorScheme);
        } finally {
          await context.close();
        }
      }
    }
  }
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
