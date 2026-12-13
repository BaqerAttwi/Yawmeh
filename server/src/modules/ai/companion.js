import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { companionInputSchema } from '../../../../shared/companion-ai.js';
import { companionReportRequest } from '../../../../shared/companion-report-ai.js';
import { hasAccess } from '../../../../shared/access.js';
import { localCompanion } from '../../../../shared/local-companion.js';
import { presentReply } from '../../../../shared/companion-presentation.js';
import { daysUntil, today } from '../../../../shared/domain.js';
import { snapshot } from '../../database/connection.js';
import { mysqlCompanionUsage } from './companion-usage.js';
import { companionStatusMessage } from '../../../../shared/companion-status.js';
import { mountReceiptScan } from './receipt.js';
import { reportAIAlert, reportDatabaseError } from '../system/alerts.js';

import { collectReportFacts } from './report-facts.js';
import {
  defaultReportModel,
  generateReportNarrative,
  plainReportNarrative,
} from './report-narrative.js';

export function companionAIReason(env) {
  if (env.COMPANION_AI_ENABLED !== 'true') return 'disabled';
  if (!env.GEMINI_API_KEY?.trim()) return 'missing_key';
  if (!Object.values(companionAILimits(env)).every((value) => value > 0))
    return 'allowance_disabled';
  return null;
}
export function companionAIModel(env) {
  const model = env.COMPANION_AI_MODEL?.trim() || defaultReportModel;
  if (!/^gemini-[a-z0-9.-]{1,90}$/.test(model)) throw new Error('model_unavailable');
  return model;
}

export function companionAILimits(env) {
  const count = (value, ceiling) => {
    const text = String(value ?? '').trim();
    if (!text) return ceiling;
    return /^\d+$/.test(text) && Number.isSafeInteger(Number(text))
      ? Math.min(Number(text), ceiling)
      : 0;
  };
  return {
    daily: count(env.COMPANION_AI_DAILY_LIMIT, 10),
    monthly: count(env.COMPANION_AI_MONTHLY_LIMIT, 1000),
  };
}
export const companionAIAvailable = (env) => !companionAIReason(env);
// Keep the server deadline below the client's 45-second network deadline.
export function companionAITimeout(env) {
  const value = Number(env.COMPANION_AI_TIMEOUT_MS || 40000);
  return Number.isFinite(value) ? Math.max(5000, Math.min(40000, value)) : 40000;
}
const limits = companionAILimits;
const feedbackSchema = z
  .object({
    reportId: z.uuid(),
    token: z.string().regex(/^[a-f0-9]{64}$/),
    vote: z.enum(['up', 'down']),
  })
  .strict();

function feedbackSignature(key, userId, reportId) {
  return createHmac('sha256', key).update(`report-feedback:${userId}:${reportId}`).digest();
}
export function mountCompanionAI(
  app,
  db,
  {
    env = process.env,
    fetchAI = fetch,
    usage = mysqlCompanionUsage(db, env),
    loadData = (user) => snapshot(user, db),
    alertOwner = () => {},
  } = {}
) {
  const permitted = (req, res, next) =>
    hasAccess(req.user, 'money') || hasAccess(req.user, 'tasks')
      ? next()
      : res.status(403).json({ error: 'Companion access is required.' });
  app.get('/api/companion/ai', permitted, async (req, res) => {
    const currentUsage = await usage.status?.(req.user, env.TIMEZONE || 'Asia/Beirut');
    try {
      res.json({
        available: companionAIAvailable(env),
        reason: companionAIReason(env),
        model: companionAIModel(env),
        limits: limits(env),
        usage: currentUsage ?? null,
      });
    } catch {
      res.json({
        available: false,
        reason: 'model_unavailable',
        limits: limits(env),
        usage: currentUsage ?? null,
      });
    }
  });
  const feedbackLimiter = rateLimit({
    windowMs: 60000,
    limit: 30,
    keyGenerator: (req) => String(req.user.id),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
  });
  app.post('/api/companion/report-feedback', permitted, feedbackLimiter, async (req, res) => {
    const { reportId, token, vote } = feedbackSchema.parse(req.body);
    const key = env.GEMINI_API_KEY;
    if (
      !key ||
      !timingSafeEqual(Buffer.from(token, 'hex'), feedbackSignature(key, req.user.id, reportId))
    )
      return res.status(403).json({ error: 'This report is not available for feedback.' });
    await db.query(
      'INSERT INTO companion_report_feedback (report_id,user_id,vote) VALUES (?,?,?) ON DUPLICATE KEY UPDATE vote=?',
      [reportId, req.user.id, vote, vote]
    );
    res.json({ ok: true });
  });
  const limiter = rateLimit({
    windowMs: 60000,
    limit: 6,
    keyGenerator: (req) => String(req.user.id),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      code: 'rate_limited',
      error: 'Please wait a minute. Local responses are still available.',
    },
    async handler(req, res, next, options) {
      // Keep the AI burst limit while allowing a plain response after the daily quota is exhausted.
      const status = await usage
        .status?.(req.user, env.TIMEZONE || 'Asia/Beirut')
        .catch(() => null);
      if (status?.remaining === 0) {
        res.locals.sharedAllowance = { scope: 'person', limit: status.limit };
        return next();
      }
      res.status(options.statusCode).json(options.message);
    },
  });
  mountReceiptScan(app, {
    alertOwner,
    env,
    fetchAI,
    usage,
    limiter,
    limits: limits(env),
    reason: companionAIReason(env),
    getModel: () => companionAIModel(env),
    timeoutMs: companionAITimeout(env),
  });
  function requireReport(req, res, next) {
    const input = companionInputSchema.parse(req.body);
    if (input.start > input.end || daysUntil(input.end, input.start) > 365)
      return res.status(400).json({ error: 'Choose an ordered range of at most 366 days.' });
    const report = companionReportRequest(input.question, req.user);
    if (!report)
      return res
        .status(400)
        .json({ code: 'report_only', error: 'AI is available for reports and recommendations.' });
    const area = input.reportArea;
    if (area && !hasAccess(req.user, area))
      return res.status(403).json({ error: 'Access to this report is required.' });
    const weekly = input.reportFormat === 'weekly';
    if (
      ((area || weekly) && report.command !== 'report') ||
      (weekly && area) ||
      (input.reportFormat && !area && !weekly) ||
      (input.reportCurrency && !weekly)
    )
      return res
        .status(400)
        .json({ code: 'report_only', error: 'Use the selected report period for a summary.' });
    const reportUser = area ? { ...req.user, role: 'user', permissions: [area] } : req.user;
    res.locals.companionReport = {
      input,
      report: { ...report, area, format: input.reportFormat },
      reportUser,
    };
    next();
  }
  app.post('/api/companion/chat', permitted, requireReport, limiter, async (req, res) => {
    const { input, report, reportUser } = res.locals.companionReport;
    if (!companionAIAvailable(env)) {
      const code = companionAIReason(env);
      return res.status(503).json({ code, error: companionStatusMessage(code, input.language) });
    }
    const current = today(env.TIMEZONE || 'Asia/Beirut');
    const started = Date.now(),
      timeoutMs = companionAITimeout(env);
    const controller = new AbortController(),
      timer = setTimeout(() => controller.abort(), timeoutMs);
    const cancel = () => controller.abort();
    req.on('aborted', cancel);
    res.on('close', cancel);
    let phase = 'request',
      providerStatus,
      model,
      reserved = false,
      deliveredAI = false,
      urgentAlert = false;
    async function refund() {
      if (!reserved || deliveredAI) return;
      reserved = false;
      try {
        await usage.refund?.(req.user.id, current, 'chat');
      } catch {
        console.warn('[companion-ai] chat refund failed');
      }
    }
    try {
      model = companionAIModel(env);
      phase = 'allowance';
      const allowance =
        res.locals.sharedAllowance ??
        (await usage.reserve(req.user.id, current, limits(env), 'chat', req.user.role === 'admin'));
      const dailyLimitReached = allowance?.scope === 'person';
      if (allowance !== true && !dailyLimitReached)
        return res.status(429).json({
          code: 'allowance_reached',
          allowance: allowance || undefined,
          error: companionStatusMessage('allowance_reached', input.language, allowance),
        });
      reserved = allowance === true;
      if (res.destroyed) return;
      if (controller.signal.aborted) throw new Error('timeout');
      phase = 'records';
      const data = await loadData(reportUser);
      if (res.destroyed) return;
      if (controller.signal.aborted) throw new Error('timeout');
      const selected = { start: input.start, end: input.end };
      const reply = report.area
        ? { language: input.language }
        : presentReply(
            localCompanion(data, reportUser, report.command, current, selected),
            input.language
          );
      const { facts, records } = collectReportFacts(
        report,
        data,
        reportUser,
        selected,
        current,
        input.language,
        input.reportCurrency
      );
      phase = 'provider';
      const narrative = dailyLimitReached
        ? { ...plainReportNarrative(input, report, facts, records), engine: 'local' }
        : await generateReportNarrative({
            input,
            report,
            facts,
            records,
            model,
            key: env.GEMINI_API_KEY,
            signal: controller.signal,
            fetchAI,
            onResponse: (actualModel, status) => {
              model = actualModel;
              providerStatus = status;
              if (!urgentAlert && [402, 403, 429].includes(status)) {
                urgentAlert = true;
                reportAIAlert(alertOwner, '/api/companion/chat', null, status);
              }
            },
            onFallback: () => {
              if (!urgentAlert && !res.destroyed)
                reportAIAlert(
                  alertOwner,
                  '/api/companion/chat',
                  'invalid_response',
                  providerStatus
                );
              console.warn(
                '[companion-ai]',
                JSON.stringify({
                  code: 'invalid_response',
                  phase: 'response',
                  providerStatus,
                  model,
                  elapsedMs: Date.now() - started,
                  timeoutMs,
                })
              );
            },
          });
      if (narrative.engine !== 'gemini') await refund();
      if (!res.destroyed && !controller.signal.aborted) {
        const reportId = dailyLimitReached ? null : randomUUID();
        res.json({
          ...reply,
          ...narrative,
          ...(reportId
            ? {
                reportId,
                feedbackToken: feedbackSignature(
                  env.GEMINI_API_KEY,
                  req.user.id,
                  reportId
                ).toString('hex'),
              }
            : {
                code: 'daily_ai_limit',
                note: companionStatusMessage('daily_ai_limit', input.language, allowance),
              }),
          summary: narrative.story,
          recommendation: narrative.move || narrative.story,
          steps: narrative.insights.map(({ title, text, factIds }) => ({
            title,
            explanation: text,
            evidenceId: factIds[0],
          })),
        });
        deliveredAI = narrative.engine === 'gemini';
      }
    } catch (error) {
      await refund();
      if (phase === 'provider' && !urgentAlert && !res.destroyed)
        reportAIAlert(alertOwner, '/api/companion/chat', error.message, providerStatus);
      if (phase === 'records' || phase === 'allowance') reportDatabaseError(alertOwner, error);
      const code = controller.signal.aborted
        ? 'timeout'
        : phase === 'allowance'
          ? 'usage_unavailable'
          : phase === 'records'
            ? 'records_unavailable'
            : [
                  'provider_quota',
                  'provider_auth',
                  'model_unavailable',
                  'provider_request',
                  'provider_busy',
                  'unavailable',
                ].includes(error.message)
              ? error.message
              : 'unavailable';
      console.warn(
        '[companion-ai]',
        JSON.stringify({
          code,
          phase,
          providerStatus,
          model,
          elapsedMs: Date.now() - started,
          timeoutMs,
        })
      );
      if (!res.destroyed)
        res.status(503).json({ code, error: companionStatusMessage(code, input.language) });
    } finally {
      clearTimeout(timer);
      req.off('aborted', cancel);
      res.off('close', cancel);
      await refund();
    }
  });
}
