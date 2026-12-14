import { mountSpeech } from './modules/ai/speech.js';
import { mountCompanionAI } from './modules/ai/companion.js';
import { mountCurrencies, moneyPreferences } from './modules/money/currencies.js';
import { captureRates, currencyCodeSchema, rateSchema } from '../../shared/currency.js';
import { recoveryStore } from './modules/auth/recovery.js';
import { setupStatus } from './modules/system/status.js';
import { mountDaily } from './modules/daily/routes.js';
import { mountInsights } from './modules/insights/routes.js';
import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { trustedProxies } from './config/security.js';
import { createHash } from 'node:crypto';

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { pool, snapshot } from './database/connection.js';
import { entrySchema, expenseItem, schemas, taskCategorySchema } from './validation/index.js';
import { settleEntry, nextRenewal, today, periodSummary, balances } from '../../shared/domain.js';
import { hasAccess } from '../../shared/access.js';
import { aiRequest, aiText, providers } from './modules/ai/providers.js';
import {
  createAuth,
  mysqlAuthStore,
  protectMutation,
  requireAccess,
  requireAdmin,
} from './modules/auth/auth.js';
import { mountPlanner } from './modules/planning/routes.js';
import { PlannerError, checkUnassignedWithdrawal } from '../../shared/planner.js';
import { existingOfflineRecord, offlineSyncId } from './modules/offline-sync.js';
import { insertReceiptSplits } from './database/receipt-splits.js';
import { launchHealth } from './modules/system/launch-health.js';
import { contactMetadata } from '../../shared/contact.js';
import { mountPublicContact, mountContactInbox } from './modules/system/contact.js';
import { mountClientErrors } from './modules/system/client-errors.js';
import { createAlerts, databaseCodes, requestAlertRoute } from './modules/system/alerts.js';

import { mailStatus } from './modules/reminders/mail-usage.js';

export function createApp({
  db = pool,
  authStore = mysqlAuthStore(db),
  recoveryOptions = { recovery: recoveryStore(db) },
  signupOptions,
  speechOptions,
  companionOptions,
  contactOptions,
  trustProxy = trustedProxies(),
  alerts = createAlerts({ db }),
  health = launchHealth(db, alerts),
} = {}) {
  const app = express();
  const backgroundAlert = (event) => {
    void Promise.resolve()
      .then(() => alerts.alertOwner(event))
      .catch(() => console.warn('[alert] background alert failed'));
  };
  const indexFile = new URL('../../dist/index.html', import.meta.url);
  const index = existsSync(indexFile) ? readFileSync(indexFile, 'utf8') : null;
  const notFound = readFileSync(new URL('../../client/public/404.html', import.meta.url), 'utf8');
  // Authorize the static before-paint script without enabling arbitrary inline scripts.
  const appearanceScript = index?.match(
    /<script id="appearance-bootstrap">([\s\S]*?)<\/script>/
  )?.[1];
  const scriptSources = ["'self'"];
  if (appearanceScript) {
    const hash = createHash('sha256')
      .update(appearanceScript.replace(/\r\n?/g, '\n'))
      .digest('base64');
    scriptSources.push(`'sha256-${hash}'`);
  }
  app.set('trust proxy', trustProxy);
  app.disable('x-powered-by');
  app.use(health.monitor);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'style-src': ["'self'", "'unsafe-inline'"],
          'font-src': ["'self'"],
          'script-src': scriptSources,
          'media-src': ["'self'", 'blob:'],
          'upgrade-insecure-requests': null,
        },
      },
    })
  );
  app.use((req, res, next) => {
    res.set('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(), payment=()');
    next();
  });
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(
    '/api',
    rateLimit({
      windowMs: 60000,
      limit: 120,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      message: { error: 'Too many requests. Wait a minute and try again.' },
    })
  );
  app.use('/api', protectMutation);
  mountClientErrors(app, { alertOwner: backgroundAlert });
  const auth = createAuth(authStore, recoveryOptions, {
    ...signupOptions,
    alertOwner: backgroundAlert,
  });
  mountPublicContact(app, { auth, db, ...contactOptions });
  const parseJSON = express.json({ limit: '64kb' });
  app.use((req, res, next) =>
    req.method === 'POST' && /^\/api\/companion\/receipt\/?$/i.test(req.path)
      ? next()
      : parseJSON(req, res, next)
  );
  app.get(['/health', '/api/health'], health.respond);
  app.get('/health/mail', async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    const ok = (await mailStatus(db).catch(() => ({ ok: false }))).ok;
    res.status(ok ? 200 : 503).json({ ok });
  });
  app.use('/api/auth', auth.router);
  app.use('/api', auth.authenticate);
  app.use('/api/admin', auth.admin);
  app.get('/api/admin/alerts/mail', async (_req, res) => {
    const mail = await mailStatus(db);
    const [[row]] = await db.query(
      `SELECT COUNT(*) AS pending FROM users WHERE email_verified=0 AND (verification_pending=1 OR verification_sent_at IS NULL)`
    );
    res.json({ ...mail, pending: Number(row.pending) });
  });
  app.get('/api/admin/alerts', async (_req, res) =>
    res.json({ problems: await alerts.problems() })
  );
  app.post(
    '/api/admin/alerts/test',
    rateLimit({
      windowMs: 60000,
      limit: 3,
      keyGenerator: (req) => String(req.user.id),
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      message: { code: 'test_rate', error: 'Wait a minute before sending another test alert.' },
    }),
    async (_req, res) => {
      const { status } = await alerts.alertOwner({
        kind: 'test',
        code: 'TEST_ALERT',
        route: 'owner',
      });
      if (status === 'sent') return res.json({ status });
      const reasons = {
        smtp_missing: [409, 'SMTP is not configured.'],
        smtp_login_refused: [503, 'SMTP login refused. Check the SMTP username and key.'],
        smtp_rejected: [503, 'The mail provider did not accept the test email.'],
        smtp_failed: [503, 'Could not deliver email. Check the SMTP settings and server log.'],
        disabled: [409, 'Owner alerts are disabled.'],
        limited: [429, 'Today’s alert email limit has been reached.'],
        throttled: [429, 'Wait before sending another test alert.'],
      };
      const [http, error] = reasons[status] || [
        503,
        'Could not send the test alert. Check the server log.',
      ];
      return res.status(http).json({ code: status, error });
    }
  );
  // MySQL coerces values like "12junk" to numeric IDs. Reject ambiguous IDs.
  for (const name of ['id', 'subtaskId'])
    app.param(name, (req, res, next, value) => {
      if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)))
        return res.status(400).json({ error: 'Choose a valid record ID.' });
      next();
    });
  mountContactInbox(app, db);
  mountSpeech(app, { ...speechOptions, alertOwner: backgroundAlert });
  mountCompanionAI(app, db, { ...companionOptions, alertOwner: backgroundAlert });
  app.get('/api/system/status', requireAdmin, async (req, res) => res.json(await setupStatus(db)));
  app.get('/api/data', async (req, res) =>
    res.json({
      ...(await snapshot(req.user, db)),
      user: req.user,
      connections: {
        email: !!(process.env.SMTP_HOST && process.env.SMTP_FROM),
        ai: hasAccess(req.user, 'assistant') && !!process.env.OPENAI_API_KEY,
        providers: hasAccess(req.user, 'assistant')
          ? Object.fromEntries(
              Object.entries(providers).map(([name, p]) => [name, !!process.env[p.key]])
            )
          : {},
      },
    })
  );
  async function ledgerTransaction(userId, action) {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      await connection.query('SELECT id FROM users WHERE id=? FOR UPDATE', [userId]);
      const result = await action(connection);
      await connection.commit();
      return result;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }
  async function insertEntry(connection, userId, entry, syncId) {
    const preferences = await moneyPreferences(connection, userId);
    try {
      entry = captureRates(entry, preferences);
    } catch (error) {
      throw new PlannerError(error.message);
    }
    const [entries] = await connection.query('SELECT * FROM entries WHERE user_id=?', [userId]);
    try {
      entry = settleEntry(entry, entries);
    } catch (error) {
      throw new PlannerError(error.message);
    }
    if (entry.type === 'withdrawal') {
      const [moves] = await connection.query('SELECT * FROM goal_moves WHERE user_id=?', [userId]);
      checkUnassignedWithdrawal(entry, entries, moves);
    }
    const { splits, ...parent } = entry;
    const [result] = await connection.query('INSERT INTO entries SET ?', {
      ...parent,
      rate_snapshot: JSON.stringify(entry.rate_snapshot),
      user_id: userId,
      ...(syncId ? { offline_sync_id: syncId } : {}),
    });
    await insertReceiptSplits(connection, result.insertId, splits);
    await connection.query('UPDATE users SET last_currency=? WHERE id=?', [
      entry.original_currency || entry.currency,
      userId,
    ]);
    return result.insertId;
  }
  app.post('/api/entries', requireAccess('money'), async (req, res) => {
    const syncId = offlineSyncId(req);
    const entry = entrySchema.parse(req.body);
    let item;
    try {
      item = expenseItem(entry, req.body);
    } catch (error) {
      return res.status(400).json({ error: error.issues?.[0]?.message || error.message });
    }
    const id = await ledgerTransaction(req.user.id, async (connection) => {
      const existing = await existingOfflineRecord(connection, 'entries', req.user.id, syncId);
      if (existing) return existing.id;
      if (entry.date > today(process.env.TIMEZONE || 'Asia/Beirut'))
        throw new PlannerError('Transactions cannot be dated in the future.');
      const entryId = await insertEntry(connection, req.user.id, entry, syncId);
      if (item)
        await connection.query('INSERT INTO items SET ?', { ...item, user_id: req.user.id });
      return entryId;
    });
    res.status(201).json({ id });
  });
  mountCurrencies(app, ledgerTransaction);
  mountPlanner(app, db, ledgerTransaction);
  mountInsights(app, db, ledgerTransaction);
  mountDaily(app, db, ledgerTransaction);
  for (const table of ['items', 'budgets', 'subscriptions'])
    app.post(`/api/${table}`, requireAccess('money'), async (req, res) => {
      const value = schemas[table].parse(req.body);
      const [result] = await db.query(`INSERT INTO ${table} SET ?`, {
        ...value,
        user_id: req.user.id,
      });
      res.status(201).json({ id: result.insertId });
    });
  app.put('/api/settings', async (req, res) => {
    const settings = schemas.settings.parse(req.body);
    if (settings.current_rate !== undefined && !hasAccess(req.user, 'money'))
      return res.status(403).json({ error: 'Money access is required to set an exchange rate.' });
    await ledgerTransaction(req.user.id, async (connection) => {
      await connection.query(
        'UPDATE users SET report_emails=IF(reminder_email=?,report_emails,0),name=?,reminder_email=?,quiet_start=?,quiet_end=? WHERE id=?',
        [
          settings.email,
          settings.name,
          settings.email,
          settings.quiet_start,
          settings.quiet_end,
          req.user.id,
        ]
      );
      if (settings.current_rate !== undefined)
        await connection.query('UPDATE users SET current_rate=? WHERE id=?', [
          settings.current_rate,
          req.user.id,
        ]);
    });
    res.json({ ok: true });
  });
  app.put('/api/settings/report-emails', async (req, res) => {
    if (!hasAccess(req.user, 'money') && !hasAccess(req.user, 'tasks'))
      return res.status(403).json({ error: 'Money or Tasks access is required.' });
    const { enabled } = z.object({ enabled: z.boolean() }).strict().parse(req.body);
    const [result] = await db.query(
      "UPDATE users SET report_emails=? WHERE id=? AND (?=0 OR reminder_email<>'')",
      [enabled, req.user.id, enabled]
    );
    if (!result.affectedRows) throw new PlannerError('Save your reminder email address first.');
    res.json({ ok: true });
  });
  app.patch('/api/tasks/:id/category', requireAccess('tasks'), async (req, res) => {
    const { category } = z.object({ category: taskCategorySchema }).strict().parse(req.body);
    const [result] = await db.query('UPDATE tasks SET category=? WHERE id=? AND user_id=?', [
      category,
      req.params.id,
      req.user.id,
    ]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Task not found.' });
    res.json({ ok: true });
  });
  app.patch('/api/subscriptions/:id', requireAccess('money'), async (req, res) => {
    const { active } = z.object({ active: z.boolean() }).parse(req.body);
    const [r] = await db.query('UPDATE subscriptions SET active=? WHERE id=? AND user_id=?', [
      active,
      req.params.id,
      req.user.id,
    ]);
    if (!r.affectedRows) return res.status(404).json({ error: 'Subscription not found.' });
    res.json({ ok: true });
  });
  app.post('/api/subscriptions/:id/renew', requireAccess('money'), async (req, res) => {
    const nextDate = await ledgerTransaction(req.user.id, async (connection) => {
      const [[s]] = await connection.query(
        'SELECT * FROM subscriptions WHERE id=? AND user_id=? FOR UPDATE',
        [req.params.id, req.user.id]
      );
      if (!s || !s.active) throw new Error('Active subscription not found.');
      const { renewal, currency, amount, exchange_rate, unit_rate, rate_reference } = z
        .object({
          unit_rate: rateSchema.optional(),
          rate_reference: currencyCodeSchema.optional(),
          exchange_rate: entrySchema.shape.exchange_rate,
          renewal: z.string(),
          currency: currencyCodeSchema.default('USD'),
          amount: entrySchema.shape.amount.optional(),
        })
        .parse(req.body);
      if (currency !== 'USD' && amount === undefined)
        throw new PlannerError('Enter the actual amount paid in this currency.');
      if (renewal !== s.renewal)
        throw new Error('This renewal has already been recorded. Refresh the page.');
      await insertEntry(connection, req.user.id, {
        type: 'expense',
        title: `${s.title} renewal`,
        currency,
        exchange_rate,
        unit_rate,
        rate_reference,
        amount: amount ?? s.amount,
        saved: 0,
        category: s.category,
        date: today(process.env.TIMEZONE || 'Asia/Beirut'),
        note: `Subscription #${s.id}; renewal date ${s.renewal}`,
      });
      const next = nextRenewal(s.renewal, s.cycle);
      await connection.query('UPDATE subscriptions SET renewal=? WHERE id=? AND user_id=?', [
        next,
        s.id,
        req.user.id,
      ]);
      return next;
    });
    res.json({ ok: true, renewal: nextDate });
  });
  app.post('/api/chat', (req, res) =>
    res.status(403).json({ error: 'Paid AI chat has been removed. Use the free local companion.' })
  );
  app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found.' }));
  if (index) {
    function serveIndex(req, res) {
      // These flags describe the request and public configuration. The API still validates the session.
      const hasCookie = auth.hasSessionCookie(req);
      const site = req.get('Sec-Fetch-Site');
      // A cross-origin navigation can omit the Strict cookie even though a same-origin fetch can send it.
      const checkSession = hasCookie || (site !== 'none' && site !== 'same-origin');
      res.set('Cache-Control', hasCookie ? 'private, no-store' : 'no-cache');
      res.vary('Cookie');
      res.vary('Sec-Fetch-Site');
      const path = req.path === '/index.html' ? '/' : req.path.replace(/\/$/, '') || '/';
      const origin = 'https://yawmeh.me';
      const arabic = req.query.lang === 'ar';
      const canonical = origin + path + (arabic ? '?lang=ar' : '');
      const en = origin + path,
        ar = origin + path + '?lang=ar';
      let html = index
        .replace(
          'id="root"',
          `id="root" data-check-session="${checkSession}" data-has-session-cookie="${hasCookie}" data-google-signin="${auth.publicOptions().google}"`
        )
        .replace(/(<link rel="canonical" href=")[^"]+"/, `$1${canonical}"`)
        .replace(/(<meta property="og:url" content=")[^"]+"/, `$1${canonical}"`)
        .replace(/(hreflang="en" href=")[^"]+"/, `$1${en}"`)
        .replace(/(hreflang="ar" href=")[^"]+"/, `$1${ar}"`)
        .replace(/(hreflang="x-default" href=")[^"]+"/, `$1${origin + path}"`);
      if (arabic)
        html = html
          .replace('<html lang="en">', '<html lang="ar" dir="rtl">')
          .replaceAll('og-1200x630.png', 'og-1200x630-ar.png')
          .replace(
            'Yawmeh pocket-watch logo and a sample split receipt on a phone',
            'شعار ساعة يومِه وإيصال تجريبي مقسّم عالتليفون'
          )
          .replace('href="/manifest.webmanifest"', 'href="/manifest.ar.webmanifest"')
          .replaceAll(
            'Yawmeh — Your money and tasks, one calm place',
            'يومِه — مصاريك ومهمّاتك، بمحلّ واحد'
          )
          .replaceAll(
            'Track money in USD and LBP, scan and split receipts, and plan your day in English or Lebanese Arabic.',
            'تابع مصاريك بالدولار والليرة، صوّر الإيصالات وقسّمها، ونظّم نهارك.'
          );
      const number =
        (contactOptions?.env || process.env).WHATSAPP_NUMBER_INTERNATIONAL_NO_PLUS || '';
      if (/^[1-9][0-9]{6,14}$/.test(number))
        html = html.replace('<body>', '<body data-contact-whatsapp="' + number + '">');
      if (path === '/contact') {
        const { title, description } = contactMetadata[arabic ? 'ar' : 'en'];
        html = html
          .replace(/<title>[^<]*<\/title>/, '<title>' + title + '</title>')
          .replace(/(<meta\s+name="description"\s+content=")[^"]+"/, '$1' + description + '"')
          .replace(
            /(<meta\s+(?:property="og:title"|name="twitter:title") content=")[^"]+"/g,
            '$1' + title + '"'
          )
          .replace(
            /(<meta\s+(?:property="og:description"|name="twitter:description")\s+content=")[^"]+"/g,
            '$1' + description + '"'
          );
      }
      res.type('html').send(html);
    }
    app.get(['/', '/index.html', '/sign-in', '/privacy', '/terms', '/contact'], serveIndex);
    app.get('/404.html', (req, res) => res.status(404).type('html').send(notFound));
    app.use(
      express.static(fileURLToPath(new URL('../../dist/', import.meta.url)), {
        index: false,
        setHeaders(res, path) {
          if (/[\\/]assets[\\/]/.test(path))
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          else if (path.endsWith('sw.js')) res.setHeader('Cache-Control', 'no-cache');
        },
      })
    );
  }
  app.use((req, res) => res.status(404).type('html').send(notFound));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    function notify() {
      const code = error.code || (error.message === 'Pool is closed.' ? 'POOL_CLOSED' : error.name);
      const database = databaseCodes.has(code);
      backgroundAlert({
        kind: database ? 'database' : 'server_error',
        code,
        route: database ? '/health' : requestAlertRoute(req),
      });
    }
    if (error.type === 'entity.parse.failed' || error instanceof URIError)
      return res
        .status(400)
        .json({ error: 'The request contains invalid JSON or an invalid URL.' });
    if (error.type === 'entity.too.large')
      return res
        .status(413)
        .json({ error: 'This request is too large. Shorten the text and try again.' });
    if (error instanceof PlannerError) {
      if (error.status >= 500) notify();
      return res
        .status(error.status)
        .json({ error: error.message, ...(error.code ? { code: error.code } : {}) });
    }
    if (error instanceof z.ZodError)
      return res
        .status(400)
        .json({ error: error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
    if (error.code === 'ER_NO_SUCH_TABLE' && /\bentry_splits\b/i.test(error.message)) {
      console.error('API error: missing entry_splits table. Run npm run db:init.');
      return res.status(503).json({
        code: 'RECEIPT_SCHEMA_MISSING',
        error:
          'The workspace needs a database update for receipt items. Ask your administrator to apply the update, then reload.',
      });
    }
    if (error.code === 'ER_DUP_ENTRY') {
      const createsAccount =
        req.method === 'POST' &&
        ['/api/auth/signup', '/api/admin/users'].includes(
          req.path.toLowerCase().replace(/\/$/, '')
        );
      return res.status(409).json({
        error: createsAccount
          ? 'An account with this email already exists.'
          : 'This record already exists.',
      });
    }
    const known = [
      'Savings allocation',
      'Please explain',
      'This withdrawal',
      'Insufficient spending',
      'Active subscription',
      'This renewal',
    ];
    const suppliedStatus = error.status ?? error.statusCode;
    if (Number.isInteger(suppliedStatus) && suppliedStatus >= 400 && suppliedStatus < 500)
      return res.status(suppliedStatus).json({ error: 'The request could not be completed.' });
    const safe = known.some((x) => error.message?.startsWith(x));
    console.error('API error:', error.code || error.name);
    if (!safe) {
      notify();
      console.error(
        'If the database is unavailable, check MySQL configuration and verify the schema is initialized with npm run db:init.'
      );
    }
    const status =
      Number.isInteger(suppliedStatus) && suppliedStatus >= 500 && suppliedStatus < 600
        ? suppliedStatus
        : 503;
    res.status(safe ? 400 : status).json({
      error: safe ? error.message : 'Something went wrong. Please try again in a minute.',
    });
  });
  return app;
}
