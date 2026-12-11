import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, Code2, Mail, MessageCircle } from 'lucide-react';
import { contactTopics } from '../../../../shared/contact.js';
import { ContactSendActions } from '../help/ContactSendActions.jsx';
import {
  contactEmail,
  contactMessageLimit,
  publicTopicCopy,
  topicText,
  whatsAppContact,
} from '../help/contact-text.js';
import './contact.css';

export { contactEmail };
const contactTopicLabels = {
  ...topicText,
  project: ['A website or app', 'موقع أو تطبيق'],
};

export function ContactPage({ language, topic, setTopic }) {
  const ar = language === 'ar';
  const t = (en, ara) => (ar ? ara : en);
  const [state, setState] = useState('idle');
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const formCard = useRef(null);
  const whatsapp = whatsAppContact(t('Hi, I need help with Yawmeh.', 'مرحبا، بدي مساعدة بيومِه.'));
  const copy = publicTopicCopy[topic];

  useEffect(() => {
    function selectProject() {
      if (location.hash !== '#project') return;
      setTopic('project');
      formCard.current?.scrollIntoView();
    }
    selectProject();
    window.addEventListener('hashchange', selectProject);
    return () => window.removeEventListener('hashchange', selectProject);
  }, [setTopic]);

  async function send(event) {
    event.preventDefault();
    if (state !== 'idle' || !topic) return;
    const payload = Object.fromEntries(new FormData(event.currentTarget));
    setState('sending');
    setError('');
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (response.ok) {
        setState('sent');
        return;
      }
      setError(response.status === 429 ? 'limit' : response.status === 400 ? 'invalid' : 'retry');
    } catch {
      setError('retry');
    }
    setState('idle');
  }

  const errorCopy = {
    limit: t(
      'Too many messages. Try again later or email me.',
      'بعتّ رسائل كتير. جرّب بعدين أو ابعتلي إيميل.'
    ),
    invalid: t(
      'Check your name, email, topic and message, then try again.',
      'تأكّد من اسمك وإيميلك والموضوع والرسالة، وجرّب من جديد.'
    ),
    retry: t(
      'Couldn’t send your message. Try again or email me.',
      'ما قدرنا نبعت رسالتك. جرّب من جديد أو ابعتلي إيميل.'
    ),
  };

  return (
    <div className="contact-page">
      <div className={'contact-bento' + (whatsapp ? ' has-whatsapp' : '')}>
        <section className="contact-tile contact-intro" aria-labelledby="contact-heading">
          <h1 id="contact-heading">
            <span className="contact-pulse" aria-hidden="true" />
            {t('Contact us', 'تواصل معنا')}
          </h1>
          <div>
            <h2 className="contact-display">{t('How can we help?', 'كيف فينا نساعدك؟')}</h2>
            <p>
              {t(
                'Ask about your account or anything you’re trying to do in Yawmeh.',
                'اسألنا عن حسابك أو عن أي شي عم تجرّب تعمله بيومِه.'
              )}
            </p>
          </div>
          <a className="contact-message-link" href="#contact-form" onClick={() => setTopic('help')}>
            {t('Send a message', 'ابعت رسالة')}
            <ArrowUpRight size={18} aria-hidden="true" />
          </a>
        </section>
        {whatsapp && (
          <a className="contact-tile contact-channel contact-whatsapp" href={whatsapp.href}>
            <span className="contact-tile-icons">
              <MessageCircle size={24} aria-hidden="true" />
              <ArrowUpRight size={18} aria-hidden="true" />
            </span>
            <strong>{t('WhatsApp', 'واتساب')}</strong>
            <bdi dir="ltr">{whatsapp.label}</bdi>
          </a>
        )}
        <a
          className="contact-tile contact-channel contact-email"
          href={'mailto:' + contactEmail + '?subject=Yawmeh%20help'}
        >
          <span className="contact-tile-icons">
            <Mail size={24} aria-hidden="true" />
            <ArrowUpRight size={18} aria-hidden="true" />
          </span>
          <strong>{t('Email', 'إيميل')}</strong>
        </a>
        <article className="contact-tile contact-project">
          <Code2 size={24} aria-hidden="true" />
          <div>
            <h2>
              <a href="#project" onClick={() => setTopic('project')}>
                {t('Hire the maker', 'اشتغل مع مطوّر يومِه')}
              </a>
            </h2>
            <p>
              {t(
                'Yawmeh was designed and built by Al-Baqer Atwi. I build websites and web apps for shops, clinics and small businesses.',
                'أنا الباقر عطوي، صمّمت وبرمجت يومِه. بعمل مواقع وتطبيقات ويب للمحلّات والعيادات والمشاريع الصغيرة.'
              )}
            </p>
          </div>
          <div className="launch-links">
            <a className="primary" href="#project" onClick={() => setTopic('project')}>
              {t('Start a project', 'بلّش مشروع')} <ArrowUpRight size={16} aria-hidden="true" />
            </a>
            <a
              className="secondary"
              href="https://baqerattwi.github.io/Portfolio/"
              target="_blank"
              rel="noopener noreferrer"
            >
              {t('See my portfolio', 'شوف أعمالي')} <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </div>
        </article>
      </div>
      <section
        id="project"
        className="contact-form-card"
        aria-labelledby="contact-form"
        ref={formCard}
      >
        <h2 id="contact-form">{t('Send a message', 'ابعت رسالة')}</h2>
        <div role="status">
          {state === 'sent' && (
            <div className="contact-success">
              <span>
                <Check size={24} aria-hidden="true" />
              </span>
              <p>
                {t(
                  'Thanks, we’ll reply by email within 2 days.',
                  'شكرًا، منردّ عليك بالإيميل خلال يومين.'
                )}
              </p>
            </div>
          )}
        </div>
        {state !== 'sent' && (
          <form className="contact-form" onSubmit={send}>
            {!copy && (
              <div className="contact-bubble">
                <strong>{t('Yawmeh team', 'فريق يومِه')}</strong>
                <p>{t('Hi! What can we help you with?', 'أهلا! بشو فينا نساعدك؟')}</p>
              </div>
            )}
            <fieldset className="contact-topic-picker">
              <legend>{t('What do you need?', 'شو بدّك؟')}</legend>
              <div className="contact-topics">
                {contactTopics.map((value) => (
                  <label key={value}>
                    <input
                      className="sr-only"
                      name="topic"
                      type="radio"
                      value={value}
                      checked={value === topic}
                      onChange={() => setTopic(value)}
                      disabled={state === 'sending'}
                      required
                    />
                    <span>{t(...contactTopicLabels[value])}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div aria-live="polite">
              {copy && (
                <p className="contact-bubble contact-reply" key={topic}>
                  {t(...copy.reply)}
                </p>
              )}
            </div>
            {copy && (
              <div className="contact-compose">
                <div className="contact-fields">
                  <label className="field">
                    <span>{t('Name', 'الاسم')}</span>
                    <input
                      name="name"
                      autoComplete="name"
                      dir="auto"
                      required
                      maxLength={100}
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                    />
                  </label>
                  <label className="field">
                    <span>{t('Email', 'الإيميل')}</span>
                    <input
                      name="email"
                      type="email"
                      autoComplete="email"
                      dir="ltr"
                      required
                      maxLength={254}
                    />
                  </label>
                </div>
                <p className="contact-identity-note">
                  {t(
                    'Name and email are required only for Send here.',
                    'الاسم والإيميل مطلوبين بس إذا بتبعت من هون.'
                  )}
                </p>
                <label className="field">
                  <span>{t(...copy.label)}</span>
                  <textarea
                    name="message"
                    rows={5}
                    dir="auto"
                    maxLength={contactMessageLimit}
                    required
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                    placeholder={t(...copy.placeholder)}
                  />
                </label>
                <div hidden>
                  <input name="website" autoComplete="off" tabIndex={-1} aria-label="Website" />
                </div>
                {error && (
                  <p className="contact-error" role="alert">
                    {errorCopy[error]}
                  </p>
                )}
                <ContactSendActions
                  t={t}
                  topic={
                    topic === 'project'
                      ? t('Website or app', 'موقع أو تطبيق')
                      : t(...contactTopicLabels[topic])
                  }
                  name={name}
                  message={message}
                  sending={state === 'sending'}
                />
              </div>
            )}
          </form>
        )}
      </section>
    </div>
  );
}
