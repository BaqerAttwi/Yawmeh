import { writeFile } from 'node:fs/promises';
import dotenv from 'dotenv';
import { fixtureReports, reportFixtureDate } from '../../tests/fixtures/report-accounts.js';
import {
  defaultReportModel,
  generateReportNarrative,
  plainReportNarrative,
} from '../src/modules/ai/report-narrative.js';

dotenv.config({ quiet: true });
const key = process.env.GEMINI_API_KEY?.trim();
const lines = [
  '# Bilingual AI report samples',
  '',
  'These reports use six synthetic accounts. Fixture date: ' + reportFixtureDate + '.',
  '',
  key
    ? 'Gemini ran on the fixture facts. Any plain fallback is labelled below.'
    : 'No Gemini API key was configured. These are the app’s plain fallback reports. Live Gemini tone is still awaiting review.',
];
let failures = 0;
for (const language of ['en', 'ar']) {
  lines.push('', language === 'en' ? '## English' : '## Lebanese Arabic');
  for (const { name, report, facts, records } of fixtureReports(language)) {
    const input = { language, avatar: 'sage' };
    let result;
    if (key) {
      try {
        result = await generateReportNarrative({
          input,
          report,
          facts,
          records,
          model: defaultReportModel,
          key,
          signal: AbortSignal.timeout(40000),
        });
      } catch {
        failures++;
        console.warn('Gemini could not complete ' + name + ' (' + language + ').');
      }
    }
    const { engine, headline, story, insights, move } =
      result || plainReportNarrative(input, report, facts, records);
    lines.push(
      '',
      '### ' + name,
      '',
      '**Source:** ' + (engine === 'gemini' ? 'Gemini' : 'Plain report') + '.',
      '',
      '**' + headline + '**',
      '',
      story
    );
    for (const item of insights) {
      lines.push('', '- **' + item.title + '** · ' + item.text);
      if (item.whatToDo) lines.push('  - ' + item.whatToDo);
      if (item.check) lines.push('  - ' + item.check);
    }
    if (move)
      lines.push(
        '',
        (language === 'ar' ? '**خطوتك هالأسبوع**' : '**Your move this week**') + ' · ' + move
      );
  }
}
const output = new URL('../../docs/report-samples.md', import.meta.url);
await writeFile(output, lines.join('\n') + '\n');
console.log('Wrote docs/report-samples.md' + (key ? '.' : ' (plain fixtures, no GEMINI_API_KEY).'));
if (failures) process.exitCode = 1;
