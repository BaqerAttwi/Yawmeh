import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import {
  clientErrorMessages,
  clientErrorComponents,
  clientErrorRoutes,
  clientErrorVersion,
  clientErrorFrame,
} from '../../../../shared/client-error-report.js';

const report = z.strictObject({
  message: z.enum(clientErrorMessages),
  stack: z.array(z.string().regex(clientErrorFrame)).max(5),
  component: z.enum(clientErrorComponents),
  route: z.enum(clientErrorRoutes),
  version: z.string().regex(clientErrorVersion),
});

export function mountClientErrors(app, { alertOwner = () => {} } = {}) {
  app.post(
    '/api/client-errors',
    rateLimit({ windowMs: 60000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false }),
    express.json({ limit: 2048, inflate: false }),
    (req, res) => {
      const parsed = report.safeParse(req.body);
      if (!parsed.success) return res.status(400).end();
      console.warn('[client-error] ' + JSON.stringify(parsed.data));
      const { message, component, route, version } = parsed.data;
      void alertOwner({ kind: 'client_error', code: `${message} / ${component}`, route, version });
      res.status(204).end();
    }
  );
}
