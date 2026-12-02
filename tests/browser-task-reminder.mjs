import assert from 'node:assert/strict';
import { once } from 'node:events';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { friendlyDate } from '../client/src/lib/friendly-date.js';
import { workspaceText } from '../client/src/lib/workspace-text.js';
import { createApp } from '../server/src/app.js';
import { addDays } from '../shared/planner.js';
import { today } from '../shared/local-date.js';
import { memoryDatabase } from './helpers/memory-db.js';

const source = process.env.PLAYWRIGHT_MODULE || 'playwright';
const { chromium, webkit } = await import(isAbsolute(source) ? pathToFileURL(source).href : source);
const engine = process.env.LAYOUT_BROWSER || 'chrome';
const user = {
  id: 1,
  name: 'Test account',
  email: 'reminders@test.local',
  active: true,
  role: 'user',
  permissions: ['tasks'],
};
const current = today(process.env.TIMEZONE || 'Asia/Beirut');
const reminder = '2025-12-02';
const tasks = [
  {
    id: 1,
    user_id: 1,
    title: 'Task with email reminder',
    due: current,
    reminder,
    recurrence: 'none',
    completed: false,
  },
  {
    id: 2,
    user_id: 1,
    title: 'Weekly task with checklist',
    due: current,
    reminder,
    recurrence: 'weekly',
    scheduled_time: '08:30:00',
    completed: true,
  },
];
const part = {
  id: 1,
  user_id: 1,
  task_id: 2,
  title: 'Pack the weekly checklist',
  completed: false,
};
const overdue = {
  id: 3,
  user_id: 1,
  title: 'Overdue task to recover',
  due: addDays(current, -1),
  recurrence: 'none',
  completed: false,
};
const cancelled = { ...overdue, id: 4, title: 'Cancelled task to restore', cancelled: true };
const server = createApp({
  db: memoryDatabase({ tasks: [...tasks, overdue, cancelled], subtasks: [part] }, [user]),
  authStore: { session: async () => user, listSessions: async () => [] },
  recoveryOptions: null,
}).listen(0, '127.0.0.1');
await once(server, 'listening');
const url = `http://127.0.0.1:${server.address().port}`;
let browser;

try {
  browser =
    engine === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: engine });
  for (const language of ['en', 'ar']) {
    const t = workspaceText(language);
    const context = await browser.newContext({
      viewport: { width: 360, height: 850 },
      serviceWorkers: 'block',
      reducedMotion: 'reduce',
    });
    await context.addCookies([{ name: 'daywell_session', value: 'a'.repeat(64), url }]);
    await context.addInitScript(
      (language) => localStorage.setItem('yawmeh:workspace-language:live:1', language),
      language
    );
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.name));
    page.on('console', (message) => {
      if (message.text().startsWith('[ui-error]')) errors.push(message.text());
    });
    await page.goto(url);
    await page.locator('.today-screen').waitFor();
    await page.locator('.today-next').getByText(overdue.title, { exact: true }).waitFor();
    const attention = page.locator('.today-attention');
    await attention.getByText(overdue.title, { exact: true }).waitFor();
    assert.equal(
      await attention
        .getByText(t('No overdue tasks, scheduled tasks, or bills due soon in your workspace.'), {
          exact: true,
        })
        .count(),
      0
    );
    await page.getByText(t('Suggestions and setup'), { exact: true }).click();
    await page
      .getByText(t('Review unfinished plans · {count} overdue', { count: 1 }), { exact: true })
      .click();
    await page
      .locator('.recovery-row')
      .filter({ hasText: overdue.title })
      .getByRole('button', { name: t('Do today'), exact: true })
      .waitFor();
    await page
      .locator('.recovery-row')
      .filter({ hasText: cancelled.title })
      .getByRole('button', { name: t('Restore task'), exact: true })
      .waitFor();
    await page.locator('[data-phone-page="tasks"]').click();
    for (const task of tasks) {
      const toggle = page.getByRole('button', {
        name: t('Details for {name}', { name: task.title }),
        exact: true,
      });
      await toggle.click();
      assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
      const row = page.locator('.planning-task').filter({ has: toggle });
      const panel = row.locator('.task-detail-panel');
      await panel
        .getByText(`${t('Reminder')} ${friendlyDate(reminder, current, language)}`, { exact: true })
        .waitFor();
      if (task.recurrence === 'weekly') {
        await panel.getByRole('checkbox', { name: part.title, exact: true }).waitFor();
        assert.equal(await panel.locator('.repeat-setting select').inputValue(), 'weekly');
        assert.match(await row.locator('.task-row-due').textContent(), /08:30/);
      }
    }
    assert.deepEqual(errors, []);
    assert.equal(await page.locator('.ui-error-card').count(), 0);
    await context.close();
  }
  console.log(
    `${engine}: Today overdue actions and expanded reminder rows passed in English and Arabic.`
  );
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
