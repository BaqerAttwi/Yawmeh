import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { OWNER_EMAIL } from '../../../../shared/account-access.js';
import { contactTopics } from '../../../../shared/contact.js';
import { requireAdmin } from '../auth/auth.js';
import { bilingualMail, deliverLaunchMail } from '../reminders/launch-mail.js';

export const contactMessagesSQL = `
  CREATE TABLE IF NOT EXISTS contact_messages (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(254) NOT NULL,
    topic ENUM('help','project','other') NOT NULL,
    message VARCHAR(1000) NOT NULL,
    handled BOOLEAN NOT NULL DEFAULT FALSE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
`;

const submission = z.strictObject({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().max(254).pipe(z.email()),
  topic: z.enum(contactTopics),
  message: z.string().trim().min(1).max(1000),
  website: z.literal('').optional(),
});

export function mountPublicContact(app, { db, env = process.env, deliver = deliverLaunchMail }) {
  const limit = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 3,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { code: 'contact_rate_limit' },
  });
  app.post(
    '/api/contact',
    limit,
    express.json({ limit: '8kb', inflate: false }),
    async (req, res) => {
      const parsed = submission.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ code: 'contact_invalid' });
      const { name, email, topic, message } = parsed.data;
      try {
        await db.execute(
          'INSERT INTO contact_messages (name,email,topic,message) VALUES (?,?,?,?)',
          [name, email, topic, message]
        );
      } catch {
        console.warn('[contact] message storage failed');
        return res.status(503).json({ code: 'contact_unavailable' });
      }
      if (env.SMTP_HOST && env.SMTP_FROM) {
        try {
          const sent = await deliver(
            env.OWNER_EMAIL || env.ADMIN_EMAIL || OWNER_EMAIL,
            bilingualMail({
              subject: 'New Yawmeh contact message / رسالة جديدة ليومِه',
              en: 'A visitor sent a message. Open Messages in Users & access to read and reply.',
              ar: 'في زائر بعت رسالة. افتح الرسائل بصفحة المستخدمين والصلاحيات لتقراها وتردّ.',
              origin: env.APP_ORIGIN || 'https://yawmeh.me',
              link: new URL('/#view=users', env.APP_ORIGIN || 'https://yawmeh.me').href,
            }),
            env
          );
          if (!sent) console.warn('[contact] owner notification not accepted');
        } catch {
          console.warn('[contact] owner notification failed');
        }
      }
      res.status(201).json({ ok: true });
    }
  );
}

export function mountContactInbox(app, db) {
  app.get('/api/admin/contact-messages', requireAdmin, async (_req, res) => {
    const [messages] = await db.query(
      'SELECT id,created_at,name,email,topic,message,handled FROM contact_messages ORDER BY created_at DESC,id DESC'
    );
    res.json({ messages });
  });
  app.patch('/api/admin/contact-messages/:id', requireAdmin, async (req, res) => {
    const [result] = await db.execute('UPDATE contact_messages SET handled=TRUE WHERE id=?', [
      req.params.id,
    ]);
    if (!result.affectedRows) return res.status(404).json({ code: 'contact_not_found' });
    res.json({ ok: true });
  });
}
