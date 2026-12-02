import assert from 'node:assert/strict';
import { once } from 'node:events';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createApp } from '../server/src/app.js';
import { memoryDatabase } from './helpers/memory-db.js';

const source = process.env.PLAYWRIGHT_MODULE || 'playwright';
const { chromium, webkit } = await import(isAbsolute(source) ? pathToFileURL(source).href : source);
const engine = process.env.LAYOUT_BROWSER || 'chrome';
const user = {
  id: 1,
  name: 'Test account',
  email: 'transcript@test.local',
  active: true,
  role: 'user',
  permissions: ['money', 'tasks'],
  current_rate: 89500,
};
const server = createApp({
  db: memoryDatabase({}, [user]),
  authStore: { session: async () => user, listSessions: async () => [] },
  recoveryOptions: null,
  companionOptions: { env: {} },
}).listen(0, '127.0.0.1');
await once(server, 'listening');
const url = `http://127.0.0.1:${server.address().port}`;
const sizes = [
  [360, 640],
  [390, 700],
  [390, 844],
  [768, 1024],
  [1280, 800],
];
const questions = [
  'I spent 12 dollars on lunch',
  'انا صرفت اليوم 500',
  'add a task call the pharmacy tomorrow',
  'how much did I spend this week',
  'Could you help me figure out which of my plans might take longer than expected and how I could organize my afternoon if I need to leave time for errands, a call, and the rest of the work I have planned?',
];
let browser;

try {
  browser =
    engine === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: engine });
  for (const [width, height] of sizes)
    for (const language of ['en', 'ar'])
      for (const colorScheme of ['light', 'dark']) {
        const compact = width <= 600;
        const context = await browser.newContext({
          viewport: { width, height },
          colorScheme,
          reducedMotion: 'reduce',
          serviceWorkers: 'block',
        });
        await context.addCookies([{ name: 'daywell_session', value: 'a'.repeat(64), url }]);
        await context.addInitScript((language) => {
          localStorage.setItem('yawmeh:workspace-language:live:1', language);
          localStorage.setItem('daywell-companion:live:1:language', language);
          localStorage.setItem('daywell-companion:live:1:help-seen', 'yes');
        }, language);
        const page = await context.newPage();
        page.setDefaultTimeout(8000);
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.name));
        const scenario = `${engine} ${width}x${height} ${language} ${colorScheme}`;
        await page.goto(url);
        await page.locator('.companion-launcher').click();
        const panel = page.locator('.companion-chat-panel');
        const input = panel.locator('#companion-question');
        const log = panel.locator('.companion-chat-log');
        const replies = log.locator('.companion-reply');

        async function checkLayout({ keyboard = false } = {}) {
          const boxes = await panel.evaluate((element) => {
            const rect = (node) => {
              const { top, bottom, height, width } = node.getBoundingClientRect();
              return { top, bottom, height, width };
            };
            const transcript = element.querySelector('.companion-chat-log');
            const field = element.querySelector('#companion-question');
            const bounds = field.getBoundingClientRect();
            const viewport = window.visualViewport;
            const bar = document.querySelector('.phone-navigation');
            return {
              panel: rect(element),
              log: rect(transcript),
              input: rect(field),
              panelScroll: element.scrollHeight - element.clientHeight,
              ceiling: (viewport?.offsetTop || 0) + (viewport?.height || innerHeight),
              visibleInput:
                document.elementFromPoint(
                  bounds.x + bounds.width / 2,
                  bounds.y + bounds.height / 2
                ) === field,
              barHidden: !bar || getComputedStyle(bar).visibility === 'hidden',
            };
          });
          assert.ok(
            boxes.input.height > 0 && boxes.input.bottom <= boxes.ceiling + 1 && boxes.visibleInput,
            `${scenario}: input ${JSON.stringify(boxes)}`
          );
          if (compact) {
            assert.equal(boxes.barHidden, true, scenario);
            assert.ok(
              boxes.panelScroll <= 1,
              `${scenario}: panel overflow ${JSON.stringify(boxes)}`
            );
            if (!keyboard)
              assert.ok(
                boxes.log.height >= boxes.panel.height * 0.55,
                `${scenario}: transcript size ${JSON.stringify(boxes)}`
              );
          }
        }

        for (const [index, question] of questions.entries()) {
          await input.fill(question);
          await input.press('Enter');
          await replies.nth(index).waitFor();
          await page.waitForFunction(
            () =>
              document.querySelector('.companion-chat-log')?.getAttribute('aria-busy') === 'false'
          );
          await checkLayout();
          const reply = await replies.last().evaluate((element) => {
            const transcript = element.closest('.companion-chat-log').getBoundingClientRect();
            const bounds = element.getBoundingClientRect();
            return {
              top: bounds.top,
              bottom: bounds.bottom,
              logTop: transcript.top,
              logBottom: transcript.bottom,
            };
          });
          assert.ok(
            reply.top >= reply.logTop - 1 && reply.bottom <= reply.logBottom + 1,
            `${scenario}, reply ${index + 1}: ${JSON.stringify(reply)}`
          );
          if (index === 0 || index === 2) {
            const draft = replies.last().locator('.companion-draft');
            await draft.locator('.primary').waitFor();
            const dates = await draft
              .locator('dl > div')
              .filter({ hasText: language === 'ar' ? 'التاريخ' : 'Date' })
              .locator('dd')
              .textContent();
            assert.doesNotMatch(dates, /^\d{4}-\d{2}-\d{2}$/);
          }
        }

        if (compact) {
          assert.equal(
            await panel
              .locator('.companion-prompts,.companion-guide-chip,.companion-voice-bar')
              .count(),
            0
          );
          await input.focus();
          await page.evaluate((height) => {
            Object.defineProperty(visualViewport, 'height', {
              configurable: true,
              get: () => height - 280,
            });
            Object.defineProperty(visualViewport, 'offsetTop', {
              configurable: true,
              get: () => 12,
            });
            visualViewport.dispatchEvent(new Event('resize'));
          }, height);
          await panel.and(page.locator('.companion-keyboard-open')).waitFor();
          await checkLayout({ keyboard: true });
          await page.evaluate(() => {
            delete visualViewport.height;
            delete visualViewport.offsetTop;
            visualViewport.dispatchEvent(new Event('resize'));
          });
          await panel.locator('.companion-more-tools').click();
          assert.equal(await panel.locator('.companion-bottom-tools button').count(), 4);
          await panel.locator('.companion-panel-header button').first().click();
          await panel.locator('.companion-language-tabs').waitFor();
          await panel.locator('.companion-voice-bar').waitFor();
          await panel.locator('.companion-tool-back').click();
          assert.equal(await panel.locator('.companion-voice-bar').count(), 0);
          await checkLayout();
        }
        assert.deepEqual(errors, [], scenario);
        console.log(scenario, 'passed');
        await context.close();
      }
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
