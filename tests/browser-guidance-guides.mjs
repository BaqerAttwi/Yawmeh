import assert from 'node:assert/strict';
import { once } from 'node:events';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createApp } from '../server/src/app.js';
const module = process.env.PLAYWRIGHT_MODULE || 'playwright';
const { chromium } = await import(isAbsolute(module) ? pathToFileURL(module).href : module);
const server = createApp({ db: {}, authStore: {}, recoveryOptions: null }).listen(0, '127.0.0.1');
await once(server, 'listening');
const browser = await chromium.launch({ headless: true, channel: 'msedge' }),
  errors = [];
try {
  for (const width of [375, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: width === 375 ? 740 : 900 } }),
      media = [];
    const navigate = async (name) => {
      await page.locator('.main-shell').waitFor();
      const button = page.locator('.sidebar').getByRole('button', { name, exact: true });
      if (!(await button.isVisible())) await page.locator('.sidebar-toggle').click();
      await button.click();
    };
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (request) => {
      if (request.url().includes('/guides/')) media.push(request.url());
    });
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page.getByRole('button', { name: 'Try admin demo' }).click();
    await navigate('Guide');
    const guide = page.getByRole('dialog', { name: 'Start here', exact: true });
    await guide.getByRole('button', { name: 'Video tutorials', exact: true }).click();
    const tutorials = page.getByRole('dialog', { name: 'Video tutorials', exact: true });
    await tutorials.waitFor();
    assert.equal(await tutorials.locator('.demo-guides summary').count(), 5);
    await tutorials.locator('summary').filter({ hasText: 'Create a task' }).click();
    const video = tutorials.locator('video');
    assert.equal(await video.getAttribute('preload'), 'none');
    assert.equal(await video.locator('track').getAttribute('srclang'), 'en');
    await tutorials.getByRole('button', { name: 'Close video tutorials', exact: true }).click();
    await page.locator('.companion-launcher').click();
    await page.getByRole('button', { name: 'Just ask me', exact: true }).click();
    await page.locator('#companion-question').fill('I need help');
    await page.getByRole('button', { name: 'Send message', exact: true }).click();
    let choices = page.locator('.companion-guidance-choices');
    await choices.getByRole('button', { name: 'Tasks', exact: true }).click();
    await choices.getByRole('button', { name: 'Add a task', exact: true }).click();
    await page.getByText(/What should I call this task/).waitFor();
    await page
      .locator('.companion-panel-header')
      .getByRole('button', { name: 'Close companion chat', exact: true })
      .click();
    await navigate('Tasks');
    await page.getByRole('button', { name: 'Add task', exact: true }).click();
    const dialog = page.locator('dialog[open]');
    await dialog.locator('input[name=title]').fill('Keep my draft');
    assert.ok(
      media.every((url) => !url.endsWith('.mp4')),
      'No video file fetch before playback'
    );
    await dialog.getByRole('button', { name: 'Step-by-step guide', exact: true }).click();
    await dialog.getByText('Give the task a name and choose its due date.').waitFor();
    await dialog
      .locator('.guide-avatar img.assistant-icon-face')
      .evaluate((image) => image.decode());
    assert.equal(await dialog.locator('input[name=title]').inputValue(), 'Keep my draft');
    assert.equal(await dialog.locator('video').count(), 0);
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await navigate('Money');
    await page.getByRole('button', { name: 'Income', exact: true }).click();
    const total = dialog.locator('[name=amount]'),
      savings = dialog.locator('[name=saved]');
    const spending = dialog.getByLabel('Available to spend (USD)', { exact: true });
    await total.fill('700.30');
    await savings.fill('200.10');
    assert.equal(await spending.inputValue(), '500.2');
    await spending.fill('450.15');
    assert.equal(await savings.inputValue(), '250.15');
    await total.fill('800.30');
    assert.equal(await savings.inputValue(), '350.15');
    await dialog.getByRole('button', { name: 'عربي', exact: true }).click();
    await dialog.getByRole('button', { name: 'دليل الخطوات', exact: true }).click();
    await dialog.getByText('اكتب مصدر الدخل والمبلغ الكامل والعملة وتاريخ القبض.').waitFor();
    assert.equal(await dialog.locator('video').count(), 0);
    assert.ok(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      'Guide fits the dialog'
    );
    await page.screenshot({ path: `test-results/guides/embedded-${width}.png` });
    await dialog.getByRole('button', { name: 'English', exact: true }).click();
    await dialog.getByLabel('Total income received (USD)', { exact: true }).fill('1500');
    await spending.fill('500');
    assert.equal(await savings.inputValue(), '1000');
    await dialog.locator('[name=title]').fill('Income split check');
    await dialog.getByRole('button', { name: 'Save transaction', exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
    await page.waitForFunction(() =>
      JSON.parse(localStorage.getItem('daywell-demo')).entries.some(
        (entry) =>
          entry.title === 'Income split check' && entry.amount === 1500 && entry.saved === 1000
      )
    );
    await page.getByRole('button', { name: 'Expense', exact: true }).click();
    await dialog.locator('[name=title]').fill('Coffee shortcut check');
    await dialog.locator('[name=amount]').fill('4.50');
    await dialog.getByRole('checkbox', { name: 'Save for next time' }).check();
    await dialog.getByText(/An item remembers the name/).waitFor();
    await dialog
      .locator('.guide-avatar img.assistant-icon-face')
      .last()
      .evaluate((image) => image.decode());
    await dialog.getByRole('button', { name: 'Save transaction', exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => {
      const { items, entries } = JSON.parse(localStorage.getItem('daywell-demo'));
      return (
        items.some((item) => item.title === 'Coffee shortcut check' && item.amount === 4.5) &&
        entries.some(
          (entry) =>
            entry.title === 'Coffee shortcut check' &&
            entry.type === 'expense' &&
            entry.amount === 4.5
        )
      );
    });
    await page
      .getByRole('group', { name: 'Money views' })
      .getByRole('button', { name: 'Subscriptions', exact: true })
      .click();
    await page.getByRole('button', { name: 'Subscription', exact: true }).click();
    await dialog.locator('[name=title]').fill('Example subscription');
    await dialog.getByRole('button', { name: 'Step-by-step guide', exact: true }).click();
    await dialog.getByText(/Choose weekly, monthly, or yearly/).waitFor();
    assert.equal(await dialog.locator('[name=title]').inputValue(), 'Example subscription');
    assert.equal(await dialog.locator('video').count(), 0);
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify({
      passed: true,
      widths: [375, 1440],
      writtenFormGuides: true,
      videoLibraryAvailable: true,
      noInitialMediaDownload: true,
      browserErrors: errors,
    })
  );
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
