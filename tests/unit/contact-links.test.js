import assert from 'node:assert/strict';
import test from 'node:test';
import { contactMessageLinks } from '../../client/src/features/help/contact-text.js';

test('contact handoff links omit unconfigured WhatsApp and encode email subjects and bodies', () => {
  const details = { topic: 'موقع أو تطبيق', name: '', message: 'مرحبا & أهلا؟\n#١' };
  const { whatsapp, email } = contactMessageLinks(details, '');
  assert.equal(whatsapp, null);
  const url = new URL(email);
  assert.equal(url.pathname, 'baqer.atwi@gmail.com');
  assert.deepEqual(
    [...url.searchParams],
    [
      ['subject', 'Yawmeh – موقع أو تطبيق'],
      ['body', details.message],
    ]
  );
});

test('contact handoffs cap text without breaking a Unicode character at the limit', () => {
  const topic = 'Website or app';
  const name = 'Rami';
  const prefix = `[${topic}] ${name}: `;
  const message = 'س'.repeat(999 - prefix.length) + '😀' + 'س'.repeat(100);
  const { whatsapp, email } = contactMessageLinks({ topic, name, message }, '96112345678');
  const whatsAppText = new URL(whatsapp.href).searchParams.get('text');
  assert.equal(whatsAppText, prefix + 'س'.repeat(999 - prefix.length));
  assert.equal(new URL(email).searchParams.get('body'), message.slice(0, 1000));
});
