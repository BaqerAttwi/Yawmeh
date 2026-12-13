import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, Code2, Mail, MessageCircle, Search } from 'lucide-react';
import { helpTopics } from '../../../../shared/contact.js';
import {
  canUseWorkspaceGuide,
  normalizeGuideText,
  workspaceGuides,
} from '../demo/workspace-guides.js';
import { friendlyDate, friendlyTimestamp } from '../../lib/friendly-date.js';
import { ContactSendActions } from './ContactSendActions.jsx';
import {
  contactEmail,
  contactMessageLimit,
  helpPrompts,
  pageText,
  portfolioUrl,
  topicText,
  whatsAppContact,
} from './contact-text.js';
import './workspace-contact.css';

function HelpGuides({ language, t, user, onGuide, onAsk }) {
  const [query, setQuery] = useState('');
  const ar = language === 'ar';
  const normalized = normalizeGuideText(query);
  const guides = workspaceGuides.filter((guide) => canUseWorkspaceGuide(guide, user));
  const quick = ['today', 'offline', 'account', 'security']
    .map((id) => guides.find((guide) => guide.id === id))
    .filter(Boolean)
    .slice(0, 3);
  const results = normalized
    ? guides.filter(
        (guide) =>
          guide.match.test(normalized) ||
          guide.title.some((title) => normalizeGuideText(title).includes(normalized))
      )
    : quick;

  return (
    <section className="card help-guides" aria-labelledby="help-guides-title">
      <h2 id="help-guides-title">{t('Find an answer first', 'فتّش عالجواب أوّل شي')}</h2>
      <label className="field">
        <span>{t('Search guides', 'فتّش بالأدلّة')}</span>
        <span className="help-search">
          <Search size={18} aria-hidden="true" />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
        </span>
      </label>
      <div className="help-actions help-guide-actions">
        {results.map((guide) => (
          <button
            className="secondary"
            type="button"
            key={guide.id}
            onClick={() => onGuide('guide:' + guide.id)}
          >
            {guide.title[ar ? 1 : 0]}
          </button>
        ))}
        {normalized && !results.length && (
          <span role="status">{t('No guides match your search.', 'ما في دليل مطابق للبحث.')}</span>
        )}
      </div>
      <button className="primary help-ask" type="button" onClick={onAsk}>
        {t('Ask Yawmeh', 'اسأل يومِه')}
      </button>
    </section>
  );
}

export function HelpContact({ api, language, user, current, previousPage, onAsk, onGuide }) {
  const t = (en, ar) => (language === 'ar' ? ar : en);
  const [topic, setTopic] = useState('bug');
  const [message, setMessage] = useState('');
  const [include, setInclude] = useState(true);
  const [status, setStatus] = useState('idle');
  const [messages, setMessages] = useState(null);
  const [listError, setListError] = useState(false);
  const formHeading = useRef(null);
  const build = import.meta.env.VITE_APP_BUILD_DATE;

  async function refresh() {
    try {
      setMessages((await api('/contact/mine')).messages);
      setListError(false);
    } catch {
      setListError(true);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);

  async function send(event) {
    event.preventDefault();
    if (status === 'sending') return;
    const { message: submittedMessage, website } = Object.fromEntries(
      new FormData(event.currentTarget)
    );
    setStatus('sending');
    try {
      await api('/contact', 'POST', {
        workspace: true,
        topic,
        message: submittedMessage,
        website,
        ...(include && { context: { page: previousPage, appBuild: build, lang: language } }),
      });
      setStatus('sent');
      void refresh();
    } catch (error) {
      setStatus(error.status === 429 ? 'limited' : 'error');
    }
  }

  const whatsapp = whatsAppContact(t('Hi, I need help with Yawmeh.', 'مرحبا، بدّي مساعدة بيومِه.'));
  return (
    <div className="workspace-contact">
      <HelpGuides language={language} t={t} user={user} onGuide={onGuide} onAsk={onAsk} />
      <div className="help-details">
        <section className="card help-message-card" aria-labelledby="help-message-title">
          <h2 ref={formHeading} id="help-message-title" tabIndex={-1}>
            {t('Message the team', 'ابعت رسالة للفريق')}
          </h2>
          <div role="status">
            {status === 'sent' && (
              <div className="help-sent">
                <span>
                  <Check size={24} aria-hidden="true" />
                </span>
                <p>
                  {t(
                    'Thanks, we’ll reply by email within 2 days.',
                    'شكرًا، منردّ عليك بالإيميل خلال يومين.'
                  )}
                </p>
                <button
                  className="secondary"
                  type="button"
                  onClick={() => {
                    setStatus('idle');
                    setTopic('bug');
                    setMessage('');
                    setInclude(true);
                    formHeading.current?.focus();
                  }}
                >
                  {t('Write another', 'اكتب رسالة تانية')}
                </button>
              </div>
            )}
          </div>
          {status !== 'sent' && (
            <form className="help-message-form" onSubmit={send}>
              <p className="help-account">
                {t('Sending as', 'عم تبعت باسم')} <bdi>{user.name}</bdi> · <bdi>{user.email}</bdi>
              </p>
              <fieldset>
                <legend>{t('What do you need?', 'شو بدّك؟')}</legend>
                <div className="help-actions help-topic-chips">
                  {helpTopics.map((option) => (
                    <label key={option}>
                      <input
                        type="radio"
                        name="topic"
                        value={option}
                        checked={topic === option}
                        onChange={() => setTopic(option)}
                      />
                      <span>{t(...topicText[option])}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="field">
                <span>{t('Message', 'الرسالة')}</span>
                <textarea
                  name="message"
                  rows={4}
                  maxLength={contactMessageLimit}
                  required
                  dir="auto"
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder={t(...helpPrompts[topic])}
                />
              </label>
              <label className="help-checkbox">
                <input
                  type="checkbox"
                  checked={include}
                  onChange={(event) => setInclude(event.target.checked)}
                />
                <span>
                  {t(
                    'Include the page I was on and the app version',
                    'ضمّن الصفحة اللي كنت عليها ونسخة التطبيق'
                  )}
                </span>
              </label>
              <p className="help-context">
                {include && (
                  <>
                    {t(...pageText[previousPage])} ·{' '}
                    <time dateTime={build}>
                      {friendlyDate(build, current, language, { relative: false })}
                    </time>{' '}
                    · {t('English', 'العربيّة')}
                  </>
                )}
              </p>
              <div hidden>
                <input name="website" autoComplete="off" tabIndex={-1} />
              </div>
              {['error', 'limited'].includes(status) && (
                <p role="alert">
                  {status === 'limited'
                    ? t('Too many messages. Try again later.', 'بعتّ رسائل كتير. جرّب بعدين.')
                    : t(
                        'Couldn’t send your message. Try again.',
                        'ما قدرنا نبعت رسالتك. جرّب من جديد.'
                      )}
                </p>
              )}
              <ContactSendActions
                t={t}
                topic={t(...topicText[topic])}
                name={user.name}
                message={message}
                sending={status === 'sending'}
              />
            </form>
          )}
        </section>
        <div className="help-side">
          <section className="card" aria-labelledby="help-history-title">
            <div className="help-card-heading">
              <h2 id="help-history-title">{t('Your messages', 'رسائلك')}</h2>
              <button type="button" className="secondary" onClick={refresh}>
                {t('Refresh', 'حدّث')}
              </button>
            </div>
            {listError ? (
              <p role="alert">{t('Couldn’t load your messages.', 'ما قدرنا نحمّل رسائلك.')}</p>
            ) : messages === null ? (
              <p role="status">{t('Loading messages…', 'عم نحمّل الرسائل…')}</p>
            ) : messages.length === 0 ? (
              <p>{t('No messages yet.', 'بعد ما في رسائل.')}</p>
            ) : null}
            {!!messages?.length && (
              <ul className="help-message-history">
                {messages.map((row) => (
                  <li key={row.id}>
                    <div className="help-card-heading">
                      <strong>{t(...topicText[row.topic])}</strong>
                      <span className="badge">
                        {row.reply
                          ? t('Replied', 'في ردّ')
                          : row.received_at
                            ? t('Received', 'وصلت للفريق')
                            : t('Sent', 'انبعتت')}
                      </span>
                    </div>
                    <time dateTime={row.created_at}>
                      {friendlyTimestamp(row.created_at, language)}
                    </time>
                    <p dir="auto">{row.message}</p>
                    {row.reply && (
                      <div className="help-reply">
                        <strong>{t('Yawmeh team', 'فريق يومِه')}</strong>
                        <p dir="auto">{row.reply}</p>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <div className="help-contact-tiles">
            {whatsapp && (
              <a className="card help-whatsapp" href={whatsapp.href}>
                <MessageCircle size={20} aria-hidden="true" />
                <strong>{t('WhatsApp', 'واتساب')}</strong>
                <bdi dir="ltr">{whatsapp.label}</bdi>
                <ArrowUpRight size={16} aria-hidden="true" />
              </a>
            )}
            <a className="card" href={'mailto:' + contactEmail + '?subject=Yawmeh%20help'}>
              <Mail size={20} aria-hidden="true" />
              <strong>{t('Email', 'إيميل')}</strong>
              <bdi dir="ltr">{contactEmail}</bdi>
              <ArrowUpRight size={16} aria-hidden="true" />
            </a>
            <a className="card" href={portfolioUrl} target="_blank" rel="noopener noreferrer">
              <Code2 size={20} aria-hidden="true" />
              <strong>{t('See my portfolio', 'شوف أعمالي')}</strong>
              <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
