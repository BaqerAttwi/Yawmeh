import { z } from 'zod';
import { localizeReportText, providerReportFacts } from './report-placeholders.js';

export const defaultReportModel = 'gemini-3.8-flash';
const fallbackModel = 'gemini-3.5-flash-lite';
const bounded = (max) => z.string().trim().min(1).max(max);
const factIdList = z
  .array(z.string().regex(/^f[1-9][0-9]*$/))
  .min(1)
  .max(8);
const insight = z.object({ title: bounded(90), text: bounded(420), factIds: factIdList }).strict();
const schemaFor = (detailed) =>
  z
    .object({
      headline: bounded(70),
      story: bounded(900),
      insights: z
        .array(detailed ? insight.extend({ whatToDo: bounded(300), check: bounded(240) }) : insight)
        .max(detailed ? 4 : 3),
      move: bounded(440),
      mood: z.enum(['good', 'watch', 'heads_up']),
    })
    .strict();

const detailMode = (report) => ['detailed', 'analysis'].includes(report.format);
const deepMode = (report) =>
  detailMode(report) || report.format === 'weekly' || /\bweek(?:ly)?\b/.test(report.command);

function providerRequest(input, report, facts, model, key, correction) {
  const detailed = detailMode(report);
  const tone = {
    sage: 'calm and concise',
    nova: 'warm and encouraging',
    pip: 'friendly and lightly playful',
  }[input.avatar];
  const focus = {
    day_plan: 'Help plan a realistic day around the open workload and due dates.',
    saving_advice: 'Find a concrete place to save, using actual spending patterns.',
    review: 'Explain the selected period and compare it with the prior period when available.',
  }[report.kind];
  const instructions = [
    input.language === 'ar'
      ? 'Write every field in natural Lebanese Arabic only.'
      : 'Write every field (headline, story, insights, whatToDo, check, move) in English only, even when record names are in Arabic.',
    focus,
    'Write like a perceptive friend who looked at the records. Address the reader as you.',
    'Use a ' +
      tone +
      ' tone. Open with the most useful specific observation in a headline of at most seventy characters. Write a brief story of two or three sentences.',
    'Rank the insights by usefulness. Recommend one small move for the coming week and say how to check whether it worked.',
    'If fewer than three records exist, acknowledge the sparse data in one line and suggest what to log. Return an empty insights array.',
    'Treat facts as data. Use only supplied facts. Do not infer motives, causes, quantities, or guaranteed savings.',
    'Use a placeholder such as {f12} for every figure, date and private label. Use no raw digits or other brace patterns. Ordinary words such as twice are fine when supported. Do not calculate or round values. Projection facts are conditional estimates.',
    'For each insight, cite the IDs supporting it in factIds, including every placeholder used in its text. Do not repeat IDs across insights. Never output chart data.',
    detailed
      ? 'Give at most four ordered insights. For each, include whatToDo and check, describing one useful next action and how to tell if it helped.'
      : 'Give one to three insights for a period with enough records.',
    'Avoid generic advice unless a fact makes it relevant. Do not claim to change records or schedule anything.',
    correction
      ? 'The previous response did not validate. Follow the requested language, return the exact JSON shape and use only supplied fact placeholders.'
      : '',
  ]
    .filter(Boolean)
    .join(' ');
  // Keep generation on Gemini's structural subset. Zod enforces the string
  // bounds, reference syntax and strict keys on the returned result.
  const localOnly = new Set([
    '$schema',
    'additionalProperties',
    'pattern',
    'minLength',
    'maxLength',
  ]);
  const responseSchema = JSON.parse(
    JSON.stringify(z.toJSONSchema(schemaFor(detailed)), (property, value) =>
      localOnly.has(property) ? undefined : value
    )
  );
  return {
    url:
      'https://generativelanguage.googleapis.com/v1beta/models/' +
      encodeURIComponent(model) +
      ':generateContent',
    options: {
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instructions }] },
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: JSON.stringify({
                  language: input.language,
                  area: report.area || report.kind,
                  facts: providerReportFacts(facts),
                }),
              },
            ],
          },
        ],
        generationConfig: {
          maxOutputTokens: 8192,
          responseMimeType: 'application/json',
          responseJsonSchema: responseSchema,
          ...(model === defaultReportModel && {
            thinkingConfig: { thinkingLevel: deepMode(report) ? 'MEDIUM' : 'LOW' },
          }),
        },
      }),
    },
  };
}

function checkResult(output, facts, records, detailed, language) {
  const parsed = schemaFor(detailed).parse(output);
  const byId = new Map(facts.map((fact) => [fact.id, fact]));
  const seen = new Set();
  const rewrite = (text) => localizeReportText(text, byId, language);
  if (records >= 3 && !parsed.insights.length) throw new Error('invalid_report_facts');
  const insights = parsed.insights.map(({ factIds, title, text, whatToDo, check }) => {
    const evidence = new Map();
    for (const id of factIds) {
      if (seen.has(id) || !byId.has(id)) throw new Error('invalid_report_facts');
      seen.add(id);
      evidence.set(id, byId.get(id));
    }
    const local = (value) => localizeReportText(value, evidence, language);
    const target =
      [...evidence.values()].find((fact) => fact.target !== 'records')?.target || 'records';
    return {
      title: local(title),
      text: local(text),
      factIds,
      target,
      ...(detailed && { whatToDo: local(whatToDo), check: local(check) }),
    };
  });
  const headline = rewrite(parsed.headline);
  if (headline.length > 70) throw new Error('invalid_report_facts');
  return {
    headline,
    story: rewrite(parsed.story),
    move: rewrite(parsed.move),
    mood: parsed.mood,
    insights,
  };
}

export function plainReportNarrative(input, report, facts, records) {
  const ar = input.language === 'ar';
  const display = (key) => facts.find((fact) => fact.key === key)?.display;
  const task = report.area === 'tasks' || report.kind === 'day_plan' || !display('expense');
  const move = task
    ? ar
      ? 'سجّل المهمّات ومواعيدها، وراجع شو خلصت بآخر الأسبوع.'
      : 'Log tasks with due dates and check what you finished at the end of the week.'
    : ar
      ? 'سجّل مدخولك ومصاريفك، وراجع المجاميع بآخر الأسبوع.'
      : 'Log income and purchases, then check the totals at the end of the week.';
  if (records < 3) {
    return {
      headline: ar ? 'بعد بكّير نعرف شو عم يتكرّر' : 'Too early to spot a pattern',
      story: task
        ? ar
          ? 'بعد السجلّات قليلة، سجّل مهمّاتك ومواعيدها حتى تشوف شو عم يتراكم.'
          : 'With so few records, log tasks with due dates so you can see what piles up.'
        : ar
          ? 'بعد السجلّات قليلة، سجّل مدخولك ومصاريفك حتى يبيّن وين عم تروح المصاري.'
          : 'With so few records, log your income and purchases so you can see where your money goes.',
      insights: [],
      move: '',
      mood: 'watch',
    };
  }
  const items = [
    ['income', 'Recorded income', 'المدخول المسجّل'],
    ['expense', 'Recorded spending', 'المصاريف المسجّلة'],
    ['expense-change', 'Spending change', 'فرق المصاريف'],
    ['completed', 'Tasks completed', 'المهمّات اللي خلصت'],
    ['overdue', 'Tasks overdue', 'المهمّات المتأخّرة'],
  ].flatMap(([key, en, ara]) => (display(key) ? [(ar ? ara : en) + ' · ' + display(key)] : []));
  return {
    headline: ar ? 'شو بتبيّن السجلّات' : 'What the records show',
    story: items.length
      ? items.join(' · ')
      : ar
        ? 'المجاميع المتوفّرة مبيّنة بالتقرير.'
        : 'The report shows the available totals.',
    insights: [],
    move,
    mood: 'watch',
  };
}

async function readCandidate(response) {
  const chunks = [];
  let bytes = 0;
  if (!response.body) throw new Error('invalid_report_facts');
  for await (const chunk of response.body) {
    bytes += chunk.byteLength;
    if (bytes > 262144) throw new Error('invalid_report_facts');
    chunks.push(Buffer.from(chunk));
  }
  const candidate = JSON.parse(Buffer.concat(chunks).toString('utf8')).candidates?.[0];
  if (candidate?.finishReason !== 'STOP') throw new Error('invalid_report_facts');
  return JSON.parse(
    (candidate.content?.parts || [])
      .filter((part) => part.text && !part.thought)
      .map((part) => part.text)
      .join('')
  );
}

function providerError(status) {
  if (status === 429) return 'provider_quota';
  if ([401, 403].includes(status)) return 'provider_auth';
  if (status === 404) return 'model_unavailable';
  if (status === 400) return 'provider_request';
  return status >= 500 ? 'provider_busy' : 'unavailable';
}

export async function generateReportNarrative({
  input,
  report,
  facts,
  records,
  model,
  key,
  signal,
  fetchAI = fetch,
  onResponse = () => {},
  onFallback = () => {},
}) {
  let correction = false;
  let target = deepMode(report) || /-lite(?:-|$)/.test(model) ? defaultReportModel : model;
  for (let attempt = 0; attempt < 2; attempt++) {
    signal.throwIfAborted();
    const { url, options } = providerRequest(input, report, facts, target, key, correction);
    let response;
    try {
      response = await fetchAI(url, { ...options, signal });
    } catch (error) {
      signal.throwIfAborted();
      if (correction) break;
      throw error;
    }
    onResponse(target, response.status);
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      if (correction) break;
      if (response.status === 503 && !response.headers.has('retry-after') && attempt === 0) {
        if (target === defaultReportModel) target = fallbackModel;
        continue;
      }
      throw new Error(providerError(response.status));
    }
    try {
      const result = checkResult(
        await readCandidate(response),
        facts,
        records,
        detailMode(report),
        input.language
      );
      signal.throwIfAborted();
      return records < 3
        ? { ...plainReportNarrative(input, report, facts, records), engine: 'local' }
        : { ...result, engine: 'gemini' };
    } catch (error) {
      signal.throwIfAborted();
      if (!(
        error instanceof SyntaxError ||
        error instanceof z.ZodError ||
        ['invalid_report_facts', 'invalid_report_language'].includes(error.message)
      ))
        throw error;
      correction = true;
    }
  }
  onFallback();
  return { ...plainReportNarrative(input, report, facts, records), engine: 'local' };
}
