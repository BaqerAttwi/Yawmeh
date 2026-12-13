import express from 'express';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import dotenv from 'dotenv';
import {
  companionAIReason,
  companionAIModel,
  companionAILimits,
  companionAITimeout,
} from '../src/modules/ai/companion.js';
import { mountReceiptScan } from '../src/modules/ai/receipt.js';

export async function checkReceipt({ env = process.env, fetchAI = fetch } = {}) {
  const started = performance.now();
  let model = '-';
  let providerStatus;
  let server;
  const result = (code, status) => ({
    code,
    status: providerStatus ?? status,
    model,
    ms: Math.round(performance.now() - started),
  });

  try {
    try {
      model = companionAIModel(env);
    } catch {
      return result('model_unavailable', 503);
    }
    const reason = companionAIReason(env);
    if (reason) return result(reason, 503);
    const image = await readFile(
      new URL('../../tests/fixtures/sample-receipt.jpg', import.meta.url),
      'base64'
    );

    // Exercise the production scanner on loopback with a synthetic account and no database.
    const app = express();
    app.use((req, _res, next) => {
      req.user = { id: 0, role: 'admin', permissions: ['money'] };
      next();
    });
    mountReceiptScan(app, {
      env,
      fetchAI: async (...args) => {
        const response = await fetchAI(...args);
        providerStatus = response.status;
        return response;
      },
      usage: { reserve: async () => true, refundReceipt: async () => {} },
      limiter: (_req, _res, next) => next(),
      limits: companionAILimits(env),
      getModel: () => model,
      timeoutMs: companionAITimeout(env),
      emitDiagnostic: () => {},
    });
    server = createServer(app);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const response = await fetch(
      `http://127.0.0.1:${server.address().port}/api/companion/receipt`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image }),
        signal: AbortSignal.timeout(companionAITimeout(env) + 2000),
      }
    );
    const body = await response.json();
    return result(response.ok ? 'ok' : body.code || 'check_failed', response.status);
  } catch {
    return result('check_failed', '-');
  } finally {
    if (server?.listening) {
      const closed = once(server, 'close');
      server.close();
      server.closeAllConnections();
      await closed;
    }
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  dotenv.config({ quiet: true });
  const { code, status, model, ms } = await checkReceipt();
  console.log(`code=${code} status=${status} model=${model} ms=${ms}`);
  if (code !== 'ok') process.exitCode = 1;
}
