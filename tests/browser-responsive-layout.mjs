import { workspaceText } from '../client/src/lib/workspace-text.js';
import { openCompanionMore } from './helpers/companion-tools.mjs';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createApp } from '../server/src/app.js';
import { demoData } from '../client/src/features/demo/data.js';
import { memoryDatabase } from './helpers/memory-db.js';

const module = process.env.PLAYWRIGHT_MODULE || 'playwright';
const { chromium, webkit } = await import(isAbsolute(module) ? pathToFileURL(module).href : module);
const engine = process.env.LAYOUT_BROWSER || 'msedge';
const user = {
  id: 1,
  name: 'Alex Responsiveness Tester',
  email: 'alex.responsive@example.test',
  reminder_email: 'alex.responsive@example.test',
  role: 'admin',
  active: true,
  permissions: ['money', 'tasks', 'assistant'],
  current_rate: 89000,
};
const data = demoData();
const records = Object.fromEntries(
  Object.entries(data)
    .filter(([, value]) => Array.isArray(value))
    .map(([key, value]) => [key, value.map((row) => ({ ...row, user_id: 1 }))])
);
const longBudgetTitle = 'A_Long_Unbroken_Budget_Label_That_Must_Wrap_Inside_Its_Panel';
const longItemTitle = 'قهوةومشترياتلجميعأفرادالعائلةفيعطلةنهايةالأسبوع';
const purchases = [
  {
    id: 999,
    title: longItemTitle,
    amount: 123456.78,
    currency: 'LBP',
    category: 'Health',
    icon: 'heart-pulse',
    price: 'LBP 123,456.78',
  },
  {
    id: 1000,
    title: 'Cafe test item',
    amount: 4.5,
    category: 'Café',
    icon: 'coffee',
    price: '$4.50',
  },
  {
    id: 1001,
    title: 'Grocery test item',
    amount: 12,
    currency: 'USD',
    category: 'Groceries',
    icon: 'shopping-basket',
    price: '$12.00',
  },
  {
    id: 1002,
    title: 'Other test item',
    amount: 7,
    currency: 'USD',
    category: 'A custom category',
    icon: 'shopping-bag',
    price: '$7.00',
  },
];
records.items.unshift(...purchases.map(({ icon, price, ...item }) => ({ ...item, user_id: 1 })));
records.budgets.push({
  id: 999,
  user_id: 1,
  title: longBudgetTitle,
  amount: 95000000,
  start: data.budgets[0].start,
  end: data.budgets[0].end,
});
records.budgets.push({
  id: 998,
  user_id: 1,
  title: longItemTitle,
  amount: 100,
  start: data.budgets[0].start,
  end: data.budgets[0].end,
});
records.entries.push(
  {
    ...records.entries[3],
    id: 997,
    title: longItemTitle,
    amount: -100,
    currency: 'USD',
    exchange_rate: 89000,
  },
  {
    ...records.entries[3],
    id: 998,
    title: 'معاملة كبيرة بالدولار',
    amount: 987654321,
    currency: 'USD',
    exchange_rate: 89000,
  },
  {
    ...records.entries[3],
    id: 999,
    title: 'معاملة كبيرة بالليرة',
    amount: 987654321,
    currency: 'LBP',
    exchange_rate: 89000,
  }
);
const settings = { signup_mode: 'approval', chat_daily: 10, receipt_daily: 10, global_daily: 100 };
const ai = { total: 0, chat: 0, receipt: 0 };
const authStore = {
  session: async () => user,
  listSessions: async () => [],
  list: async () => [user],
  launchSettings: async () => settings,
  launchAIStatus: async () => ai,
  usage: async () => ({ activity: [], counts: {}, ai_requests_month: 0 }),
};
const server = createApp({
  db: memoryDatabase(records, [user]),
  authStore,
  recoveryOptions: null,
}).listen(0, '127.0.0.1');
await once(server, 'listening');
const url = 'http://127.0.0.1:' + server.address().port,
  issues = [];
const sizes = [
  [320, 640],
  [360, 800],
  [390, 844],
  [700, 900],
  [1280, 900],
].filter(
  ([width]) =>
    !process.env.LAYOUT_WIDTHS || process.env.LAYOUT_WIDTHS.split(',').includes(String(width))
);
let browser;
try {
  browser =
    engine === 'webkit'
      ? await webkit.launch({ headless: true })
      : await chromium.launch({
          headless: true,
          ...(process.env.LAYOUT_BROWSER_EXECUTABLE
            ? { executablePath: process.env.LAYOUT_BROWSER_EXECUTABLE }
            : { channel: engine }),
        });
  for (const [width, height] of sizes)
    for (const rtl of [false, true])
      for (const colorScheme of ['light', 'dark']) {
        const t = workspaceText(rtl ? 'ar' : 'en');
        const context = await browser.newContext({
          viewport: { width, height },
          locale: rtl ? 'ar-LB' : 'en-US',
          colorScheme,
          reducedMotion: 'reduce',
        });
        const look = { 320: 'sage', 360: 'nova', 390: 'pip', 700: 'sage' }[width];
        if (look)
          await context.addInitScript(
            (look) => localStorage.setItem('daywell-companion:live:1:look', look),
            look
          );
        await context.route('https://**/*', (route) => route.abort());
        await context.route('**/api/system/status', (route) =>
          route.fulfill({
            json: {
              database: { reachable: true, ready: true, missing: [] },
              email: { configured: false },
              ai: {},
              timezone: 'Asia/Beirut',
            },
          })
        );
        if (rtl)
          await context.addInitScript(() => {
            localStorage.setItem('yawmeh:workspace-language:live:1', 'ar');
            localStorage.setItem('daywell-companion:live:1:language', 'ar');
          });
        const page = await context.newPage();
        const brandingErrors = [];
        page.on('response', (response) => {
          if (new URL(response.url()).pathname.startsWith('/branding/') && response.status() >= 400)
            brandingErrors.push(response.url());
        });
        async function checkLogo(selector, asset, pixels) {
          const logo = page.locator(selector);
          assert.equal(await logo.getAttribute('src'), '/branding/' + asset);
          assert.equal(await logo.getAttribute('decoding'), 'async');
          assert.equal(
            await logo.evaluate(async (img) => {
              await img.decode();
              return img.naturalWidth;
            }),
            pixels
          );
        }
        page.setDefaultTimeout(8000);
        page.on('pageerror', (error) =>
          issues.push({ width, height, rtl, name: 'Page error', error: error.message })
        );
        async function check(name, selector) {
          const problems = await page.evaluate(
            ({ selector, longBudgetTitle }) => {
              const result = [];
              if (document.documentElement.scrollWidth > innerWidth + 1)
                result.push('page width ' + document.documentElement.scrollWidth);
              const main = document.querySelector('.main-shell>main');
              if (main && main.scrollWidth > main.clientWidth + 1)
                result.push('workspace width ' + main.scrollWidth + '/' + main.clientWidth);
              for (const row of document.querySelectorAll('.budget-overview-row')) {
                if (!row.textContent.includes(longBudgetTitle)) continue;
                const bounds = row.getBoundingClientRect();
                for (const label of row.querySelectorAll('span')) {
                  const range = document.createRange();
                  range.selectNodeContents(label);
                  if (
                    [...range.getClientRects()].some(
                      (rect) => rect.left < bounds.left - 1 || rect.right > bounds.right + 1
                    )
                  ) {
                    result.push('budget text exceeds its row');
                  }
                }
              }
              if (!selector) return result;
              const box = document.querySelector(selector);
              if (!box) return [...result, 'missing ' + selector];
              const rect = box.getBoundingClientRect(),
                touch = (r, s) =>
                  Math.min(r.right, s.right) - Math.max(r.left, s.left) > 2 &&
                  Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top) > 2;
              const bounds = (r) => [r.left, r.top, r.right, r.bottom].map(Math.round).join(',');
              const inBounds =
                rect.width > 0 &&
                rect.height > 0 &&
                rect.left >= -1 &&
                rect.top >= -1 &&
                rect.right <= innerWidth + 1 &&
                rect.bottom <= innerHeight + 1;
              if (!inBounds) result.push(selector + ' outside viewport (' + bounds(rect) + ')');
              if (box.matches('.companion-chat-panel')) {
                for (const child of box.querySelectorAll(
                  '.companion-panel-header,.companion-composer,.companion-bottom-tools'
                )) {
                  const r = child.getBoundingClientRect();
                  if (r.width && r.height) {
                    const verticallyScrollable = ['auto', 'scroll'].includes(
                      getComputedStyle(box).overflowY
                    );
                    if (
                      r.left < rect.left - 1 ||
                      r.right > rect.right + 1 ||
                      (!verticallyScrollable && r.bottom > rect.bottom + 1)
                    ) {
                      result.push(
                        child.className + ' clipped by companion panel (' + bounds(r) + ')'
                      );
                    }
                  }
                }
              }
              if (box.matches('.topbar')) {
                const controls = [
                  ...box.querySelectorAll(
                    '.sidebar-toggle,.sync-status,.language-switch,.theme-menu>summary,.topbar-notifications,.avatar'
                  ),
                ].filter(
                  (el) =>
                    el.getBoundingClientRect().width && getComputedStyle(el).visibility !== 'hidden'
                );
                for (let i = 0; i < controls.length; i++)
                  for (let j = i + 1; j < controls.length; j++) {
                    if (
                      touch(
                        controls[i].getBoundingClientRect(),
                        controls[j].getBoundingClientRect()
                      )
                    )
                      result.push(controls[i].className + ' overlaps ' + controls[j].className);
                  }
              }
              return result;
            },
            { selector, longBudgetTitle }
          );
          if (problems.length) issues.push({ width, height, rtl, colorScheme, name, problems });
        }
        await page.goto(url + '/sign-in?lang=' + (rtl ? 'ar' : 'en'));
        await page
          .getByRole('heading', { name: rtl ? 'أهلا فيك من جديد' : 'Welcome back.' })
          .waitFor();
        await checkLogo('.login-story .brand-logo', 'yawmeh-logo-128.webp', 128);
        assert.deepEqual(
          await page
            .locator('link[rel="icon"]')
            .evaluateAll((icons) =>
              icons.map((icon) => [icon.getAttribute('href'), icon.type, icon.sizes.value])
            ),
          [
            ['/branding/favicon-32.png', 'image/png', '32x32'],
            ['/branding/favicon-48.png', 'image/png', '48x48'],
          ]
        );
        await check('Login');
        const links = page.locator('.login-links button');
        for (const button of await links.all())
          assert.ok((await button.boundingBox()).height >= 44);
        await page
          .getByRole('button', { name: rtl ? 'اطلب دخول' : 'Request access', exact: true })
          .click();
        await page
          .getByRole('heading', { name: rtl ? 'اعمل حسابك' : 'Create your account', exact: true })
          .waitFor();
        await check('Sign-up');
        await page
          .getByRole('button', {
            name: rtl ? 'عندك حساب؟ سجّل دخول' : 'Already have an account? Sign in',
            exact: true,
          })
          .click();
        await context.addCookies([{ name: 'daywell_session', value: 'a'.repeat(64), url }]);
        await page.reload();
        await page.locator('.workspace-page-header').waitFor();
        assert.equal(
          await page
            .locator('.workspace-page-header')
            .evaluate((header) => getComputedStyle(header).position),
          'static'
        );
        const tabRows = await page
          .locator('.overview-tabs button')
          .evaluateAll(
            (buttons) => new Set(buttons.map((button) => button.getBoundingClientRect().top)).size
          );
        assert.equal(tabRows, 1, 'Overview tabs share one horizontal row');
        assert.equal(await page.getByRole('dialog', { name: 'Start here' }).count(), 0);
        if (width <= 700) {
          for (const control of ['.topbar .language-switch', '.launcher-wrap>button.avatar']) {
            const bounds = await page.locator(control).boundingBox();
            assert.ok(bounds.width >= 44 && bounds.height >= 44);
          }
          assert.equal(await page.locator('.topbar .breadcrumb').isVisible(), false);
          await check('Phone navigation', '.phone-navigation');
          await page.locator('.phone-add').click();
          await page.locator('[data-action="more"]').click();
          const quickAdd = page.getByRole('dialog', { name: t('Quick add') });
          await quickAdd.getByRole('button', { name: new RegExp(t('Add task')) }).waitFor();
          await page.keyboard.press('Escape');
          await quickAdd.waitFor({ state: 'hidden' });
        }
        await checkLogo('.sidebar .brand-logo', 'yawmeh-watch-64.webp', 64);
        if (look) {
          const launcher = page.locator('.companion-launcher');
          await launcher.waitFor();
          const portrait = launcher.locator('.companion-portrait');
          const [size, art] = await Promise.all([
            launcher.boundingBox(),
            portrait.evaluate(async (element) => {
              const css = getComputedStyle(element);
              const img = new Image();
              img.src = css.backgroundImage.slice(4, -1).replace(/^["']|["']$/g, '');
              await img.decode();
              return [
                new URL(img.src).pathname,
                img.naturalWidth,
                css.backgroundSize,
                css.backgroundPosition.split(' ').map(parseFloat),
                css.animationName,
              ];
            }),
          ]);
          assert.deepEqual([size.width, size.height], [56, 56]);
          assert.deepEqual(art, [
            `/characters/${look}-wave.webp`,
            768,
            '400% 200%',
            [0, 0],
            'none',
          ]);
          assert.equal(
            await portrait.evaluate(
              (element) => getComputedStyle(element, '::after').animationName
            ),
            'none'
          );
          await page.emulateMedia({ reducedMotion: 'no-preference' });
          assert.deepEqual(
            await portrait.evaluate((element) => [
              getComputedStyle(element).animationName,
              getComputedStyle(element, '::after').animationName,
            ]),
            ['none', 'companion-idle']
          );
          await page.emulateMedia({ reducedMotion: 'reduce' });
        } else
          await checkLogo('.companion-launcher .assistant-icon-logo', 'yawmeh-watch-64.webp', 64);
        await check('Top bar', '.topbar');
        for (const [label, toggle, popup] of [
          ['Sync', '.sync-status', '.sync-menu .topbar-popover'],
          ['Theme', '.theme-menu summary', '.theme-menu .topbar-popover'],
          ['Account', '[aria-label="Account menu"]', '.account-menu'],
        ]) {
          await page.locator(toggle).click();
          await page.locator(popup).waitFor();
          await check(label, popup);
          await page.locator(toggle).click();
        }
        async function go(name) {
          if (width <= 700) await page.locator('.sidebar-toggle').click();
          if (name === 'Reports') await page.locator('.sidebar [data-tour="nav-reports"]').click();
          else await page.locator('.sidebar').getByRole('button', { name, exact: true }).click();
        }
        async function checkPhoneScroll() {
          if (width > 700) return;
          const {
            position,
            innerScroll,
            last,
            railTop,
            railBottom,
            launcherTop,
            launcherBottom,
            barTop,
            padding,
            viewport,
          } = await page.evaluate(async () => {
            const main = document.querySelector('.main-shell>main');
            const content = main.querySelector('.workspace-page-content');
            const dock = document.querySelector('.sidebar-closed .companion-launcher');
            const nav = document.querySelector('.phone-navigation');
            const start = window.scrollY;
            window.scrollTo(0, document.documentElement.scrollHeight);
            await new Promise(requestAnimationFrame);
            const launcher = dock.getBoundingClientRect();
            const rail = dock.closest('.companion-dock').getBoundingClientRect();
            const result = {
              position: window.scrollY,
              innerScroll: main.scrollTop,
              last: content.getBoundingClientRect().bottom,
              railTop: rail.top,
              railBottom: rail.bottom,
              launcherTop: launcher.top,
              launcherBottom: launcher.bottom,
              barTop: nav.getBoundingClientRect().top,
              padding: parseFloat(getComputedStyle(main).paddingBlockEnd),
              viewport: innerHeight,
            };
            window.scrollTo(0, start);
            return result;
          });
          assert.ok(position > 0, 'The document scrolls on phones');
          assert.equal(innerScroll, 0, 'Main does not have an inner vertical scroll');
          assert.ok(last <= railTop + 1, 'The last content scrolls above the Companion rail');
          assert.ok(
            launcherTop >= railTop &&
              launcherBottom <= railBottom &&
              Math.abs(railBottom - barTop) <= 1
          );
          assert.ok(
            Math.abs(padding - (viewport - railTop)) <= 1,
            'Page padding matches the phone rail and navigation'
          );
        }
        for (const tab of ['Today', 'Dashboard', 'Calendar', 'Weekly review']) {
          if (tab === 'Dashboard')
            await page.locator('[data-tour="today-dashboard"]').scrollIntoViewIfNeeded();
          else
            await page
              .locator('.overview-tabs')
              .getByRole('button', { name: t(tab), exact: true })
              .click();
          if (rtl && (tab === 'Today' || tab === 'Dashboard')) {
            assert.match(await page.locator('.page-date').textContent(), /\p{Script=Arabic}/u);
          }
          if (tab === 'Today') {
            const actions = page.locator('.today-actions>.button-row');
            assert.equal(await actions.locator('button').count(), width <= 700 ? 0 : 3);
            if (width <= 700) {
              assert.equal(
                await page
                  .locator('.today-actions')
                  .evaluate((node) => getComputedStyle(node).marginBlockStart),
                '0px'
              );
              await page
                .locator('.phone-navigation')
                .getByRole('button', { name: t('Home'), exact: true })
                .waitFor();
              await page.locator('.phone-add').click();
              await page.locator('[data-action="more"]').click();
              const menu = page.locator('.quick-add-dialog[open]');
              await menu.waitFor();
              assert.equal(
                await menu.locator('.transaction-choices strong').first().textContent(),
                t('Scan receipt')
              );
              await page.keyboard.press('Escape');
              await menu.waitFor({ state: 'hidden' });
            }
            for (const { title, icon, price } of purchases) {
              const purchase = page
                .locator('.quick-purchase-card button')
                .filter({ hasText: title });
              const badge = purchase.locator('span').first();
              await badge.locator(`svg.lucide-${icon}`).waitFor();
              assert.equal(
                (await purchase.locator('small').innerText()).replace(/\s+/g, ' '),
                price
              );
              assert.ok(
                await badge.evaluate((node) => {
                  const center = node.getBoundingClientRect(),
                    art = node.querySelector('svg').getBoundingClientRect();
                  const css = getComputedStyle(node);
                  return (
                    css.display === 'grid' &&
                    css.alignItems === 'center' &&
                    css.justifyItems === 'center' &&
                    Math.abs(center.x + center.width / 2 - art.x - art.width / 2) < 1 &&
                    Math.abs(center.y + center.height / 2 - art.y - art.height / 2) < 1
                  );
                }),
                'The item icon is centered inside its badge'
              );
            }
          }
          if (rtl && tab === 'Today') {
            const purchase = page
              .locator('.quick-purchase-card button')
              .filter({ hasText: longItemTitle });
            assert.equal(await purchase.locator('small').getAttribute('dir'), 'ltr');
            const fits = await purchase.evaluate((row) => {
              const { left, right } = row.getBoundingClientRect();
              const label = row.querySelector('strong').getBoundingClientRect(),
                price = row.querySelector('small').getBoundingClientRect();
              return price.left >= left && label.right <= right && price.right <= label.left + 1;
            });
            assert.ok(fits, 'Arabic purchase label and price fit in the row');
          }
          if (tab === 'Dashboard') {
            await page
              .locator('.budget-overview-row')
              .getByText(longBudgetTitle, { exact: true })
              .waitFor();
            if (width <= 700) {
              const disclosure = page.locator('.budget-notices-compact');
              assert.equal(await disclosure.getAttribute('open'), null);
              await disclosure.locator('summary').click();
            }
            const alert = page.locator('.budget-notice.urgent').first();
            await alert.getByRole('progressbar').waitFor();
            const expected = await alert.evaluate((node) => {
              const probe = document.createElement('span');
              probe.style.color = 'var(--expense)';
              node.append(probe);
              const color = getComputedStyle(probe).color;
              probe.remove();
              return color;
            });
            assert.equal(
              await alert
                .getByRole('progressbar')
                .evaluate((node) => getComputedStyle(node).accentColor),
              expected
            );
            await checkPhoneScroll();
          } else
            assert.equal(await page.locator('.budget-notices:not(.today-dashboard *)').count(), 0);
          await check(tab);
        }
        await go('Money');
        for (const tab of [
          'Transactions',
          'Savings',
          'Goals',
          'Items',
          'Budgets',
          'Subscriptions',
        ]) {
          await page
            .getByRole('group', { name: t('Money views') })
            .getByRole('button', { name: t(tab), exact: true })
            .click();
          if (tab === 'Transactions') {
            const negative = page
              .locator('.transaction-register tr')
              .filter({ hasText: longItemTitle })
              .locator('.register-amount');
            assert.equal(await negative.textContent(), '−$100.00');
            if (width <= 700)
              assert.equal(
                await page
                  .locator('.transaction-toolbar .search-box input')
                  .getAttribute('placeholder'),
                t('Search…')
              );
            await checkPhoneScroll();
          }
          if (tab === 'Items') {
            for (const { title, icon, price } of purchases) {
              const tile = page
                .locator('.saved-item-category .item-tile')
                .filter({ has: page.getByRole('heading', { name: title, exact: true }) });
              await tile.locator(`svg.lucide-${icon}`).waitFor();
              assert.equal((await tile.locator('h2').innerText()).replace(/\s+/g, ' '), price);
            }
            await page
              .getByRole('button', {
                name: t('Adjust {item} purchase', { item: longItemTitle }),
                exact: true,
              })
              .click();
            const form = page.locator('dialog[open]');
            assert.equal(await form.locator('select[name="currency"]').inputValue(), 'LBP');
            await form.getByRole('button', { name: t('Cancel'), exact: true }).click();
          }
          await check('Money / ' + tab);
        }
        await go('Tasks');
        await check('Tasks');
        await page.getByRole('button', { name: t('Add task'), exact: true }).click();
        await page.locator('dialog[open]').waitFor();
        await check('Task dialog', 'dialog[open]');
        await page
          .locator('dialog[open]')
          .getByRole('button', { name: t('Cancel'), exact: true })
          .click();
        for (const name of ['Reports', 'Settings', 'Users & access']) {
          await go(name);
          if (name === 'Reports') await page.locator('.reports-workspace').waitFor();
          await check(name);
          if (name === 'Settings') {
            const signupMode = page.locator('select[name="signup_mode"]');
            await signupMode.waitFor();
            assert.equal(await signupMode.inputValue(), 'approval');
            await page
              .getByText(
                rtl
                  ? 'اليوم: 0 طلب بالمجموع · 0 دردشة · 0 مسح إيصال'
                  : 'Today: 0 total · 0 chat · 0 scans',
                { exact: true }
              )
              .waitFor();
            const form = page.locator('.currency-home');
            const select = form.getByRole('combobox', { name: 'Home currency' });
            const save = form.getByRole('button', { name: 'Save home currency' });
            const [row, field, button] = await Promise.all([
              form.boundingBox(),
              select.boundingBox(),
              save.boundingBox(),
            ]);
            assert.ok(row && field && button);
            assert.ok(
              field.x + field.width <= button.x ||
                button.x + button.width <= field.x ||
                field.y + field.height <= button.y
            );
            assert.ok(
              [field, button].every(
                (box) =>
                  box.x >= row.x &&
                  box.x + box.width <= row.x + row.width &&
                  box.y + box.height <= row.y + row.height
              )
            );
            if (width === 360) {
              const next = (await select.inputValue()) === 'USD' ? 'LBP' : 'USD';
              await select.selectOption(next);
              await save.click();
              await page.getByText('Home currency updated', { exact: true }).waitFor();
              assert.equal(await page.locator('.settings-currency-code').textContent(), next);
            }
          }
        }
        await page.locator('.companion-launcher').click();
        await page.locator('.companion-chat-panel').waitFor();
        await check('Companion', '.companion-chat-panel');
        if (look) {
          const header = page.locator('.companion-header-avatar');
          assert.ok((await header.boundingBox()).width >= 40);
          assert.ok(
            await header
              .locator('.companion-portrait')
              .evaluate(
                (element, path) => getComputedStyle(element).backgroundImage.includes(path),
                `/characters/${look}-wave.webp`
              )
          );
          if (width > 600)
            await page.locator('.companion-header-title .companion-header-tagline').waitFor();
        }
        await openCompanionMore(page);
        await page.locator('.companion-bottom-tools button').nth(2).click();
        await check('Companion quick add', '.companion-chat-panel');
        await page.locator('#companion-question').click();
        assert.equal(
          await page
            .locator('#companion-question')
            .evaluate((input) => input === document.activeElement),
          true
        );
        if (width <= 700) {
          await page.evaluate(() => {
            Object.defineProperty(window.visualViewport, 'height', {
              configurable: true,
              value: 320,
            });
            window.visualViewport.dispatchEvent(new Event('resize'));
          });
          await page.locator('.companion-keyboard-open').waitFor();
          const composer = await page.locator('.companion-composer').boundingBox();
          if (!composer || composer.y + composer.height > 321)
            issues.push({
              width,
              height,
              rtl,
              colorScheme,
              name: 'Keyboard covers the composer',
              composer,
            });
          await page.evaluate(() => {
            delete window.visualViewport.height;
            window.visualViewport.dispatchEvent(new Event('resize'));
          });
        }
        await page.locator('.companion-panel-header button').last().click();
        if (width <= 700) {
          await page.locator('.sidebar-toggle').click();
          await check('Navigation drawer', '.sidebar');
          await page.locator('.companion-launcher').click();
          await page.locator('.companion-chat-panel').waitFor();
          await check('Companion from navigation', '.companion-chat-panel');
        }
        await page.waitForFunction(
          () => navigator.serviceWorker.controller && localStorage.getItem('yawmeh:offline-account')
        );
        if (engine === 'webkit') await page.goto(url + '/offline.html');
        await context.setOffline(true);
        if (engine !== 'webkit') await page.reload();
        await page.getByRole('heading', { name: t('Offline capture'), exact: true }).waitFor();
        await check('Offline Capture');
        assert.deepEqual(brandingErrors, []);
        await context.close();
        console.log(engine, width + '×' + height, rtl ? 'RTL' : 'LTR', colorScheme);
      }
  console.log(JSON.stringify(issues, null, 2));
  assert.deepEqual(issues, []);
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
