import React, { useRef } from 'react';
import { ArrowRight, CalendarDays, CircleAlert, LoaderCircle, ShoppingBag } from 'lucide-react';
import { workspaceText } from '../../lib/workspace-text.js';
import './auth-screen.css';

export function AuthScreen({ language, languageHref, children }) {
  const t = workspaceText(language);
  return (
    <main className="auth-screen" lang={language} dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <section className="auth-brand-panel">
        <svg className="auth-watch-dial" viewBox="0 0 240 240" fill="none" aria-hidden="true">
          <circle cx="120" cy="120" r="112" stroke="currentColor" />
          <circle cx="120" cy="120" r="98" stroke="currentColor" />
          <circle cx="120" cy="120" r="76" stroke="currentColor" />
          <path d="M120 14v15m0 182v15M14 120h15m182 0h15" stroke="currentColor" />
          <path className="auth-watch-hand" d="M120 120V47" stroke="currentColor" strokeWidth="2" />
          <circle cx="120" cy="120" r="4" fill="currentColor" />
        </svg>
        <header className="auth-brand-top">
          <a className="auth-wordmark" href={'/?lang=' + language}>
            <img
              src="/branding/yawmeh-logo-64.webp"
              srcSet="/branding/yawmeh-logo-128.webp 2x"
              width="40"
              height="40"
              alt=""
              decoding="async"
            />
            {t('Yawmeh')}
          </a>
          {languageHref && (
            <a className="auth-language" href={languageHref} lang={language === 'ar' ? 'en' : 'ar'}>
              {language === 'ar' ? 'English' : 'العربيّة'}
            </a>
          )}
        </header>
        <div className="auth-brand-copy">
          <h1>
            {t('Your day and your money.')}
            <span>{t('One calm place.')}</span>
          </h1>
          <p>{t('Track your spending, plan your tasks, and see what’s next.')}</p>
          <div className="auth-previews" aria-hidden="true">
            <div className="auth-preview">
              <ShoppingBag size={17} />
              <strong>{t('Lunch')}</strong>
              <bdi>−$12.00</bdi>
            </div>
            <div className="auth-preview">
              <CalendarDays size={17} />
              <strong>{t('Call the pharmacy')}</strong>
              <span>{t('Tomorrow')}</span>
            </div>
            <div className="auth-preview auth-preview-budget">
              <strong>{t('Food')}</strong>
              <bdi>{t('{spent} of {limit}', { spent: '$186', limit: '$300' })}</bdi>
              <span className="auth-budget-track">
                <span />
              </span>
            </div>
          </div>
        </div>
        <ul className="auth-brand-footer">
          {['Free during launch', 'English and العربية', 'Works offline'].map((text) => (
            <li key={text}>{t(text)}</li>
          ))}
        </ul>
      </section>
      <section className="auth-sheet">
        <div className="auth-wrap">
          {children}
          <footer className="auth-legal">
            <a href={'/privacy?lang=' + language}>{t('Privacy')}</a>
            <span aria-hidden="true">·</span>
            <a href={'/terms?lang=' + language}>{t('Terms')}</a>
            <span aria-hidden="true">·</span>
            <a href={'/contact?lang=' + language}>
              {language === 'ar' ? 'تواصل معنا' : 'Contact us'}
            </a>
            <span aria-hidden="true">·</span>
            <span>© 2026 {t('Yawmeh')}</span>
          </footer>
        </div>
      </section>
    </main>
  );
}

export function AuthTabs({ signup, language, onChange }) {
  const tabs = useRef(null);
  const t = workspaceText(language);
  return (
    <div
      className="auth-tabs"
      ref={tabs}
      role="tablist"
      aria-label={t('Account access')}
      data-signup={signup}
    >
      {[false, true].map((value) => (
        <button
          key={String(value)}
          id={value ? 'auth-signup-tab' : 'auth-signin-tab'}
          type="button"
          role="tab"
          aria-selected={signup === value}
          aria-controls="auth-mode-panel"
          tabIndex={signup === value ? 0 : -1}
          onClick={() => onChange(value)}
          onKeyDown={(event) => {
            const next = { ArrowLeft: !value, ArrowRight: !value, Home: false, End: true }[
              event.key
            ];
            if (next === undefined) return;
            event.preventDefault();
            onChange(next);
            tabs.current.querySelector(next ? '#auth-signup-tab' : '#auth-signin-tab').focus();
          }}
        >
          {t(value ? 'Create account' : 'Sign in')}
        </button>
      ))}
    </div>
  );
}

export function AuthSubmit({ busy, children }) {
  return (
    <button className="primary auth-submit" type="submit" disabled={busy} aria-busy={busy}>
      {children}
      {busy ? (
        <LoaderCircle className="auth-spinner" size={18} aria-hidden="true" />
      ) : (
        <ArrowRight className="auth-arrow" size={18} aria-hidden="true" />
      )}
    </button>
  );
}

export function AuthError({ id, children }) {
  return (
    <p id={id} className="error auth-error" role="alert">
      <CircleAlert size={16} aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}
