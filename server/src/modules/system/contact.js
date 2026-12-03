import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { OWNER_EMAIL } from '../../../../shared/account-access.js';
import { contactTopics, helpTopics, contactPages } from '../../../../shared/contact.js';
import { requireAdmin } from '../auth/auth.js';
import { bilingualMail, deliverLaunchMail } from '../reminders/launch-mail.js';

const topicType = "ENUM('help','project','other','bug','question','idea')";
const addedColumns = {
  user_id: 'INT NULL',
  page: 'VARCHAR(20) NULL',
  app_build: 'CHAR(10) NULL',
  lang: 'CHAR(2) NULL',
  reply: 'VARCHAR(1000) NULL',
  replied_at: 'TIMESTAMP NULL',
  received_at: 'TIMESTAMP NULL',
};
const relation =
  'CONSTRAINT contact_messages_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE';

export const contactMessagesSQL = `
  CREATE TABLE IF NOT EXISTS contact_messages (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(254) NOT NULL,
    topic ${topicType} NOT NULL,
    message VARCHAR(1000) NOT NULL,
    handled BOOLEAN NOT NULL DEFAULT FALSE,
    ${Object.entries(addedColumns)
      .map(([name, type]) => name + ' ' + type)
      .join(',\n    ')},
    ${relation}
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
`;

export async function migrateContactMessages(db) {
  await db.query(contactMessagesSQL);
  const [columns] = await db.query(
    "SELECT COLUMN_NAME AS name, COLUMN_TYPE AS type FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='contact_messages'"
  );
  const known = new Map(columns.map(({ name, type }) => [name, type]));
  const changes = Object.entries(addedColumns)
    .filter(([name]) => !known.has(name))
    .map(([name, type]) => 'ADD COLUMN ' + name + ' ' + type);
  if (known.get('topic') !== topicType.toLowerCase())
    changes.push('MODIFY topic ' + topicType + ' NOT NULL');
  const [references] = await db.query(
    "SELECT CONSTRAINT_NAME FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='contact_messages' AND CONSTRAINT_NAME='contact_messages_user'"
  );
  if (!references.length) changes.push('ADD ' + relation);
  if (changes.length) await db.query('ALTER TABLE contact_messages ' + changes.join(', '));
}

const messageFields = {
  message: z.string().trim().min(1).max(1000),
  website: z.literal('').optional(),
};

const publicSubmission = z.strictObject({
  ...messageFields,
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().max(254).pipe(z.email()),
  topic: z.enum(contactTopics),
});

const workspaceSubmission = z.strictObject({
  ...messageFields,
  workspace: z.literal(true),
  topic: z.enum(helpTopics),
  context: z
    .strictObject({
      page: z.enum(contactPages),
      appBuild: z.iso.date(),
      lang: z.enum(['en', 'ar']),
    })
    .optional(),
});

const inboxUpdate = z.strictObject({
  handled: z.boolean().optional(),
  received: z.literal(true).optional(),
  reply: z.string().trim().min(1).max(1000).optional(),
});

export function mountPublicContact(
  app,
  { auth, db, env = process.env, deliver = deliverLaunchMail }
) {
  const options = {
    windowMs: 60 * 60 * 1000,
    limit: 3,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { code: 'contact_rate_limit' },
  };
  const publicLimit = rateLimit(options);
  const workspaceLimit = rateLimit({ ...options, keyGenerator: (req) => String(req.user.id) });

  async function save(req, res) {
    const submission = req.user ? workspaceSubmission : publicSubmission;
    const parsed = submission.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ code: 'contact_invalid' });
    const { topic, message, context } = parsed.data;
    const { name, email } = req.user || parsed.data;
    try {
      if (req.user) {
        await db.execute(
          'INSERT INTO contact_messages (name,email,topic,message,user_id,page,app_build,lang) VALUES (?,?,?,?,?,?,?,?)',
          [
            name,
            email,
            topic,
            message,
            req.user.id,
            context?.page ?? null,
            context?.appBuild ?? null,
            context?.lang ?? null,
          ]
        );
      } else {
        await db.execute(
          'INSERT INTO contact_messages (name,email,topic,message) VALUES (?,?,?,?)',
          [name, email, topic, message]
        );
      }
    } catch {
      console.warn('[contact] message storage failed');
      return res.status(503).json({ code: 'contact_unavailable' });
    }
    if (env.SMTP_HOST && env.SMTP_FROM) {
      try {
        const origin = env.APP_ORIGIN || 'https://yawmeh.me';
        const sent = await deliver(
          env.OWNER_EMAIL || env.ADMIN_EMAIL || OWNER_EMAIL,
          bilingualMail({
            subject: 'New Yawmeh contact message / رسالة جديدة ليومِه',
            en: 'A new message is waiting in the owner Messages inbox.',
            ar: 'في رسالة جديدة ناطرتك بصندوق الرسائل.',
            origin,
            link: new URL('/#view=messages', origin).href,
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

  app.post('/api/contact', express.json({ limit: '8kb', inflate: false }), (req, res, next) => {
    if (req.body?.workspace === true) {
      return auth.authenticate(req, res, () =>
        workspaceLimit(req, res, () => save(req, res).catch(next))
      );
    }
    return publicLimit(req, res, () => save(req, res).catch(next));
  });
}

export function mountContactInbox(app, db) {
  app.get('/api/contact/mine', async (req, res) => {
    const [messages] = await db.execute(
      'SELECT id,created_at,topic,message,received_at,reply,replied_at FROM contact_messages WHERE user_id=? ORDER BY created_at DESC,id DESC',
      [req.user.id]
    );
    res.json({ messages });
  });

  app.get('/api/admin/contact-messages/count', requireAdmin, async (_req, res) => {
    const [[row]] = await db.query(
      'SELECT COUNT(*) AS count FROM contact_messages WHERE handled=FALSE'
    );
    res.json({ count: Number(row.count) });
  });
  app.get('/api/admin/contact-messages', requireAdmin, async (_req, res) => {
    const [messages] = await db.query(
      'SELECT id,created_at,name,email,topic,message,handled,user_id,page,app_build,lang,reply,replied_at,received_at FROM contact_messages ORDER BY created_at DESC,id DESC'
    );
    res.json({ messages });
  });
  app.patch('/api/admin/contact-messages/:id', requireAdmin, async (req, res) => {
    const parsed = inboxUpdate.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ code: 'contact_invalid' });
    const { handled, received, reply } = parsed.data;
    const updates = [];
    const args = [];
    if (handled !== undefined || (!received && reply === undefined)) {
      updates.push('handled=?');
      args.push(handled ?? true);
    }
    if (received || handled || reply)
      updates.push('received_at=COALESCE(received_at,CURRENT_TIMESTAMP)');
    if (reply !== undefined) {
      updates.push('reply=?', 'replied_at=CURRENT_TIMESTAMP');
      args.push(reply);
    }
    const [result] = await db.execute(
      'UPDATE contact_messages SET ' + updates.join(',') + ' WHERE id=?',
      [...args, req.params.id]
    );
    if (!result.affectedRows) return res.status(404).json({ code: 'contact_not_found' });
    res.json({ ok: true });
  });
}
