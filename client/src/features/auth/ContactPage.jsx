import React, { useState } from 'react';
import { ArrowUpRight, Check, Code2, Mail, MessageCircle, Send } from 'lucide-react';
import { contactTopics } from '../../../../shared/contact.js';
import './contact.css';

export const contactEmail = 'baqer.atwi@gmail.com';
export const contactTopicLabels = {
  help: ['Help with Yawmeh', 'مساعدة بيومِه'],
  project: ['A website or app', 'موقع أو تطبيق'],
  other: ['Other', 'شي تاني'],
};

const prompts = {
  help: ['Tell me what you need help with…', 'خبّرني بشو بدّك مساعدة…'],
  project: ['Tell me what you’d like to build…', 'خبّرني شو حابب تعمل…'],
  other: ['How can I help?', 'كيف فيني ساعدك؟'],
};

export function ContactPage({ language }) {
  const ar = language === 'ar';
  const t = (en, ara) => (ar ? ara : en);
  const [topic, setTopic] = useState('help');
  const [state, setState] = useState('idle');
  const [error, setError] = useState('');
  const number = document.body.dataset.contactWhatsapp;
  const whatsapp = (message) => 'https://wa.me/' + number + '?text=' + encodeURIComponent(message);

  async function send(event) {
    event.preventDefault();
    if (state !== 'idle') return;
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
      <section className="contact-band">
        <h1>{t('Contact us', 'تواصل معنا')}</h1>
        <p>
          {t('Talk to a real person,', 'احكي مع شخص حقيقي،')}{' '}
          <em>{t('not a bot.', 'مش مع روبوت.')}</em>
        </p>
      </section>
      <div className="contact-cards">
        <article className="contact-card">
          <Mail size={24} aria-hidden="true" />
          <h2>{t('Need help with Yawmeh?', 'بدّك مساعدة بيومِه؟')}</h2>
          <p>
            {t(
              'Ask about your account or anything you’re trying to do in Yawmeh.',
              'اسألني عن حسابك أو عن أي شي عم تجرّب تعمله بيومِه.'
            )}
          </p>
          <div className="launch-links">
            <a className="primary" href={'mailto:' + contactEmail + '?subject=Yawmeh%20help'}>
              {t('Email', 'إيميل')}
            </a>
            {number && (
              <a
                className="secondary"
                href={whatsapp(t('Hi, I need help with Yawmeh.', 'مرحبا، بدي مساعدة بيومِه.'))}
              >
                <MessageCircle size={18} aria-hidden="true" /> {t('WhatsApp', 'واتساب')}
              </a>
            )}
          </div>
        </article>
        <article id="project" className="contact-card contact-project">
          <Code2 size={24} aria-hidden="true" />
          <h2>{t('Want an app or website like this?', 'بدّك تطبيق أو موقع متل هيدا؟')}</h2>
          <p>
            {t(
              'Yawmeh was designed and built by Al-Baqer Atwi. I build websites and web apps for shops, clinics and small businesses.',
              'أنا الباقر عطوي، صمّمت وبرمجت يومِه. بعمل مواقع وتطبيقات ويب للمحلّات والعيادات والمشاريع الصغيرة.'
            )}
          </p>
          <div className="launch-links">
            <a className="primary" href={'mailto:' + contactEmail + '?subject=New%20project'}>
              {t('Start a project', 'بلّش مشروع')} <ArrowUpRight size={16} aria-hidden="true" />
            </a>
            {number && (
              <a
                className="secondary"
                href={whatsapp(
                  t(
                    'Hi, I’d like to discuss a website or app.',
                    'مرحبا، حابب احكي معك عن مشروع موقع أو تطبيق.'
                  )
                )}
              >
                <MessageCircle size={18} aria-hidden="true" /> {t('WhatsApp', 'واتساب')}
              </a>
            )}
          </div>
        </article>
      </div>
      <section className="contact-form-card" aria-labelledby="contact-form-title">
        <h2 id="contact-form-title">{t('Send a message', 'ابعت رسالة')}</h2>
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
            <div className="contact-fields">
              <label className="field">
                <span>{t('Name', 'الاسم')}</span>
                <input name="name" autoComplete="name" dir="auto" required maxLength={100} />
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
            <fieldset>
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
                    />
                    <span>{t(...contactTopicLabels[value])}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="field">
              <span>{t('Message', 'الرسالة')}</span>
              <textarea
                name="message"
                rows={5}
                dir="auto"
                maxLength={1000}
                required
                placeholder={t(...prompts[topic])}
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
            <button type="submit" className="primary" disabled={state === 'sending'}>
              {state === 'sending' ? t('Sending…', 'عم تنبعت…') : t('Send', 'ابعت')}
              <Send size={17} aria-hidden="true" />
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
