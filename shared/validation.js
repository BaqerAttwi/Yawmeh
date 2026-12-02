import { currencyCodeSchema, rateSchema } from './currency.js';
import { clockSchema, daySchema } from './daily.js';
import { z } from 'zod';
import { maxReceiptLines } from './expense-splits.js';
const text = z.string().trim().min(1).max(160);
const date = daySchema;
const money = z.coerce
  .number()
  .positive()
  .max(999999999)
  .refine(
    (v) => Math.abs(v * 100 - Math.round(v * 100)) < 0.00001,
    'Use at most two decimal places'
  );
export const exchangeRateSchema = z.coerce
  .number()
  .positive()
  .max(1000000)
  .refine(
    (v) => Math.abs(v * 1e6 - Math.round(v * 1e6)) < 0.0001,
    'Use at most six decimal places'
  );
const category = z.string().trim().min(1).max(80).default('Other');
const entryNote = z.string().trim().max(2000);
const expenseSplit = z.object({ title: text, amount: money, category: category.unwrap() }).strict();
const splitEdit = expenseSplit
  .omit({ amount: true })
  .extend({ line: z.number().int().min(1).max(maxReceiptLines) });
export const entryDetailsSchema = z
  .object({
    title: text,
    category: category.unwrap(),
    note: entryNote,
    date: date.optional(),
    splits: z
      .array(splitEdit)
      .min(1)
      .max(maxReceiptLines)
      .refine(
        (lines) => new Set(lines.map((line) => line.line)).size === lines.length,
        'Receipt items must be unique.'
      )
      .optional(),
  })
  .strict();
export const entryReviewSchema = entryDetailsSchema.extend({
  reviewed: z.literal(true).optional(),
});
export const taskCategorySchema = z
  .string()
  .trim()
  .min(1, 'Enter a category.')
  .max(80, 'Use at most 80 characters.');
export const recurrenceSchema = z.enum(['none', 'daily', 'weekly']);
export const subtaskSchema = z.object({ title: text }).strict();
export const goalMoveSchema = z
  .object({
    kind: z.enum(['fund', 'release']),
    amount: money,
    note: z.string().trim().max(500).default(''),
  })
  .strict();
export const entrySchema = z
  .object({
    exchange_rate: exchangeRateSchema.optional(),
    unit_rate: rateSchema.optional(),
    rate_reference: currencyCodeSchema.optional(),
    currency: currencyCodeSchema.default('USD'),
    type: z.enum(['income', 'opening', 'expense', 'withdrawal']),
    title: text,
    amount: money,
    saved: z.coerce
      .number()
      .min(0)
      .max(999999999)
      .default(0)
      .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 0.00001),
    category,
    category_review_requested: z.literal(true).optional(),
    date,
    note: entryNote.default(''),
    splits: z
      .array(expenseSplit)
      .min(1, 'Add at least one item line')
      .max(maxReceiptLines)
      .optional(),
    pay_from_usd: z
      .object({ debit: z.number().int().min(1).max(99999999900), rate: exchangeRateSchema })
      .strict()
      .optional(),
  })
  .refine(
    (e) => !e.pay_from_usd || (e.type === 'expense' && e.currency !== 'USD'),
    'USD payment applies only to expenses entered in another currency.'
  )
  .refine((e) => e.type === 'income' || e.saved === 0, 'Only income can include an allocation')
  .refine(
    (e) =>
      !e.category_review_requested || (e.type === 'expense' && e.category === 'Other' && !e.splits),
    'Only an expense without a category choice can be queued for category review.'
  )
  .refine((e) => !e.splits || e.type === 'expense', 'Only expenses can be split.')
  .refine(
    (e) =>
      !e.splits ||
      e.splits.reduce((sum, split) => sum + Math.round(split.amount * 100), 0) ===
        Math.round(e.amount * 100),
    'Split amounts must add up to the expense total.'
  );
export const expenseItemSchema = z.object({
  save_as_item: z.boolean().default(false),
  item_price_usd: money.optional(),
});
export function expenseItem(entry, options) {
  const { save_as_item, item_price_usd } = expenseItemSchema.parse(options);
  if (!save_as_item) return null;
  if (entry.type !== 'expense') throw new Error('Only expenses can be saved as items.');
  const amount = entry.currency === 'USD' ? entry.amount : item_price_usd;
  if (amount === undefined) throw new Error('Enter the saved item price in USD.');
  return schemas.items.parse({ title: entry.title, amount, category: entry.category });
}
export const schemas = {
  items: z.object({ title: text, amount: money, category }),
  budgets: z
    .object({
      title: text,
      amount: money,
      start: date,
      end: date,
      category: category.unwrap().nullable().optional(),
    })
    .refine((b) => b.end >= b.start, 'End must be after start'),
  subscriptions: z.object({
    title: text,
    amount: money,
    cycle: z.enum(['weekly', 'monthly', 'yearly']),
    renewal: date,
    category,
  }),
  tasks: z
    .object({
      scheduled_time: clockSchema.nullable().default(null),
      estimate_minutes: z.coerce.number().int().min(0).max(1440).default(0),
      title: text,
      category: taskCategorySchema.default('Personal'),
      due: date,
      priority: z.enum(['low', 'medium', 'high']),
      note: z.string().max(2000).default(''),
      reminder: date.nullable().default(null),
      recurrence: recurrenceSchema.default('none'),
      subtasks: z.array(text).max(30).default([]),
    })
    .refine(
      (t) => !t.reminder || t.reminder <= t.due,
      'Reminder must be on or before the due date'
    ),
  goals: z
    .object({ title: text, target_amount: money, target_date: date.nullable().default(null) })
    .strict(),
  settings: z
    .object({
      current_rate: exchangeRateSchema.optional(),
      quiet_start: z.union([clockSchema, z.literal('')]).default(''),
      quiet_end: z.union([clockSchema, z.literal('')]).default(''),
      name: z.string().trim().min(1).max(100),
      email: z.union([z.string().email().max(254), z.literal('')]),
    })
    .refine(
      (s) =>
        (!s.quiet_start && !s.quiet_end) ||
        (!!s.quiet_start && !!s.quiet_end && s.quiet_start !== s.quiet_end),
      'Choose both quiet-hour times, with different start and end times.'
    ),
};
