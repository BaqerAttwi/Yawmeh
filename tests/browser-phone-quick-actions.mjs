import assert from 'node:assert/strict';
import { once } from 'node:events';
import { isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createApp } from '../server/src/app.js';
import { workspaceText } from '../client/src/lib/workspace-text.js';
import { memoryDatabase } from './helpers/memory-db.js';

const module = process.env.PLAYWRIGHT_MODULE || 'playwright';
const { chromium, webkit } = await import(isAbsolute(module) ? pathToFileURL(module).href : module);
const engine = process.env.LAYOUT_BROWSER || 'chrome';
const users = [['money', 'tasks'], ['tasks'], ['money']].map((permissions, index) => ({
  id: index + 1,
  name: 'Sample',
  email: 'sample' + index + '@test.local',
  active: true,
  role: 'user',
  permissions,
  current_rate: 89500,
}));
let user = users[0];
const server = createApp({
  db: memoryDatabase({}, users),
  authStore: { session: async () => user, listSessions: async () => [] },
  recoveryOptions: null,
}).listen(0, '127.0.0.1');
await once(server, 'listening');
const url = 'http://127.0.0.1:' + server.address().port;
const styles = [
  ['lime', 'logo'],
  ['ocean', 'sage'],
  ['coral', 'nova'],
  ['emerald', 'pip'],
];
let browser;
try {
  browser =
    engine === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: engine });
  async function scenario({
    language = 'en',
    colorScheme = 'light',
    palette = 'lime',
    look = 'logo',
    width = 390,
    account = 0,
    full = false,
    canScan = true,
  } = {}) {
    user = users[account];
    const t = workspaceText(language),
      ar = language === 'ar';
    const context = await browser.newContext({
      viewport: { width, height: 844 },
      colorScheme,
      reducedMotion: full && !ar ? 'no-preference' : 'reduce',
      serviceWorkers: 'block',
    });
    await context.route('**/api/companion/ai', (route) =>
      route.fulfill({ json: { available: canScan } })
    );
    await context.addInitScript(
      ({ language, palette, look, id, full }) => {
        localStorage.setItem('yawmeh:workspace-language:live:' + id, language);
        localStorage.setItem('daywell-companion:live:' + id + ':look', look);
        localStorage.setItem('yawmeh.palette', palette);
        if (full) {
          for (const title of ['Sample receipt', 'Receipt to discard']) {
            const key = title.replaceAll(' ', '-');
            localStorage.setItem(
              'yawmeh:receipt-review:' + id + ':' + key,
              JSON.stringify({
                id: key,
                createdAt: Date.now(),
                language,
                initial: {
                  title,
                  date: '2026-11-20',
                  amount: 15,
                  currency: 'USD',
                  receipt: { currency: 'USD', items: [] },
                },
              })
            );
          }
        }
      },
      { language, palette, look, id: user.id, full }
    );
    await context.addCookies([{ name: 'daywell_session', value: 'a'.repeat(64), url }]);
    const page = await context.newPage(),
      errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.setDefaultTimeout(10000);
    const ai = page.waitForResponse(
      (response) => new URL(response.url()).pathname === '/api/companion/ai'
    );
    await page.goto(url);
    const companion = page.locator('.companion-launcher');
    const transparent = (locator) =>
      locator.evaluate(
        (element) => getComputedStyle(element).backgroundColor === 'rgba(0, 0, 0, 0)'
      );
    if (width > 700) {
      assert.equal(await page.locator('.phone-add').count(), 0);
      assert.equal(await transparent(companion.locator('.assistant-icon')), true);
      await page.locator('.today-actions [data-tour="today-add"]').click();
      await page.getByRole('dialog', { name: t('Quick add'), exact: true }).waitFor();
    } else {
      await ai;
      const add = page.getByRole('button', { name: t('Add'), exact: true });
      assert.equal(await transparent(companion), true);
      assert.equal(await transparent(page.locator('.companion-dock')), true);
      const launcher = await companion.boundingBox();
      assert.deepEqual([launcher.width, launcher.height], [56, 56]);
      await companion.click();
      const header = page.locator('.companion-header-avatar');
      assert.equal(await transparent(header), true);
      assert.equal(await transparent(header.locator('.companion-portrait')), true);
      await page.locator('.companion-panel-header>button').last().click();
      const bar = page.locator('.phone-navigation');
      const masks = await bar.evaluate((node) => {
        const readMask = (style) => style.maskImage || style.webkitMaskImage;
        return [
          readMask(getComputedStyle(node, '::before')),
          readMask(getComputedStyle(node, '::after')),
          readMask(getComputedStyle(node.querySelector('.phone-add-cradle'))),
        ];
      });
      for (const [index, radius] of [44, 44, 46.2].entries()) {
        assert.match(masks[index], /radial-gradient/);
        const stops = [...masks[index].matchAll(/([\d.]+)px/g)].map((match) => Number(match[1]));
        assert.ok(
          Math.abs(stops.at(-2) - radius) < 0.01 && Math.abs(stops.at(-1) - radius - 0.4) < 0.01,
          masks[index]
        );
      }
      const cradle = bar.locator('.phone-add-cradle');
      const barBox = await bar.boundingBox(),
        addBox = await add.boundingBox(),
        cradleBox = await cradle.boundingBox();
      assert.deepEqual([addBox.width, addBox.height], [60, 60]);
      assert.deepEqual([cradleBox.width, cradleBox.height], [88, 44]);
      assert.ok(Math.abs(cradleBox.x + 44 - width / 2) < 1 && Math.abs(cradleBox.y - barBox.y) < 1);
      assert.ok(
        Math.abs(addBox.x + 30 - width / 2) < 1 && Math.abs(addBox.y - barBox.y + 32.4) < 1
      );
      const plus = await add.locator('svg').boundingBox();
      assert.deepEqual([plus.width, plus.height], [28, 28]);
      assert.ok(
        Math.abs(plus.x + 14 - addBox.x - 30) < 1 && Math.abs(plus.y + 14 - addBox.y - 30) < 1,
        JSON.stringify({ addBox, plus })
      );
      const triggerStyle = await add.evaluate((node) => {
        const { backgroundColor, color } = getComputedStyle(node);
        return { backgroundColor, color };
      });
      assert.equal(
        await cradle.evaluate((node) => getComputedStyle(node).backgroundColor),
        triggerStyle.backgroundColor
      );
      if (full && process.env.PHONE_QUICK_SCREENSHOT_DIR)
        await page.screenshot({
          path: join(process.env.PHONE_QUICK_SCREENSHOT_DIR, 'yawmeh-cradle-' + language + '.png'),
        });
      assert.ok(ar ? launcher.x + 56 < width / 2 : launcher.x > width / 2);
      const fan = page.getByRole('dialog', { name: t('Quick actions') });
      const actions = fan.locator('.phone-quick-action');
      await add.click();
      await fan.waitFor();
      if (canScan && account !== 1) await fan.locator('[data-action="scan"]').waitFor();
      const expected =
        account === 1
          ? ['task']
          : account === 2
            ? ['scan', 'expense', 'income', 'more']
            : ['scan', 'expense', 'income', 'task', 'more'];
      if (!canScan && account !== 1) expected.shift();
      assert.deepEqual(
        await actions.evaluateAll((rows) => rows.map((row) => row.dataset.action)),
        expected
      );
      assert.equal(await add.getAttribute('aria-controls'), await fan.getAttribute('id'));
      assert.equal(await add.getAttribute('aria-expanded'), 'true');
      await fan.evaluate((node) =>
        Promise.all(node.getAnimations({ subtree: true }).map((animation) => animation.finished))
      );
      assert.ok(
        await actions.evaluateAll(
          (nodes, style) =>
            nodes.every((node) => {
              const { backgroundColor, color } = getComputedStyle(node);
              return backgroundColor === style.backgroundColor && color === style.color;
            }),
          triggerStyle
        )
      );
      assert.equal(
        await fan.evaluate((node, { x, y }) => node.contains(document.elementFromPoint(x, y)), {
          x: launcher.x + 28,
          y: launcher.y + 28,
        }),
        true
      );
      const positions = await actions.evaluateAll((rows) =>
        rows.map((row) => {
          const { x, y, width, height } = row.getBoundingClientRect();
          const label = row.querySelector('.phone-quick-label').getBoundingClientRect();
          return {
            x,
            y,
            width,
            height,
            labelLeft: label.left,
            labelRight: label.right,
            labelBottom: label.bottom,
          };
        })
      );
      if (full && process.env.PHONE_QUICK_SCREENSHOT_DIR)
        await page.screenshot({
          path: join(process.env.PHONE_QUICK_SCREENSHOT_DIR, 'yawmeh-quick-' + language + '.png'),
        });
      assert.ok(
        positions.every(
          (box) =>
            Math.abs(box.width - 56) < 0.1 &&
            Math.abs(box.height - 56) < 0.1 &&
            box.labelLeft >= 0 &&
            box.labelRight <= width &&
            box.labelBottom <= barBox.y + 1
        ),
        JSON.stringify({ barBox, positions })
      );
      assert.ok(
        positions.every(
          (box, index) =>
            !index || (ar ? box.x < positions[index - 1].x : box.x > positions[index - 1].x)
        )
      );
      assert.equal(await actions.first().evaluate((node) => node === document.activeElement), true);
      await page.keyboard.press('Shift+Tab');
      const last = fan.locator('button').last();
      assert.equal(await last.evaluate((node) => node === document.activeElement), true);
      await page.keyboard.press('Tab');
      assert.equal(await actions.first().evaluate((node) => node === document.activeElement), true);
      if (expected.length > 1) {
        await page.keyboard.press(ar ? 'ArrowLeft' : 'ArrowRight');
        assert.equal(
          await actions.nth(1).evaluate((node) => node === document.activeElement),
          true
        );
      }
      await page.keyboard.press('Escape');
      await fan.waitFor({ state: 'hidden' });
      assert.equal(await add.evaluate((node) => node === document.activeElement), true);
      await add.click();
      await fan.locator('.phone-quick-scrim').click({ position: { x: 10, y: 10 } });
      await fan.waitFor({ state: 'hidden' });

      if (full) {
        const modal = page.locator('dialog[open]');
        const saved = (count) => t('Saved drafts ({count}) · Review', { count });
        for (const [action, field] of [
          ['expense', 'name=amount'],
          ['income', 'name=saved'],
          ['task', 'name=due'],
          ['scan', 'type=file'],
          ['more', 'class=transaction-choices'],
        ]) {
          await add.click();
          await fan.locator('[data-action="' + action + '"]').click();
          await modal
            .locator('[' + field + ']')
            .first()
            .waitFor({ state: action === 'scan' ? 'attached' : 'visible' });
          if (action === 'expense' || action === 'more') {
            await modal.getByRole('button', { name: saved(2), exact: true }).click();
            await modal
              .locator('.money-review-list')
              .getByText('Sample receipt', { exact: true })
              .waitFor();
            await modal.getByRole('button', { name: t('Back'), exact: true }).click();
            await modal
              .locator('[' + field + ']')
              .first()
              .waitFor();
          }
          await page.keyboard.press('Escape');
          await modal.waitFor({ state: 'hidden' });
        }
        await add.click();
        assert.equal(await fan.locator('.phone-quick-count').textContent(), '2');
        await fan.getByRole('button', { name: saved(2), exact: true }).click();
        const drafts = modal.locator('.money-review-list');
        await drafts.getByText('Sample receipt', { exact: true }).waitFor();
        assert.ok(await drafts.locator('small').first().textContent());
        page.once('dialog', (dialog) => dialog.accept());
        await drafts
          .locator('.money-review-row')
          .filter({ hasText: 'Receipt to discard' })
          .getByRole('button', { name: t('Discard draft'), exact: true })
          .click();
        await drafts.getByText('Receipt to discard', { exact: true }).waitFor({ state: 'hidden' });
        await modal.getByRole('button', { name: saved(1), exact: true }).waitFor();
        await drafts.getByRole('button', { name: t('Review receipt'), exact: true }).click();
        assert.equal(await modal.locator('[name=title]').inputValue(), 'Sample receipt');
        await page.keyboard.press('Escape');
        await modal.waitFor({ state: 'hidden' });
        await add.click();
        assert.equal(await fan.locator('.phone-quick-count').textContent(), '1');
        await page.keyboard.press('Escape');
        await fan.waitFor({ state: 'hidden' });
        await bar.locator('[data-phone-page="money"]').click();
        assert.equal(
          await page
            .locator('.money-review')
            .filter({ hasText: 'Sample receipt' })
            .getAttribute('open'),
          ''
        );
      } else if (account === 1) {
        await add.click();
        await fan.getByRole('button', { name: t('Task'), exact: true }).click();
        await page.locator('dialog[open] input[name=due]').waitFor();
      }
    }
    assert.deepEqual(errors, []);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true
    );
    await context.close();
    console.log(
      engine,
      width,
      language,
      colorScheme,
      palette,
      look,
      user.permissions.join('/'),
      'passed'
    );
  }
  for (const language of ['en', 'ar'])
    for (const colorScheme of ['light', 'dark'])
      for (const [palette, look] of styles) {
        await scenario({
          language,
          colorScheme,
          palette,
          look,
          full:
            language === 'en'
              ? palette === 'lime' && colorScheme === 'light'
              : palette === 'emerald' && colorScheme === 'dark',
        });
      }
  await scenario({ account: 1 });
  await scenario({ account: 2, language: 'ar' });
  await scenario({ canScan: false });
  await scenario({ width: 1280 });
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
