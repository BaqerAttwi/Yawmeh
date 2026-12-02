import assert from 'node:assert/strict';
import test from 'node:test';
import { checkReceipt } from '../../server/scripts/check-receipt.js';

const env = {
  COMPANION_AI_ENABLED: 'true',
  COMPANION_AI_MODEL: 'gemini-3.5-flash-lite',
  GEMINI_API_KEY: 'test-key-only',
};

test('receipt check sends the synthetic JPEG through the production scanner', async () => {
  let sent;
  const result = await checkReceipt({
    env,
    fetchAI: async (url, request) => {
      sent = {
        url,
        image: JSON.parse(request.body).contents[0].parts[0].inlineData,
      };
      return Response.json({
        candidates: [
          {
            finishReason: 'STOP',
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    merchant: 'Sample Market',
                    amount: 12.6,
                    currency: 'USD',
                    tax: 0.6,
                  }),
                },
              ],
            },
          },
        ],
      });
    },
  });
  assert.equal(new URL(sent.url).pathname, '/v1beta/models/gemini-3.5-flash-lite:generateContent');
  assert.equal(sent.image.mimeType, 'image/jpeg');
  const photo = Buffer.from(sent.image.data, 'base64');
  assert.deepEqual([...photo.subarray(0, 3)], [255, 216, 255]);
  assert.deepEqual([...photo.subarray(-2)], [255, 217]);
  assert.deepEqual(result, {
    code: 'ok',
    status: 200,
    model: env.COMPANION_AI_MODEL,
    ms: result.ms,
  });
  assert.ok(Number.isInteger(result.ms) && result.ms >= 0);
});

test('receipt check reports provider status and config errors without printing provider details', async () => {
  const rejected = await checkReceipt({
    env,
    fetchAI: async () =>
      Response.json(
        { error: { status: 'RESOURCE_EXHAUSTED', message: 'internal provider detail' } },
        { status: 429 }
      ),
  });
  assert.deepEqual(rejected, {
    code: 'provider_quota',
    status: 429,
    model: env.COMPANION_AI_MODEL,
    ms: rejected.ms,
  });
  const missing = await checkReceipt({
    env: { ...env, GEMINI_API_KEY: '' },
    fetchAI: () => assert.fail('Missing configuration must never call Gemini'),
  });
  assert.equal(missing.code, 'missing_key');
  assert.equal(missing.status, 503);
});
