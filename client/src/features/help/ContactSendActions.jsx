import React, { useId } from 'react';
import { Mail, MessageCircle, Send } from 'lucide-react';
import { contactMessageLinks } from './contact-text.js';
import './contact-send-actions.css';

export function ContactSendActions({ t, topic, name, message, sending }) {
  const id = useId();
  const { whatsapp, email } = contactMessageLinks({ topic, name, message });
  const ready = Boolean(message.trim());

  return (
    <div className="contact-send-actions">
      <button className="primary contact-send" type="submit" disabled={sending}>
        <Send size={18} aria-hidden="true" />
        {sending ? t('Sending…', 'عم تنبعت…') : t('Send here', 'ابعت من هون')}
      </button>
      {whatsapp && (
        <div>
          <a
            className="secondary"
            role="link"
            href={ready ? whatsapp.href : undefined}
            aria-disabled={!ready}
            aria-describedby={id + '-whatsapp'}
          >
            <MessageCircle size={18} aria-hidden="true" /> {t('WhatsApp', 'واتساب')}
          </a>
          <small id={id + '-whatsapp'}>{t('Opens WhatsApp', 'بيفتح واتساب')}</small>
        </div>
      )}
      <div>
        <a
          className="secondary"
          role="link"
          href={ready ? email : undefined}
          aria-disabled={!ready}
          aria-describedby={id + '-email'}
        >
          <Mail size={18} aria-hidden="true" /> {t('Email', 'إيميل')}
        </a>
        <small id={id + '-email'}>{t('Opens your email app', 'بيفتح تطبيق الإيميل')}</small>
      </div>
    </div>
  );
}
