// Run after npm run build with Playwright and Chrome available. The encoder consumes
import { openCompanionMore } from './helpers/companion-tools.mjs';
// these timelines via python tests/render-current-guides.py /path/to/ffmpeg.
// The isolated server uses synthetic records and receipt recognition.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createApp } from '../server/src/app.js';
import { demoData } from '../client/src/features/demo/data.js';
import { workspaceText } from '../client/src/lib/workspace-text.js';
import { memoryDatabase } from './helpers/memory-db.js';

const module = process.env.PLAYWRIGHT_MODULE || 'playwright';
const { chromium } = await import(isAbsolute(module) ? pathToFileURL(module).href : module);
const browser = await chromium.launch({ channel: 'chrome' });
const dir = 'test-results/current-guides';
await mkdir(dir, { recursive: true });

async function record(id, language) {
  const ar = language === 'ar',
    t = workspaceText(language),
    say = (en, arabic) => (ar ? arabic : en);
  const user = {
    id: 1,
    name: say('Sample workspace', 'مساحة تجريبية'),
    email: 'demo@example.test',
    role: 'user',
    active: true,
    permissions: ['money', 'tasks', 'assistant'],
  };
  const records = Object.fromEntries(
    Object.entries(demoData())
      .filter(([, value]) => Array.isArray(value))
      .map(([key, rows]) => [
        key,
        rows.map((row) => ({
          ...row,
          user_id: 1,
          title: ar
            ? row.title
              ? say(row.title, key === 'tasks' ? 'مهمة تجريبية' : 'سجل تجريبي')
              : row.title
            : row.title,
        })),
      ])
  );
  const server = createApp({
    db: memoryDatabase(records, [user]),
    authStore: { session: async () => user, listSessions: async () => [] },
    recoveryOptions: null,
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}`;
  const output = `${dir}/${id}.${language}`;
  const context = await browser.newContext({
    viewport: { width: 390, height: 820 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    locale: ar ? 'ar-LB' : 'en-US',
    recordVideo: { dir, size: { width: 390, height: 820 } },
  });
  await context.route('https://**/*', (route) => route.abort());
  await context.route('**/api/companion/ai', (route) =>
    route.fulfill({ json: { available: true } })
  );
  const merchant = say('Corner Market', 'متجر الحي');
  const milk = say('Milk', 'حليب');
  await context.route('**/api/companion/receipt', (route) =>
    route.fulfill({
      json: {
        merchant,
        amount: 11,
        currency: 'USD',
        tax: 1.5,
        service: 0.25,
        discount: 0.75,
        taxIncluded: false,
        items: [
          { title: milk, amount: 6, category: 'Groceries' },
          { title: say('Soap', 'صابون'), amount: 4, category: 'Health' },
        ],
      },
    })
  );
  await context.addCookies([{ name: 'daywell_session', value: 'a'.repeat(64), url }]);
  await context.addInitScript((language) => {
    localStorage.setItem('yawmeh:workspace-language:live:1', language);
    localStorage.setItem('yawmeh:workspace-language', language);
    localStorage.setItem('daywell-companion:live:1:language', language);
    localStorage.setItem('daywell-companion:live:1:help-seen', 'yes');
    localStorage.setItem('daywell-companion:live:1:ai', 'off');
  }, language);
  const recordingStart = Date.now();
  const page = await context.newPage();
  page.setDefaultTimeout(9000);
  const video = page.video(),
    cues = [];
  let trimStart = 0,
    poster = false;
  const form = page.locator('dialog[open]');
  const nav = (key) =>
    page
      .locator('.phone-navigation')
      .getByRole('button', { name: t(key), exact: true })
      .click();
  const tab = (key) =>
    page
      .locator('.workspace-tabs')
      .getByRole('button', { name: t(key), exact: true })
      .click();
  async function beat(en, arabic, highlight, hold = 3100) {
    if (highlight) {
      await highlight.scrollIntoViewIfNeeded();
      await highlight.evaluate((element) => {
        document.querySelector('.record-focus')?.classList.remove('record-focus');
        element.classList.add('record-focus');
      });
    }
    const start = Date.now() - recordingStart;
    if (!cues.length) trimStart = start;
    if (cues.length) cues.at(-1).end = start;
    cues.push({ start, text: say(en, arabic) });
    if (!poster) {
      await page.screenshot({ path: output + '.png' });
      poster = true;
    }
    await page.waitForTimeout(hold);
  }
  async function openReceipt() {
    await page.locator('.companion-launcher').click();
    await openCompanionMore(page);
    await page.locator('.companion-bottom-tools button').nth(2).click();
  }
  try {
    await page.goto(url);
    await page.locator('.workspace-tab-bar').waitFor();
    await page.addStyleTag({
      content:
        '.record-focus{outline:3px solid var(--focus)!important;outline-offset:-3px!important}',
    });
    if (id === 'getting-started') {
      await beat(
        'Today shows your spending room and next task.',
        'من «اليوم» بتشوف قديش فيك تصرف وشو مهمّتك الجايي.',
        page.locator('.today-lead'),
        3600
      );
      await page.evaluate(() => window.scrollTo(0, 250));
      await beat(
        'The page tabs stay visible as you scroll.',
        'التبويبات بتضلّ مبَيّنة فوق وإنت عم تنزّل بالصفحة.',
        page.locator('.workspace-tab-bar')
      );
      await nav('Money');
      await beat(
        'Use the bottom bar to switch between Money, Tasks, and Reports.',
        'من الشريط تحت، فيك تتنقّل بين «المال» و«المهام» و«التقارير».',
        page.locator('.phone-navigation'),
        3900
      );
      await page.locator('.companion-launcher').click();
      await beat(
        'Open the Companion to ask a question or choose Help me learn.',
        'افتح المساعد واسأله سؤال، أو اختار «ساعدني على التعلّم».',
        page.locator('.companion-guide-chip'),
        3800
      );
      await page.goto(url + '/offline.html', { waitUntil: 'domcontentloaded' });
      await page.locator('#entry input[name=title]').fill(say('Bus fare', 'أجرة الحافلة'));
      await page.locator('#entry input[name=amount]').fill('3');
      await context.setOffline(true);
      await beat(
        'Offline Capture saves entries on this device for later sync.',
        'فيك تسجّل بلا إنترنت، والسجل بينحفظ عَ جهازك للمزامنة بعدين.',
        page.locator('#entry > button'),
        3900
      );
      await page.locator('#entry > button').click();
      await beat(
        'The status shows when the entry is waiting to sync.',
        'الحالة بتفرجيك إنّو السجل ناطر المزامنة.',
        page.locator('#entry offline-status-row'),
        3500
      );
    } else if (id === 'record-money') {
      await nav('Money');
      await beat(
        'In Money, tap Expense to record a purchase.',
        'من «المال»، كبس «مصروف» لتسجّل اللي اشتريته.',
        page.locator('[data-tour="add-expense"]')
      );
      await page.locator('[data-tour="add-expense"]').click();
      await form.locator('[name=title]').fill(say('Lunch', 'غداء'));
      await form.locator('[name=amount]').fill('15');
      await form.locator('select[name=category]').selectOption('Food & drinks');
      await beat(
        'Check the amount, currency, and category before saving.',
        'تأكّد من المبلغ والعملة والفئة قبل ما تحفظ.',
        form.locator('select[name=category]'),
        3700
      );
      await form.locator('.modal-footer .primary').click();
      await form.waitFor({ state: 'hidden' });
      await tab('Budgets');
      await beat(
        'Open Budgets to compare spending with your limits.',
        'افتح «الميزانيات» لتشوف قديش صرفت وقديش ضلّ من الحدّ.',
        page.locator('[data-tour="add-budget"]')
      );
      await page.locator('[data-tour="add-budget"]').click();
      await beat(
        'Choose a date range and a limit for the budget.',
        'اختار فترة للميزانية وحدّد قديش بدّك تصرف.',
        form.locator('[name=amount]')
      );
    } else if (id === 'create-task') {
      await nav('Tasks');
      await beat(
        'Open Tasks, then choose Add task.',
        'افتح «المهام» وكبس «أضف مهمة».',
        page.locator('[data-tour="add-task"]')
      );
      await page.locator('[data-tour="add-task"]').click();
      const title = say('Call the library', 'اتصل بالمكتبة');
      await form.locator('[name=title]').fill(title);
      await beat(
        'Give the task a name and check the due date.',
        'سمّي المهمّة وتأكّد من موعدها.',
        form.locator('[name=due]')
      );
      await form.locator('.modal-footer .primary').click();
      await form.waitFor({ state: 'hidden' });
      await beat(
        'The new task is ready in your list.',
        'هلّق بتلاقي المهمّة الجديدة بقائمتك.',
        page.getByText(title, { exact: true }).first()
      );
    } else if (id === 'receipt') {
      await openReceipt();
      await beat(
        'From Companion Quick Add, choose a receipt photo.',
        'من «إضافة» بالمساعد، كبس «اختار صورة».',
        page
          .locator('.companion-tools input[type=file]')
          .last()
          .locator('..')
          .getByRole('button')
          .last(),
        3800
      );
      const jpeg = await page.evaluate(() => {
        const canvas = document.createElement('canvas');
        canvas.width = 640;
        canvas.height = 380;
        const c = canvas.getContext('2d');
        c.fillStyle = '#fff';
        c.fillRect(0, 0, 640, 380);
        c.fillStyle = '#202020';
        c.font = '28px sans-serif';
        [
          'CORNER MARKET',
          'Milk     6.00',
          'Soap     4.00',
          'VAT 1.50   Service 0.25',
          'Discount 0.75',
          'TOTAL 11.00',
        ].forEach((line, i) => c.fillText(line, 28, 48 + i * 50));
        return canvas.toDataURL('image/jpeg').split(',')[1];
      });
      await page
        .locator('.companion-tools input[type=file]')
        .last()
        .setInputFiles({
          name: 'sample-receipt.jpg',
          mimeType: 'image/jpeg',
          buffer: Buffer.from(jpeg, 'base64'),
        });
      const groups = form.locator('.receipt-split-group');
      await groups.first().waitFor();
      await beat(
        'Check the VAT, service charge, discount, and category subtotals.',
        'راجع الضريبة ورسوم الخدمة والحسم، وشوف مجموع كل فئة.',
        form.locator('.receipt-adjustments'),
        4200
      );
      await groups.first().locator('summary').click();
      await beat(
        'Open a group to check its items after tax was shared automatically.',
        'افتح الفئة وشوف البنود بعد ما تتوزّع الضريبة لحالها.',
        groups.first().locator('fieldset').first(),
        4200
      );
      await groups.first().locator('input[type=number]').first().fill('6.20');
      const share = form.getByRole('button', { name: t('Share the difference across items') });
      await beat(
        'Share any remaining difference proportionally across items.',
        'وزّع الفرق اللي ضلّ عالبنود بحسب سعر كل بند.',
        share,
        4000
      );
      await share.click();
      await form.locator('.modal-footer .primary').click();
      await form.waitFor({ state: 'hidden' });
      await page.locator('.phone-navigation .sidebar-toggle').click();
      await page.locator('.sidebar [data-tour="nav-reports"]').click();
      await tab('History');
      const row = page.locator('.history-record').filter({ hasText: merchant });
      await row.getByRole('button', { name: t('Edit {name}', { name: merchant }) }).click();
      await form.getByText(t('Edit receipt items'), { exact: true }).click();
      const line = form.locator('.receipt-edit-items fieldset').first();
      await line.locator('select').selectOption('Food & drinks');
      await beat(
        'In History, rename an item or change its category. Its amount stays locked.',
        'من «السجل»، عدّل اسم البند أو فئته. المبلغ بيضلّ متل ما هو.',
        line,
        4700
      );
      await form.locator('.modal-footer .primary').click();
      await form.waitFor({ state: 'hidden' });
    } else {
      await nav('Reports');
      await page.locator('.report-overview').waitFor();
      await beat(
        'In Reports, choose Money or Tasks.',
        'من «التقارير»، اختار «المال» أو «المهام».',
        page.locator('.workspace-tab-bar')
      );
      await beat(
        'Choose a period for the overview.',
        'اختار الفترة اللي بدّك تشوف ملخّصها.',
        page.getByLabel(t('Overview period'))
      );
      await page.locator('[data-tour="report-details"]').click();
      await beat(
        'Open detailed reports to choose a report and export it.',
        'افتح «التقارير التفصيلية»، اختار التقرير وصدّره.',
        page.locator('.report-details select').first(),
        3800
      );
    }
    const end = Date.now() - recordingStart;
    assert.ok(end - trimStart < 59000, `${id} exceeds the runtime limit`);
    cues.at(-1).end = end;
    await context.close();
    await writeFile(
      output + '.json',
      JSON.stringify(
        { raw: await video.path(), start: trimStart, end, cues, output: `${id}.${language}` },
        null,
        2
      )
    );
    console.log(`Recorded ${id} ${language} (${((end - trimStart) / 1000).toFixed(1)}s)`);
  } catch (error) {
    await page.screenshot({ path: output + '-error.png' }).catch(() => {});
    throw error;
  } finally {
    await context.close();
    server.closeAllConnections();
    server.close();
  }
}

try {
  const topics = ['getting-started', 'record-money', 'create-task', 'receipt', 'reports'];
  const selection = process.env.GUIDE_TOPICS?.split(',') || topics;
  await Promise.all(
    (process.env.GUIDE_LANGUAGES?.split(',') || ['en', 'ar']).map(async (language) => {
      for (const id of selection) await record(id, language);
    })
  );
} finally {
  await browser.close();
}
