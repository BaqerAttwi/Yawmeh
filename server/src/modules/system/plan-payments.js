import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { accessExpiry } from '../../../../shared/account-access.js';
import { PlannerError } from '../../../../shared/planner.js';
import { plansEnabled } from '../ai/plan-access.js';
import { bilingualMail, deliverLaunchMail } from '../reminders/launch-mail.js';

export const paymentRequestsSQL = `CREATE TABLE IF NOT EXISTS payment_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  plan_length ENUM('month','year') NOT NULL,
  method ENUM('whish','omt','cash','other') NOT NULL,
  amount_usd DECIMAL(8,2) NOT NULL,
  reference VARCHAR(120) NOT NULL,
  note VARCHAR(500) NOT NULL DEFAULT '',
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  handled_at DATETIME NULL,
  handled_by INT NULL,
  INDEX payment_user_history (user_id, id),
  INDEX payment_pending (status, id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (handled_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB`;

const planLength = z.enum(['month', 'year']);
const paymentSchema = z
  .object({
    plan_length: planLength,
    method: z.enum(['whish', 'omt', 'cash', 'other']),
    reference: z.string().trim().min(1).max(120),
    note: z.string().trim().max(500).default(''),
  })
  .strict();
const decisionSchema = z.object({ status: z.enum(['approved', 'rejected']) }).strict();
const ownerPlanSchema = z.object({ action: z.enum(['free', ...planLength.options]) }).strict();
const publicFields = 'id,plan_length,method,amount_usd,reference,note,status,created_at,handled_at';
const price = (value) => {
  const input = value?.trim() ?? '';
  return /^\d{1,6}(?:\.\d{1,2})?$/.test(input) && Number(input) > 0
    ? Number(input).toFixed(2)
    : null;
};
export const sqlUtc = (date) => date.toISOString().slice(0, 19).replace('T', ' ');

export function extendedPlanExpiry(expiry, length, now = Date.now()) {
  const existing = accessExpiry(expiry);
  const date = new Date(Math.max(now, existing ? Date.parse(existing) : 0));
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + (length === 'year' ? 12 : 1));
  const last = new Date(date);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  date.setUTCDate(Math.min(day, last.getUTCDate()));
  return date;
}

export function mountPayments(
  app,
  db,
  transaction,
  { env = process.env, mail = deliverLaunchMail, now = Date.now } = {}
) {
  const enabled = (_req, res, next) =>
    plansEnabled(env) ? next() : res.status(404).json({ error: 'Plans are unavailable.' });
  const config = () => ({
    prices: { month: price(env.PRO_PRICE_MONTH_USD), year: price(env.PRO_PRICE_YEAR_USD) },
    whishNumber: env.PAYMENT_WHISH_NUMBER?.trim() || '',
    note: { en: env.PAYMENT_NOTE_EN?.trim() || '', ar: env.PAYMENT_NOTE_AR?.trim() || '' },
    whatsappNumber: env.WHATSAPP_NUMBER_INTERNATIONAL_NO_PLUS?.trim() || '',
  });
  const limiter = rateLimit({
    windowMs: 86400000,
    limit: 5,
    keyGenerator: (req) => String(req.user.id),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Payment request limit reached. Try again tomorrow.' },
  });
  app.get('/api/plans/payment-requests', enabled, async (req, res) => {
    const [requests] = await db.query(
      'SELECT ' + publicFields + ' FROM payment_requests WHERE user_id=? ORDER BY id DESC LIMIT 25',
      [req.user.id]
    );
    res.json({ ...config(), referenceCode: 'YW-' + req.user.id, requests });
  });
  app.post('/api/plans/payment-requests', enabled, limiter, async (req, res) => {
    const value = paymentSchema.parse(req.body);
    const amount = config().prices[value.plan_length];
    if (!amount) throw new PlannerError('This price is not configured.', 409);
    const [result] = await db.query(
      'INSERT INTO payment_requests (user_id,plan_length,method,amount_usd,reference,note,created_at) VALUES (?,?,?,?,?,?,UTC_TIMESTAMP())',
      [req.user.id, value.plan_length, value.method, amount, value.reference, value.note]
    );
    res.status(201).json({ id: result.insertId });
  });
  app.get('/api/admin/payment-requests', enabled, async (_req, res) => {
    const [requests] = await db.query(
      "SELECT p.id,p.user_id,p.plan_length,p.method,p.amount_usd,p.reference,p.note,p.status,p.created_at,u.name,u.email FROM payment_requests p JOIN users u ON u.id=p.user_id WHERE p.status='pending' ORDER BY p.id LIMIT 200"
    );
    res.json({ requests });
  });
  app.patch('/api/admin/payment-requests/:id', enabled, async (req, res) => {
    const { status } = decisionSchema.parse(req.body);
    const [[pointer]] = await db.query('SELECT user_id FROM payment_requests WHERE id=?', [
      req.params.id,
    ]);
    if (!pointer) throw new PlannerError('Payment request not found.', 404);
    const user = await transaction(pointer.user_id, async (connection) => {
      const [[payment]] = await connection.query(
        'SELECT status,plan_length FROM payment_requests WHERE id=? AND user_id=? FOR UPDATE',
        [req.params.id, pointer.user_id]
      );
      if (!payment) throw new PlannerError('Payment request not found.', 404);
      if (payment.status === status) return null;
      if (payment.status !== 'pending')
        throw new PlannerError('This request has already been handled.', 409);
      let approved = null;
      if (status === 'approved') {
        const [[member]] = await connection.query(
          'SELECT id,name,email,role,plan_expires_at FROM users WHERE id=?',
          [pointer.user_id]
        );
        if (!member) throw new PlannerError('Account not found.', 404);
        const end = extendedPlanExpiry(member.plan_expires_at, payment.plan_length, now());
        if (member.role !== 'admin') {
          await connection.query(
            "UPDATE users SET payment_status='paid',plan_expires_at=? WHERE id=?",
            [sqlUtc(end), member.id]
          );
        }
        approved = member;
      }
      await connection.query(
        'UPDATE payment_requests SET status=?,handled_at=UTC_TIMESTAMP(),handled_by=? WHERE id=? AND user_id=?',
        [status, req.user.id, req.params.id, pointer.user_id]
      );
      return approved;
    });
    if (user && env.SMTP_HOST && env.SMTP_FROM) {
      try {
        await mail(
          user.email,
          bilingualMail({
            subject: 'Yawmeh Pro approved / تأكّدت ترقية يومِه',
            en: 'Your payment was approved. You can use Yawmeh Pro now.',
            ar: 'تأكّدت دفعتك. فيك تستخدم يومِه Pro هلّق.',
            origin: env.APP_ORIGIN,
          }),
          env
        );
      } catch {
        console.warn('Pro approval email delivery failed.');
      }
    }
    res.json({ status });
  });
  app.patch('/api/admin/users/:id/plan', enabled, async (req, res) => {
    const { action } = ownerPlanSchema.parse(req.body);
    const id = req.params.id;
    const result = await transaction(id, async (connection) => {
      const [[member]] = await connection.query(
        "SELECT plan_expires_at FROM users WHERE id=? AND role='user'",
        [id]
      );
      if (!member) throw new PlannerError('Account not found.', 404);
      const end =
        action === 'free' ? null : extendedPlanExpiry(member.plan_expires_at, action, now());
      await connection.query('UPDATE users SET payment_status=?,plan_expires_at=? WHERE id=?', [
        end ? 'paid' : 'unpaid',
        end ? sqlUtc(end) : null,
        id,
      ]);
      return { plan: end ? 'pro' : 'free', planExpiresAt: end?.toISOString() ?? null };
    });
    res.json(result);
  });
}
