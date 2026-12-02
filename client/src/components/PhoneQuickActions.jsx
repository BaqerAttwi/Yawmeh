import React, { useEffect, useId, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  Camera,
  CheckSquare,
  MoreHorizontal,
  Plus,
  ShoppingBag,
} from 'lucide-react';
import { workspaceText } from '../lib/workspace-text.js';
import './phone-quick-actions.css';

export function PhoneQuickActions({
  language,
  money,
  tasks,
  canCheckScan,
  draftCount,
  disabled,
  tour,
  onChoose,
}) {
  const t = workspaceText(language);
  const id = useId(),
    trigger = useRef(null),
    layer = useRef(null);
  const [state, setState] = useState('closed');
  const [scanAvailable, setScanAvailable] = useState(false);
  const open = state === 'open';
  const actions = [
    ...(money && canCheckScan && scanAvailable ? [['scan', 'Scan receipt', Camera]] : []),
    ...(money
      ? [
          ['expense', 'Expense', ShoppingBag],
          ['income', 'Income', ArrowDownLeft],
        ]
      : []),
    ...(tasks ? [['task', 'Task', CheckSquare]] : []),
    ...(money ? [['more', 'More', MoreHorizontal]] : []),
  ];
  const rtl = language === 'ar';

  useEffect(() => {
    if (!canCheckScan) return;
    const controller = new AbortController();
    setScanAvailable(false);
    fetch('/api/companion/ai', { credentials: 'same-origin', signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((result) => {
        if (!controller.signal.aborted) setScanAvailable(Boolean(result?.available));
      })
      .catch(() => {});
    return () => controller.abort();
  }, [canCheckScan]);

  function close(restoreFocus) {
    setState(window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'closed' : 'closing');
    if (restoreFocus) trigger.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    if (!open) return;
    const items = () => Array.from(layer.current?.querySelectorAll('button') || []);
    items()[0]?.focus({ preventScroll: true });
    function keydown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        close(true);
        return;
      }
      const buttons = items(),
        index = buttons.indexOf(document.activeElement);
      const arrows = {
        ArrowRight: rtl ? -1 : 1,
        ArrowLeft: rtl ? 1 : -1,
        ArrowUp: -1,
        ArrowDown: 1,
      };
      const direction = event.key === 'Tab' ? (event.shiftKey ? -1 : 1) : arrows[event.key];
      if (!direction || !buttons.length) return;
      event.preventDefault();
      const next =
        index === -1
          ? direction > 0
            ? 0
            : buttons.length - 1
          : (index + direction + buttons.length) % buttons.length;
      buttons[next].focus({ preventScroll: true });
    }
    document.addEventListener('keydown', keydown);
    return () => document.removeEventListener('keydown', keydown);
  }, [open, rtl]);

  function choose(action) {
    close(true);
    onChoose(action);
  }

  return (
    <>
      <span className="phone-add-cradle" aria-hidden="true" />
      <button
        ref={trigger}
        type="button"
        className="phone-add"
        data-tour={tour}
        disabled={disabled}
        aria-label={t('Add')}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => (open ? close(true) : setState('open'))}
      >
        <Plus aria-hidden="true" />
      </button>
      <div
        ref={layer}
        id={id}
        className="phone-quick-layer"
        data-state={state}
        hidden={state === 'closed'}
        inert={!open}
        role="dialog"
        aria-modal="true"
        aria-label={t('Quick actions')}
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget && state === 'closing') setState('closed');
        }}
      >
        <div className="phone-quick-scrim" aria-hidden="true" onClick={() => close(true)} />
        {actions.map(([action, label, Icon], index) => {
          const angle =
            actions.length === 1 ? Math.PI / 2 : Math.PI * (1 - index / (actions.length - 1));
          return (
            <button
              key={action}
              type="button"
              className="phone-quick-action"
              data-action={action}
              onClick={() => choose(action)}
              style={{
                '--quick-x': Math.cos(angle) * (rtl ? -1 : 1),
                '--quick-y': -Math.sin(angle),
                '--quick-order': index,
              }}
            >
              <span className="phone-quick-icon">
                <Icon size={22} aria-hidden="true" />
                {action === 'scan' && draftCount > 0 && (
                  <span className="phone-quick-count" aria-hidden="true">
                    {draftCount}
                  </span>
                )}
              </span>
              <span className="phone-quick-label">{t(label)}</span>
            </button>
          );
        })}
        {draftCount > 0 && (
          <button type="button" className="phone-quick-drafts" onClick={() => choose('drafts')}>
            {t('Saved drafts ({count}) · Review', { count: draftCount })}
          </button>
        )}
      </div>
    </>
  );
}
