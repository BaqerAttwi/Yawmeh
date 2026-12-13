import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile, stat } from 'node:fs/promises';
import { chromium, webkit } from 'playwright';
import { createApp } from '../server/src/app.js';
import { hashPassword, tokenHash } from '../server/src/modules/auth/passwords.js';
import { addDays } from '../shared/planner.js';
import { today } from '../shared/local-date.js';
import { workspaceText } from '../client/src/lib/workspace-text.js';
import { memoryDatabase } from './helpers/memory-db.js';

const password = 'Smoke test only!';
const account = {
  id: 1,
  name: 'Sample account',
  email: 'smoke@example.test',
  active: true,
  email_verified: true,
  role: 'user',
  permissions: ['money', 'tasks'],
  current_rate: null,
  password_hash: await hashPassword(password),
};
const current = today(process.env.TIMEZONE || 'Asia/Beirut');
const records = {
  tasks: [
    {
      id: 1,
      user_id: 1,
      title: 'Overdue smoke task',
      due: addDays(current, -1),
      completed: false,
      recurrence: 'none',
    },
    {
      id: 2,
      user_id: 1,
      title: 'Weekly smoke task',
      due: current,
      reminder: current,
      scheduled_time: '08:30:00',
      completed: false,
      recurrence: 'weekly',
    },
  ],
  subtasks: [{ id: 1, user_id: 1, task_id: 2, title: 'Check the weekly list', completed: false }],
  entries: [
    {
      id: 1,
      user_id: 1,
      type: 'income',
      title: 'Sample salary',
      amount: 1200,
      saved: 200,
      date: current,
      currency: 'USD',
    },
    {
      id: 2,
      user_id: 1,
      type: 'expense',
      title: 'Sample groceries',
      amount: 20,
      date: current,
      currency: 'USD',
      category: 'Groceries',
    },
    {
      id: 3,
      user_id: 1,
      type: 'expense',
      title: 'Sample ride',
      amount: 90000,
      date: current,
      currency: 'LBP',
      exchange_rate: 89500,
      category: 'Transport',
    },
  ],
  budgets: [
    {
      id: 1,
      user_id: 1,
      title: 'Sample budget',
      amount: 300,
      start: current.slice(0, 7) + '-01',
      end: addDays(current, 7),
    },
  ],
  goals: [{ id: 1, user_id: 1, title: 'Sample goal', target_amount: 500, monthly_amount: 50 }],
};
const sessions = new Set();
const authStore = {
  findByEmail: async (email) => (email === account.email ? account : null),
  createSession: async (hash) => {
    sessions.add(hash);
    return true;
  },
  session: async (hash) => (sessions.has(hash) ? account : null),
  listSessions: async () => [],
  launchSettings: async () => ({ signup_mode: 'open' }),
  launchAIStatus: async () => ({ total: 0, chat: 0, receipt: 0 }),
  list: async () => [account],
  usage: async () => ({ counts: {}, activity: [], generated_at: '2026-12-13T12:00:00Z' }),
  signupOverview: async () => ({
    signupMode: 'open',
    today: 0,
    week: 0,
    blockedToday: {},
    suspicious: [],
  }),
};
process.env.COOKIE_SECURE = 'false';
const createSmokeServer = () =>
  createApp({
    db: memoryDatabase(records, [account]),
    authStore,
    alerts: {
      async alertOwner(event) {
        return { status: event.kind === 'test' ? 'sent' : 'disabled' };
      },
      async problems() {
        return [{ kind: 'database', count: 3, last: '2026-12-13T12:00:00Z' }];
      },
    },
    recoveryOptions: null,
    signupOptions: {
      env: { TURNSTILE_SITE_KEY: 'browser-fixture', TURNSTILE_SECRET_KEY: 'browser-fixture' },
    },
    companionOptions: {
      env: { COMPANION_AI_ENABLED: 'true', GEMINI_API_KEY: 'test-only' },
      usage: {
        reserve: async () => true,
        status: async () => ({ used: 2, limit: 5, remaining: 3, resetsAt: null }),
      },
      fetchAI: async (_url, options) => {
        const body = JSON.parse(options.body);
        const { language, facts } = JSON.parse(body.contents[0].parts[0].text);
        const ar = language === 'ar';
        const fact =
          facts.find(({ text }) => text === 'Spending recorded in this period') || facts.at(-1);
        const detail =
          body.generationConfig.responseJsonSchema.properties.insights.items.properties.whatToDo;
        const output = {
          headline: ar ? 'المصاريف هي اللي لفتت النظر' : 'Spending stood out',
          story: (ar ? 'المجموع كان ' : 'The recorded total was ') + '{' + fact.id + '}.',
          move: ar
            ? 'راجع مشتريات الجمعة وبعدين قارن المجموع.'
            : 'Review Friday’s purchases and compare the total.',
          mood: 'watch',
          insights: [
            {
              title: ar ? 'راجع السجلّات' : 'Check the records',
              text: '{' + fact.id + '}',
              factIds: [fact.id],
              ...(detail && {
                whatToDo: ar ? 'راجع آخر عملية.' : 'Check the last entry.',
                check: ar ? 'قارن المجموع.' : 'Compare the total.',
              }),
            },
          ],
        };
        return Response.json({
          candidates: [
            { finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(output) }] } },
          ],
        });
      },
    },
  }).listen(0, '127.0.0.1');
let browser, server;

try {
  const engine = process.env.LAYOUT_BROWSER;
  browser =
    engine === 'webkit'
      ? await webkit.launch()
      : await chromium.launch(engine ? { channel: engine } : {});
  const widths = process.env.SMOKE_WIDTHS?.split(',').map(Number) || [360, 390, 768, 1280];
  for (const width of widths) {
    for (const language of ['en', 'ar']) {
      for (const colorScheme of ['light', 'dark']) {
        // Each profile gets fresh in-memory limits while exercising the real middleware.
        sessions.clear();
        server = createSmokeServer();
        await once(server, 'listening');
        const url = 'http://127.0.0.1:' + server.address().port;
        process.env.APP_ORIGIN = url;
        const t = workspaceText(language);
        const context = await browser.newContext({
          viewport: { width, height: 844 },
          colorScheme,
          reducedMotion: 'reduce',
          serviceWorkers: 'block',
        });
        await context.addInitScript((locale) => {
          localStorage.setItem('yawmeh:workspace-language:live:1', locale);
          localStorage.setItem('daywell-companion:live:1:help-seen', 'yes');
          localStorage.setItem('daywell-companion:live:1:language', locale);
        }, language);
        const page = await context.newPage();
        page.setDefaultTimeout(8000);
        const errors = [];
        const scripts = new Set();
        page.on('request', (request) => {
          const path = new URL(request.url()).pathname;
          if (path.startsWith('/assets/') && path.endsWith('.js')) scripts.add(path);
        });
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('console', (message) => {
          if (message.type() === 'error') errors.push(message.text());
        });

        async function ready(selector) {
          await page.locator(selector).first().waitFor();
          assert.equal(await page.locator('.ui-error-card').count(), 0);
          assert.equal(await page.getByText(/^Something went wrong\. Reload the page/).count(), 0);
          assert.deepEqual(errors, []);
        }
        async function navigate(name) {
          if (width < 700 && ['overview', 'money', 'tasks'].includes(name)) {
            await page.locator(`[data-phone-page="${name}"]`).click();
            return;
          }
          if (width < 700) await page.locator('.phone-navigation .sidebar-toggle').click();
          await page.locator(`.sidebar [data-tour="nav-${name}"]`).click();
        }
        function selectTab(label) {
          return page
            .locator('.workspace-tabs')
            .getByRole('button', { name: t(label), exact: true })
            .click();
        }

        async function explainReport() {
          await page
            .getByRole('button', {
              name: language === 'ar' ? 'اشرح بالذكاء الاصطناعي' : 'Explain with AI',
              exact: true,
            })
            .click();
          const card = page.locator('.ai-report-card');
          await ready('.ai-report-card');
          return card;
        }

        try {
          await page.goto(url + '/sign-in?lang=' + language);
          if ([360, 1280].includes(width)) {
            let challengeLoads = 0;
            await context.route(
              'https://challenges.cloudflare.com/turnstile/v0/api.js?*',
              (route) => {
                challengeLoads++;
                return route.fulfill({
                  contentType: 'application/javascript',
                  body: "window.turnstile={render:(selector,options)=>{document.querySelector(selector).textContent='Verified fixture';options.callback('browser-token')}};window.renderCheck();",
                });
              }
            );
            assert.equal(await page.locator('.auth-human-check').count(), 0);
            await page.locator('#auth-signup-tab').click();
            const signup = page.locator('.signup-panel');
            await signup.locator('input[name=email]').waitFor();
            const widget = signup.frameLocator('.auth-human-check');
            await widget.getByText('Verified fixture').waitFor();
            assert.equal(await widget.locator('html').getAttribute('lang'), language);
            assert.equal(challengeLoads, 1);
            assert.equal(await signup.locator('input[name=website]').isVisible(), false);
            assert.equal(
              await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
              true
            );
            await page.locator('#auth-signin-tab').click();
            await page.locator('.auth-human-check').waitFor({ state: 'detached' });
          }
          await page.locator('input[name=email]').fill(account.email);
          await page.locator('input[name=password]').fill(password);
          await page.locator('.auth-submit').click();
          await ready('.today-screen');
          const deferred =
            /\/(Reports|SettingsView|UserManager|CompanionChat|EntryDialogs|RechartsViews)-/;
          assert.deepEqual(
            [...scripts].filter((path) => deferred.test(path)),
            []
          );
          const todayAssets = [...scripts];
          const todayBytes = (
            await Promise.all(
              todayAssets.map((path) => stat(new URL('../dist' + path, import.meta.url)))
            )
          ).reduce((total, file) => total + file.size, 0);
          console.log(`Today first-load JS at ${width}px in ${language}: ${todayBytes} bytes`);
          await page.locator('[data-tour="today-add"]:visible').first().click();
          if (width < 700) {
            await page
              .locator('.phone-quick-action')
              .getByText(t('Expense'), { exact: true })
              .click();
          } else {
            await page
              .locator('.transaction-choices')
              .getByText(t('Expense'), { exact: true })
              .click();
          }
          await ready('dialog input[name=amount]');
          await page.locator('dialog select[name=currency]').selectOption('LBP');
          await page.locator('dialog input[name=unit_rate]').waitFor();
          await page
            .getByText(
              language === 'ar'
                ? 'حطّ سعر صرف الليرة لتقدر تحوّل هالمصروف أو تدفعه بالدولار.'
                : 'Enter the LBP exchange rate to convert this expense or pay from USD.',
              { exact: true }
            )
            .waitFor();
          await page.keyboard.press('Escape');
          await page.locator('dialog[open]').waitFor({ state: 'hidden' });
          const cookie = (await context.cookies()).find(
            (cookie) => cookie.name === 'daywell_session'
          );
          assert.ok(cookie && sessions.has(tokenHash(cookie.value)));
          assert.equal(
            await page.locator('.app-shell').getAttribute('dir'),
            language === 'ar' ? 'rtl' : 'ltr'
          );
          await page
            .locator('.today-attention')
            .getByText(records.tasks[0].title, { exact: true })
            .waitFor();
          await page.getByText(t('Suggestions and setup'), { exact: true }).click();
          await page
            .getByText(t('Review unfinished plans · {count} overdue', { count: 1 }), {
              exact: true,
            })
            .click();
          await page.getByRole('button', { name: t('Do today'), exact: true }).waitFor();
          await selectTab('Calendar');
          await ready('.calendar-card');
          await selectTab('Weekly review');
          await ready('.weekly-review');
          const weekly = await explainReport();
          await weekly
            .getByRole('heading', {
              name: language === 'ar' ? 'المصاريف هي اللي لفتت النظر' : 'Spending stood out',
            })
            .waitFor();

          await navigate('money');
          await ready('.transaction-register table');
          for (const [tab, label] of [
            ['Savings', 'Savings activity'],
            ['Goals', 'Savings goals'],
            ['Items', 'Your everyday essentials'],
            ['Budgets', 'Spending limits'],
            ['Subscriptions', 'Subscriptions'],
          ]) {
            await selectTab(tab);
            await page
              .getByRole('heading', { name: t(label), exact: true })
              .first()
              .waitFor();
            await ready('.money-tab-panel');
          }

          await navigate('tasks');
          const overdue = page.locator('.task-list .task-row-due.is-overdue');
          assert.equal(await overdue.count(), 1);
          assert.ok((await overdue.textContent()).startsWith(t('Overdue · {date}', { date: '' })));
          if (width < 700) {
            const rows = await page
              .locator('.task-page-stats .stat-card')
              .evaluateAll((cards) => cards.map((card) => card.getBoundingClientRect().top));
            assert.equal(rows.length, 3);
            assert.equal(new Set(rows).size, 1);
          }
          const task = page.locator('.planning-task').filter({ hasText: records.tasks[1].title });
          await task
            .getByRole('button', {
              name: t('Details for {name}', { name: records.tasks[1].title }),
            })
            .click();
          await task.getByRole('checkbox', { name: records.subtasks[0].title }).waitFor();
          assert.equal(await task.locator('.repeat-setting select').inputValue(), 'weekly');
          await ready('.task-detail-panel .planning-hint');

          await navigate('reports');
          await ready('.report-overview');
          await page.getByRole('heading', { name: t('Money at a glance') }).waitFor();
          const reportMain = page.locator('main[data-page="reports"]');
          const aiRequest = reportMain.locator('.ai-report-request');
          const overviewHeader = reportMain.locator('.report-overview-header');
          assert.equal(
            await aiRequest.evaluate((el) => getComputedStyle(el).paddingInlineStart),
            await overviewHeader.evaluate((el) => getComputedStyle(el).paddingInlineStart)
          );
          const moneyStatement = reportMain.locator('.money-statement');
          if (width < 600) {
            await moneyStatement.locator('.statement-list').first().waitFor();
            assert.equal(await moneyStatement.locator('table').count(), 0);
            assert.equal(await moneyStatement.locator('.statement-totals-grid > div').count(), 5);
            assert.equal(
              await moneyStatement
                .locator('.statement-totals-grid')
                .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length),
              2
            );
            const salary = moneyStatement
              .locator('.statement-list li')
              .filter({ hasText: 'Sample salary' })
              .first();
            assert.equal(await salary.locator('strong').textContent(), 'Sample salary');
            assert.equal(
              await salary
                .locator('.statement-list-meta')
                .evaluate((el) => getComputedStyle(el).fontSize),
              '13px'
            );
            assert.equal(await salary.locator('bdi.statement-number').getAttribute('dir'), 'ltr');
            const order = await salary
              .locator('.statement-list-line')
              .evaluate((el) =>
                [...el.children].map((child) => child.getBoundingClientRect().left)
              );
            assert.equal(order[0] < order[1], language === 'en');
            assert.ok(
              await reportMain.locator('.report-companion-slot .companion-launcher').isVisible()
            );
            const reportLauncher = reportMain.locator('.report-companion-slot .companion-launcher');
            await reportLauncher.click();
            await ready('.companion-chat-panel');
            await page.keyboard.press('Escape');
            await page.locator('.companion-chat-panel').waitFor({ state: 'hidden' });
            assert.equal(
              await reportMain
                .locator('.workspace-tab-bar')
                .evaluate((el) => getComputedStyle(el).position),
              'static'
            );
            await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
            const clear = await reportMain.evaluate((el) => {
              const nav = document.querySelector('.phone-navigation');
              const fab = nav.querySelector('.phone-add');
              return (
                parseFloat(getComputedStyle(el).paddingBlockEnd) >=
                nav.getBoundingClientRect().height +
                  Math.max(0, nav.getBoundingClientRect().top - fab.getBoundingClientRect().top)
              );
            });
            assert.equal(clear, true);
            await page.evaluate(() => window.scrollTo(0, 0));
          } else {
            assert.ok((await moneyStatement.locator('.statement-table').count()) > 0);
            assert.equal(await moneyStatement.locator('.statement-list').count(), 0);
          }
          async function assertReportFits() {
            if (width >= 600) return;
            const out = await reportMain.evaluate((root) =>
              [...root.querySelectorAll('*')].flatMap((node) => {
                const bounds = node.getBoundingClientRect();
                if (!bounds.width || (bounds.right <= innerWidth && bounds.left >= 0)) return [];
                return [
                  {
                    element: node.tagName,
                    className: node.getAttribute('class'),
                    left: bounds.left,
                    right: bounds.right,
                  },
                ];
              })
            );
            assert.deepEqual(out, [], 'Reports must fit inside the phone viewport');
          }
          await assertReportFits();
          const usesLeft = language === 'ar' ? 'باقي 3 من 5 اليوم' : '3 of 5 AI uses left today';
          await reportMain.getByText(usesLeft, { exact: true }).first().waitFor();
          const reportCard = await explainReport();
          await reportCard.locator('summary').click();
          await reportCard.locator('.report-review-chart').waitFor();
          await assertReportFits();
          const vote = reportCard.getByRole('button', {
            name: language === 'ar' ? 'مفيد' : 'Useful',
            exact: true,
          });
          await vote.click();
          await reportCard.locator('button[aria-pressed="true"]').waitFor();
          assert.equal(await vote.getAttribute('aria-pressed'), 'true');
          assert.ok(records.reportFeedback.size > 0);
          const statement = page.getByRole('button', { name: t('Export statement') });
          const overviewPeriod = page.getByLabel(t('Overview period'));
          const emptyNotice = page.getByText(
            t('Nothing to export for this period. Try a wider date range.'),
            { exact: true }
          );
          const downloads = [];
          page.on('download', (download) => downloads.push(download));
          await overviewPeriod.selectOption('last-month');
          await statement.click();
          await emptyNotice.waitFor();
          assert.equal(downloads.length, 0);
          await overviewPeriod.selectOption('month');
          const filename = 'yawmeh-statement-' + current.slice(0, 7) + '-01_to_' + current + '.csv';
          const statementToast = page.locator('.toast').getByText(
            t('Statement saved · {records} · {filename}', {
              records: t('{count} records', { count: 3 }),
              filename,
            }),
            { exact: true }
          );
          const [csv] = await Promise.all([
            page.waitForEvent('download'),
            statementToast.waitFor(),
            statement.click(),
          ]);
          assert.equal(csv.suggestedFilename(), filename);
          const content = await readFile(await csv.path(), 'utf8');
          assert.equal(content.charCodeAt(0), 0xfeff);
          assert.ok(content.includes(t('Statement totals')));
          for (const entry of records.entries) assert.ok(content.includes(entry.title));
          await page.locator('.report-details summary').click();
          const detailed = page.getByLabel(t('Detailed report'));
          await detailed.selectOption('comparison');
          const note = page.locator('.report-details .report-note');
          await note.waitFor();
          assert.match(
            await note.textContent(),
            new RegExp(t('Recorded through {date}.', { date: t('today') }))
          );
          assert.doesNotMatch(await note.textContent(), /\d{4}-\d{2}-\d{2}/);
          await detailed.selectOption('transactions');
          const exportDetail = page.getByRole('button', { name: t('Export CSV') });
          await page
            .locator('.report-details')
            .getByLabel(t('Period'), { exact: true })
            .selectOption('last-month');
          await exportDetail.click();
          await emptyNotice.waitFor();
          assert.equal(downloads.length, 1);
          await page
            .locator('.report-details')
            .getByLabel(t('Period'), { exact: true })
            .selectOption('month');
          const detailDownload = page.waitForEvent('download');
          await exportDetail.click();
          const detailContent = await readFile(await (await detailDownload).path(), 'utf8');
          assert.equal(detailContent.charCodeAt(0), 0xfeff);
          assert.equal(detailContent.split('\r\n').length, records.entries.length + 1);
          await page.evaluate(() => {
            Object.defineProperties(navigator, {
              standalone: { configurable: true, value: true },
              canShare: { configurable: true, value: ({ files }) => files.length === 1 },
              share: {
                configurable: true,
                value: async ({ files }) => {
                  document.body.dataset.sharedCsv = files[0].name;
                },
              },
            });
          });
          await statement.click();
          await page.locator('body[data-shared-csv]').waitFor();
          assert.equal(
            await page.locator('body').getAttribute('data-shared-csv'),
            csv.suggestedFilename()
          );
          assert.equal(downloads.length, 2);
          await selectTab('Tasks');
          await page.getByRole('heading', { name: t('Tasks at a glance') }).waitFor();
          await ready('.report-overview');
          const taskChart = page.locator('.report-overview .finance-comparison');
          const countTicks = taskChart.locator(
            '.recharts-xAxis-tick-labels .recharts-cartesian-axis-tick-value'
          );
          await countTicks.first().waitFor();
          assert.ok((await countTicks.allTextContents()).every((tick) => /^\d+$/.test(tick)));
          assert.ok(
            (await taskChart.locator('.recharts-yAxis-tick-labels').textContent()).includes(
              t('Open and on schedule')
            )
          );
          await selectTab('History');
          await ready('.history-controls');

          await navigate('settings');
          await ready('[data-tour="profile-settings"]');
          const ratePrompt = page.getByText(
            t('Set today’s rate so lira expenses can be converted'),
            { exact: true }
          );
          await ratePrompt.waitFor();
          assert.equal(
            await ratePrompt.locator('..').locator('input[name=rate]').isVisible(),
            true
          );
          await context.route('https://baqerattwi.github.io/Portfolio/', (route) =>
            route.fulfill({ body: 'Portfolio' })
          );
          await page.route('**/api/contact/mine', (route) =>
            route.fulfill({ json: { messages: [] } })
          );
          await navigate('help');
          await ready('.help-guides');
          const search = page.locator('.help-search input');
          await search.focus();
          assert.deepEqual(
            await search.evaluate((input) => {
              const field = getComputedStyle(input);
              const wrapper = input.parentElement;
              return [
                wrapper.offsetHeight >= 44,
                wrapper.offsetHeight - input.offsetHeight <= 2,
                getComputedStyle(wrapper).outlineWidth,
                field.outlineStyle,
                field.boxShadow,
                field.borderTopWidth,
                field.backgroundColor,
              ];
            }),
            [true, true, '2px', 'none', 'none', '0px', 'rgba(0, 0, 0, 0)']
          );
          const accountGuide = page.getByRole('button', {
            name: language === 'ar' ? /اعمل حساب وسجّل دخول/ : /Sign up, sign in and recover/,
          });
          await accountGuide.waitFor();
          assert.equal(
            await accountGuide.evaluate((guide) => getComputedStyle(guide).textAlign),
            width < 600 ? 'start' : 'center'
          );
          const popup = page.waitForEvent('popup');
          await page
            .getByRole('link', {
              name: language === 'ar' ? 'شوف أعمالي' : 'See my portfolio',
            })
            .click();
          const portfolio = await popup;
          await portfolio.waitForURL('https://baqerattwi.github.io/Portfolio/');
          assert.equal(await portfolio.evaluate(() => window.opener), null);
          await portfolio.close();
          await navigate('settings');
          await ready('[data-tour="profile-settings"]');
          await page.locator('.companion-launcher').click();
          await ready('.companion-chat-panel');
          await page.locator('.companion-composer').getByText(usesLeft, { exact: true }).waitFor();
          assert.equal(
            await page.locator('.companion-guide-actions button.secondary:visible').count(),
            2
          );
          const input = page.locator('#companion-question');
          await input.fill(
            language === 'ar' ? 'دفعت اليوم 12 دولار عالغدا' : 'I spent 12 dollars on lunch'
          );
          await input.press('Enter');
          await ready('.companion-draft');
          await input.fill(language === 'ar' ? 'تقرير الأسبوع' : 'Weekly report');
          await input.press('Enter');
          await ready('.companion-chat-panel .ai-report-card');
          await page
            .locator('.companion-chat-panel')
            .getByRole('button', {
              name: language === 'ar' ? 'إغلاق المحادثة' : 'Close companion chat',
              exact: true,
            })
            .click();
          await navigate('tasks');
          const removal = records.tasks[1];
          await task
            .getByRole('button', { name: t('Details for {name}', { name: removal.title }) })
            .click();
          const remove = task.getByRole('button', { name: t('Delete task'), exact: true });
          const tasksBefore = structuredClone(records.tasks);
          const subtasksBefore = structuredClone(records.subtasks);
          try {
            for (const confirm of [false, true]) {
              const opened = page.waitForEvent('dialog');
              const clicked = remove.click();
              const dialog = await opened;
              const message = dialog.message();
              if (confirm) await dialog.accept();
              else await dialog.dismiss();
              await clicked;
              assert.equal(
                message,
                t('Delete “{name}”? This can’t be undone.', { name: removal.title })
              );
              if (!confirm) assert.equal(await task.isVisible(), true);
            }
            await task.waitFor({ state: 'hidden' });
            assert.equal(
              records.subtasks.some((row) => row.task_id === removal.id),
              false
            );
          } finally {
            records.tasks = tasksBefore;
            records.subtasks = subtasksBefore;
          }
          await page.route('**/api/companion/ai', (route) =>
            route.fulfill({ json: { available: true, usage: { used: 5, limit: 5, remaining: 0 } } })
          );
          await navigate('overview');
          await selectTab('Today');
          await page.locator('[data-tour="today-add"]:visible').first().click();
          await page.getByRole('button', { name: t('Scan receipt'), exact: true }).click();
          const manual = page.getByRole('button', {
            name: language === 'ar' ? 'سجّله بإيدك' : 'Add it by hand',
          });
          await manual.waitFor();
          assert.equal(
            await page
              .getByRole('button', {
                name: language === 'ar' ? 'اختار صورة' : 'Choose photo',
                exact: true,
              })
              .isDisabled(),
            true
          );
          await manual.click();
          await ready('dialog input[name=amount]');
          if (width === 1280 && language === 'en' && colorScheme === 'light') {
            account.role = 'admin';
            try {
              await page.route('**/api/admin/contact-messages/count', (route) =>
                route.fulfill({ json: { count: 0 } })
              );
              await page.route('**/api/system/status', (route) =>
                route.fulfill({
                  json: {
                    database: { ready: true, missing: [] },
                    email: { configured: true },
                    timezone: 'Asia/Beirut',
                  },
                })
              );
              await page.goto(url + '/?lang=en#view=users');
              await ready('#owner-problems-title');
              await page.getByText('Database connection', { exact: true }).waitFor();
              await navigate('settings');
              await page.getByRole('button', { name: 'Send test alert' }).click();
              await page.getByText('Sent.', { exact: true }).waitFor();
              assert.deepEqual(errors, []);
            } finally {
              account.role = 'user';
            }
          }
          console.log(`Workspace smoke passed at ${width}px in ${language} (${colorScheme})`);
        } catch (error) {
          throw new Error(
            `Workspace smoke failed at ${width}px in ${language}. Browser errors: ${JSON.stringify(errors)}`,
            { cause: error }
          );
        } finally {
          await context.close();
          server.closeAllConnections();
          server.close();
          server = null;
        }
      }
    }
  }
} finally {
  await browser?.close();
  server?.closeAllConnections();
  server?.close();
}
