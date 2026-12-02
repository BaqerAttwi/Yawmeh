import React, { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { friendlyTimestamp } from '../../lib/friendly-date.js';
import { contactTopicLabels } from '../auth/ContactPage.jsx';

export function ContactInbox({ api, language }) {
  const ar = language === 'ar';
  const t = (en, ara) => (ar ? ara : en);
  const [messages, setMessages] = useState(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(null);

  async function refresh() {
    setError('');
    try {
      const result = await api('/admin/contact-messages');
      setMessages(result.messages);
    } catch {
      setError('load');
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function markHandled(id) {
    setError('');
    setPending(id);
    try {
      await api('/admin/contact-messages/' + id, 'PATCH', {});
      setMessages((rows) => rows.map((row) => (row.id === id ? { ...row, handled: true } : row)));
    } catch {
      setError('save');
    } finally {
      setPending(null);
    }
  }

  return (
    <section className="card contact-inbox" aria-labelledby="contact-inbox-heading">
      <div className="card-heading">
        <h2 id="contact-inbox-heading">{t('Messages', 'الرسائل')}</h2>
        <button type="button" className="secondary" disabled={pending !== null} onClick={refresh}>
          {t('Refresh messages', 'حدّث الرسائل')}
        </button>
      </div>
      {error && (
        <p role="alert">
          {error === 'load'
            ? t('Couldn’t load messages. Try refreshing.', 'ما قدرنا نحمّل الرسائل. جرّب تحدّثها.')
            : t(
                'Couldn’t mark the message handled. Try again.',
                'ما قدرنا نعلّم الرسالة كمعالَجة. جرّب من جديد.'
              )}
        </p>
      )}
      {!messages && !error && <p role="status">{t('Loading messages…', 'عم نحمّل الرسائل…')}</p>}
      {messages?.length === 0 && <p>{t('No messages yet.', 'بعد ما في رسائل.')}</p>}
      {!!messages?.length && (
        <ul>
          {messages.map((row) => (
            <li key={row.id}>
              <strong>
                <bdi>{row.name}</bdi>
              </strong>
              <p className="contact-inbox-meta">
                <a href={'mailto:' + row.email}>
                  <bdi>{row.email}</bdi>
                </a>
                <span>{t(...contactTopicLabels[row.topic])}</span>
                <time dateTime={row.created_at}>{friendlyTimestamp(row.created_at, language)}</time>
              </p>
              <p className="contact-inbox-message" dir="auto">
                {row.message}
              </p>
              {row.handled ? (
                <span className="badge">
                  <Check size={16} aria-hidden="true" /> {t('Handled', 'معالَجة')}
                </span>
              ) : (
                <button
                  type="button"
                  className="secondary"
                  disabled={pending !== null}
                  onClick={() => markHandled(row.id)}
                >
                  {t('Mark handled', 'علّمها كمعالَجة')}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
