import React, { lazy, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { LazySection } from '../../components/ErrorBoundary.jsx';
import { recoverableImport } from '../../lib/chunk-recovery.js';
import { Character, companionName } from './Character.jsx';
import { useCompanionLook } from './CompanionLook.jsx';
import './companion.css';
import './companion-chat.css';

const CompanionChat = lazy(() =>
  recoverableImport(() => import('./CompanionChat.jsx')).then((module) => ({
    default: module.CompanionChat,
  }))
);

function launcherLanguage(storageKey, fallback) {
  try {
    const preference = localStorage.getItem(storageKey + ':language');
    if (preference === 'en' || preference === 'ar') return preference;
    return localStorage.getItem(storageKey + ':last-language') || fallback;
  } catch {
    return fallback;
  }
}

export function CompanionDock({ language, launcherHost, ...props }) {
  const [look] = useCompanionLook();
  const [started, setStarted] = useState(false);
  const [requested, setRequested] = useState(false);
  const storageKey = 'daywell-companion:' + props.mode + ':' + props.user.id;
  const fallback = language || document.documentElement.lang;
  const [launcherLocale, setLauncherLocale] = useState(() =>
    launcherLanguage(storageKey, fallback)
  );

  useEffect(() => {
    if (started || props.guideScan) return;
    function select(event) {
      setLauncherLocale(event.detail);
      try {
        localStorage.setItem(storageKey + ':language', event.detail);
      } catch {}
    }
    window.addEventListener('yawmeh:workspace-language', select);
    return () => window.removeEventListener('yawmeh:workspace-language', select);
  }, [storageKey, started, props.guideScan]);

  useEffect(() => {
    if (props.guideScan) setStarted(true);
  }, [props.guideScan]);

  const ar = launcherLocale === 'ar';
  const name = companionName(look, launcherLocale);
  const launchButton = (
    <button
      data-tour="companion-launcher"
      className="companion-launcher"
      aria-label={ar ? 'افتح المساعد' : 'Open Companion'}
      aria-expanded={false}
      onClick={() => {
        setRequested(true);
        setStarted(true);
      }}
    >
      <Character look={look} portrait={props.isPhone} />
      <span className="companion-launcher-label">{ar ? 'اسأل ' + name : 'Ask ' + name}</span>
    </button>
  );
  const launcher = (
    <div
      className="companion-dock companion-state-idle"
      style={{ '--companion-accent': 'var(--primary)' }}
    >
      {launcherHost ? createPortal(launchButton, launcherHost) : launchButton}
    </div>
  );

  return started || props.guideScan ? (
    <LazySection component="Companion" language={language} fallback={launcher}>
      <CompanionChat
        {...props}
        launcherHost={launcherHost}
        openRequested={requested}
        onOpenRequestHandled={() => setRequested(false)}
      />
    </LazySection>
  ) : (
    launcher
  );
}
