import { z } from 'zod';
import { hasAccess } from './access.js';
import {
  companionDraftSchema as action,
  companionContextSchema as context,
} from './companion-ai.js';
import { canReviewChange, companionChangeSchema } from './companion-changes.js';

const message = z.object({
  id: z.number().int().nonnegative(),
  question: z.string().max(1000),
  answer: z.string().max(24000),
  language: z.enum(['en', 'ar']),
  engine: z.enum(['gemini', 'local']).optional(),
  recommendation: z.string().max(4000).optional(),
  reportId: z.uuid().optional(),
  feedbackToken: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
  headline: z.string().max(70).optional(),
  story: z.string().max(4000).optional(),
  move: z.string().max(4000).optional(),
  mood: z.enum(['good', 'watch', 'heads_up']).optional(),
  insights: z
    .array(
      z.object({
        title: z.string().max(4000),
        text: z.string().max(4000),
        factIds: z.array(z.string()).max(8),
        target: z.enum(['spending', 'categories', 'budgets', 'money', 'tasks', 'records']),
        whatToDo: z.string().max(4000).optional(),
        check: z.string().max(4000).optional(),
      })
    )
    .max(4)
    .optional(),
  action: action.optional(),
  change: companionChangeSchema.optional(),
  context: context.optional(),
  hasEnglishDetails: z.boolean().optional(),
  dismissed: z.boolean().optional(),
  saved: z.boolean().optional(),
  recordState: z.enum(['device', 'workspace']).optional(),
  recordType: action.shape.type.optional(),
});
const session = z.object({
  id: z.string().max(80),
  updated: z.number().finite(),
  messages: z.array(message).max(20),
  text: z.string().max(1000),
  context,
  start: z.string().max(10),
  end: z.string().max(10),
});
export const historyKey = (key) => key + ':history:v1';
export const historyScope = (user) =>
  ['money', 'tasks'].filter((app) => hasAccess(user, app)).join(',');

export function readCompanionHistory(raw, user, now = Date.now()) {
  try {
    if (!raw || raw.length > 1000000) return [];
    const value = JSON.parse(raw);
    if (value.scope !== historyScope(user) || !Array.isArray(value.sessions)) return [];
    return value.sessions
      .slice(0, 5)
      .flatMap((row) => {
        const parsed = session.safeParse(row);
        if (!parsed.success || now - row.updated > 30 * 86400000 || row.updated > now + 60000)
          return [];
        const result = parsed.data;
        const permitted = (draft) =>
          !draft || hasAccess(user, draft.type === 'task' ? 'tasks' : 'money');
        const permittedContext = (value) =>
          permitted(value?.draft) && (!value?.transaction || hasAccess(user, 'money'));
        if (
          !permittedContext(result.context) ||
          result.messages.some(
            (m) =>
              !permitted(m.action) ||
              !permittedContext(m.context) ||
              (m.change && !canReviewChange(user, m.change))
          )
        )
          return [];
        return [result];
      })
      .sort((a, b) => b.updated - a.updated);
  } catch {
    return [];
  }
}

export function writeCompanionHistory(sessions, user) {
  const kept = sessions.slice(0, 5);
  let value;
  do {
    value = JSON.stringify({ scope: historyScope(user), sessions: kept });
    if (value.length <= 1000000) return value;
    kept.pop();
  } while (kept.length);
  return JSON.stringify({ scope: historyScope(user), sessions: [] });
}

export function rememberConversation(sessions, current) {
  if (!current.messages.length && !current.text.trim())
    return sessions.filter((s) => s.id !== current.id);
  return [current, ...sessions.filter((s) => s.id !== current.id)].slice(0, 5);
}
