import { createHash } from 'node:crypto';
import rateLimit from 'express-rate-limit';

export function emailLimiter({
  windowMs,
  limit,
  error,
  handler,
  getEmail = (req) => req.body?.email,
}) {
  const emailKey = (req) => {
    const email = getEmail(req);
    return typeof email === 'string' ? email.trim().toLowerCase() : '';
  };
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (req) => !emailKey(req),
    keyGenerator: (req) => createHash('sha256').update(emailKey(req)).digest('hex'),
    message: { error },
    ...(handler && { handler }),
  });
}
