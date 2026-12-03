import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Circle } from 'lucide-react';
import { friendlyTimestamp } from '../../lib/friendly-date.js';
import { pageText, topicText } from '../help/contact-text.js';
import '../help/workspace-contact.css';

export function ContactInbox({ api, language, onCount }) {
  const t = (en, ar) => (language === 'ar' ? ar : en);
  const [messages, setMessages] = useState(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [filter, setFilter] = useState('new');
  const [selected, setSelected] = useState(null);
  const heading = useRef(null);

  async function refresh() {
    setError('');
    try {
      const { messages: rows } = await api('/admin/contact-messages');
      setMessages(rows);
      onCount(rows.filter((row) => !row.handled).length);
    } catch {
      setError('load');
    }
  }

  useEffect(() => {
    void refresh();
  }, []);
  useEffect(() => {
    if (selected !== null) heading.current?.focus();
  }, [selected]);

  async function update(row, changes) {
    setError('');
    setPending(true);
    try {
      await api('/admin/contact-messages/' + row.id, 'PATCH', changes);
      const now = new Date().toISOString();
      const updated = messages.map((message) =>
        message.id !== row.id
          ? message
          : {
              ...message,
              ...(changes.handled !== undefined && { handled: changes.handled }),
              ...(changes.reply && { reply: changes.reply, replied_at: now }),
              received_at: message.received_at || now,
            }
      );
      setMessages(updated);
      onCount(updated.filter((message) => !message.handled).length);
    } catch {
      setError('save');
    } finally {
      setPending(false);
    }
  }

  const filters = [
    ['new', t('New', 'جديدة')],
    ['all', t('All', 'الكلّ')],
    ['handled', t('Handled', 'معالَجة')],
  ];
  const visible = messages?.filter(
    (row) => filter === 'all' || Boolean(row.handled) === (filter === 'handled')
  );
  const detail = messages?.find((row) => row.id === selected);

  return (
    <section
      className={'workspace-contact owner-contact-inbox' + (detail ? ' has-detail' : '')}
      aria-label={t('Messages', 'الرسائل')}
    >
      {error && (
        <p role="alert">
          {error === 'load'
            ? t('Couldn’t load messages.', 'ما قدرنا نحمّل الرسائل.')
            : t('Couldn’t update this message.', 'ما قدرنا نحدّث هالرسالة.')}
        </p>
      )}
      <div className="owner-inbox-layout">
        <section className="card owner-inbox-list" aria-labelledby="inbox-list-title">
          <div className="help-card-heading">
            <h2 id="inbox-list-title">{t('Inbox', 'صندوق الرسائل')}</h2>
            <button className="secondary" type="button" disabled={pending} onClick={refresh}>
              {t('Refresh', 'حدّث')}
            </button>
          </div>
          <div
            className="help-actions"
            role="group"
            aria-label={t('Filter messages', 'فلتر الرسائل')}
          >
            {filters.map(([key, title]) => (
              <button
                type="button"
                className="secondary"
                aria-pressed={key === filter}
                key={key}
                onClick={() => {
                  setFilter(key);
                  setSelected(null);
                }}
              >
                {title}
              </button>
            ))}
          </div>
          {messages === null && !error && (
            <p role="status">{t('Loading messages…', 'عم نحمّل الرسائل…')}</p>
          )}
          {visible?.length === 0 && <p>{t('No messages here yet.', 'بعد ما في رسائل هون.')}</p>}
          <ul>
            {visible?.map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  className="owner-message-row"
                  aria-pressed={row.id === selected}
                  disabled={pending}
                  onClick={() => {
                    setSelected(row.id);
                    if (!row.received_at) void update(row, { received: true });
                  }}
                >
                  <span className="help-card-heading">
                    <strong>
                      <bdi>{row.name}</bdi>
                    </strong>
                    <time dateTime={row.created_at}>
                      {friendlyTimestamp(row.created_at, language)}
                    </time>
                  </span>
                  <span className="owner-message-preview" dir="auto">
                    {row.message}
                  </span>
                  <span className="help-card-heading">
                    <span className="contact-topic-tag" data-topic={row.topic}>
                      {t(...topicText[row.topic])}
                    </span>
                    {!row.received_at && (
                      <span className="owner-unread">
                        <Circle size={10} fill="currentColor" aria-hidden="true" />{' '}
                        {t('Unread', 'بعدها ما انقرت')}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section
          className="card owner-inbox-detail"
          aria-label={t('Message details', 'تفاصيل الرسالة')}
        >
          {!detail ? (
            <p>{t('Select a message to read it.', 'اختار رسالة لتقراها.')}</p>
          ) : (
            <div key={detail.id}>
              <button
                className="secondary owner-inbox-back"
                type="button"
                onClick={() => setSelected(null)}
              >
                {t('Back to messages', 'ارجع عالرسائل')}
              </button>
              <h2 ref={heading} tabIndex={-1}>
                <bdi>{detail.name}</bdi>
              </h2>
              <div className="help-actions owner-message-meta">
                <bdi>{detail.email}</bdi>
                <time dateTime={detail.created_at}>
                  {friendlyTimestamp(detail.created_at, language)}
                </time>
              </div>
              <div className="help-actions owner-message-meta">
                <span className="contact-topic-tag" data-topic={detail.topic}>
                  {t(...topicText[detail.topic])}
                </span>
                <span className="badge">
                  {detail.user_id
                    ? t('Signed in', 'مسجّل دخول')
                    : t('Public form', 'من صفحة التواصل')}
                </span>
                {detail.page && (
                  <span className="badge">
                    {t('Page', 'الصفحة')} · {t(...pageText[detail.page])}
                  </span>
                )}
                {detail.app_build && (
                  <span className="badge">
                    {t('App build', 'نسخة التطبيق')} · <bdi>{detail.app_build}</bdi>
                  </span>
                )}
                {detail.lang && (
                  <span className="badge">{detail.lang === 'ar' ? 'العربيّة' : 'English'}</span>
                )}
              </div>
              <p className="owner-message-body" dir="auto">
                {detail.message}
              </p>
              <div className="help-actions">
                <a
                  className="secondary"
                  href={
                    'mailto:' +
                    encodeURIComponent(detail.email).replace('%40', '@') +
                    '?subject=' +
                    encodeURIComponent('Re: ' + t(...topicText[detail.topic]))
                  }
                >
                  {t('Reply by email', 'ردّ بالإيميل')} <ArrowUpRight size={16} aria-hidden="true" />
                </a>
                <button
                  className="secondary"
                  type="button"
                  aria-pressed={Boolean(detail.handled)}
                  disabled={pending}
                  onClick={() => update(detail, { handled: !detail.handled })}
                >
                  {detail.handled
                    ? t('Mark unhandled', 'رجّعها كغير معالَجة')
                    : t('Mark handled', 'علّمها كمعالَجة')}
                </button>
              </div>
              {!!detail.user_id && (
                <form
                  className="help-message-form owner-reply-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const reply = new FormData(event.currentTarget).get('reply');
                    if (reply.trim()) void update(detail, { reply });
                  }}
                >
                  <label className="field">
                    <span>{t('Reply in Yawmeh', 'ردّ بيومِه')}</span>
                    <textarea
                      name="reply"
                      rows={3}
                      maxLength={1000}
                      required
                      dir="auto"
                      defaultValue={detail.reply || ''}
                    />
                  </label>
                  <button type="submit" className="primary" disabled={pending}>
                    {t('Save reply', 'احفظ الردّ')}
                  </button>
                  {detail.replied_at && (
                    <p role="status">
                      {t('Reply saved', 'انحفظ الردّ')} ·{' '}
                      {friendlyTimestamp(detail.replied_at, language)}
                    </p>
                  )}
                </form>
              )}
            </div>
          )}
        </section>
      </div>
    </section>
  );
}
