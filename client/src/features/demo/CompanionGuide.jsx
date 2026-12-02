import React, { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { hasAccess } from '../../../../shared/access.js';
import { GuideVideo } from './GuideVideo.jsx';
import { workspaceGuides, canUseWorkspaceGuide } from './workspace-guides.js';
import './companion-guide.css';

export const learningTopics = [
  ['all', 'Full tour', 'جولة كاملة', 'getting-started'],
  ['money', 'Money', 'المال', 'record-money'],
  ['tasks', 'Tasks', 'المهام', 'create-task'],
  ['receipt', 'Scan a receipt', 'صوّر إيصال', 'receipt'],
  ['reports', 'Reports', 'التقارير', 'reports'],
];
const steps = {
  today: {
    page: 'overview',
    overviewTab: 'checkin',
    target: 'today-add',
    fallback: 'today-tab',
    copy: [
      'Start on Today to see your available spending and next task.',
      'بلّش من «اليوم» لتشوف قديش فيك تصرف وشو مهمّتك الجايي.',
    ],
  },
  expense: {
    page: 'money',
    tab: 'transactions',
    target: 'add-expense',
    fallback: 'add-first-transaction',
    copy: [
      'Open Expense to record a purchase with its amount and category.',
      'افتح «مصروف» وسجّل شو اشتريت، قديش دفعت، وبأي فئة.',
    ],
  },
  budget: {
    page: 'money',
    tab: 'budgets',
    target: 'add-budget',
    copy: [
      'Set a budget to track spending against a limit.',
      'حطّ حدّ للميزانية لتتابع قديش عم تصرف وقديش ضلّ معك.',
    ],
  },
  task: {
    page: 'tasks',
    target: 'add-task',
    copy: [
      'Open Add task to give your task a name and due date.',
      'كبس «أضف مهمة»، سمّيها وحدّد إمتى لازم تخلّص.',
    ],
  },
  scan: {
    page: 'overview',
    overviewTab: 'checkin',
    target: 'companion-launcher',
    scan: true,
    copy: [
      'Open the receipt scanner to photograph a receipt and review its suggested categories.',
      'افتح ماسح الإيصالات، صوّر الإيصال وراجع الفئات اللي بيقترحها المساعد.',
    ],
  },
  history: {
    page: 'reports',
    reportArea: 'history',
    target: 'edit-split',
    copy: [
      'Open History in Reports to find a saved receipt and edit its item names or categories.',
      'افتح «السجل» بـ«التقارير» لتلاقي إيصال محفوظ وتعدّل أسماء البنود أو فئاتها.',
    ],
    unavailable: ['Add a split receipt first to try this.', 'سجّل إيصال مقسّم بالأوّل لتجرّب هالخطوة.'],
  },
  reports: {
    page: 'reports',
    target: 'report-details',
    copy: [
      'Open detailed reports to choose a report and a date range.',
      'افتح «التقارير التفصيلية» واختار التقرير والفترة اللي بدّك ياها.',
    ],
  },
};
const catalogTopics = Object.fromEntries(
  workspaceGuides.map((guide) => [
    guide.id,
    guide.steps.map((copy, index) => ({
      ...(index === 0 ? guide.where : undefined),
      copy,
      unavailable: guide.unavailable,
    })),
  ])
);
export function availableLearningTopics(user, mode) {
  const money = hasAccess(user, 'money'),
    tasks = hasAccess(user, 'tasks');
  return learningTopics.filter(
    ([id]) =>
      id === 'all' ||
      (id === 'money' && money) ||
      (id === 'tasks' && tasks) ||
      (id === 'receipt' && money && mode === 'live') ||
      (id === 'reports' && (money || tasks))
  );
}

export function CompanionGuide({
  topic,
  user,
  mode,
  language,
  paused,
  onNavigate,
  onScan,
  onFinish,
  onClose,
}) {
  const ar = language === 'ar',
    t = (en, arText) => (ar ? arText : en);
  const [index, setIndex] = useState(0);
  const [targetStatus, setTargetStatus] = useState('looking');
  const [finished, setFinished] = useState(false);
  const heading = useRef(null),
    target = useRef(null),
    navigate = useRef(onNavigate);
  navigate.current = onNavigate;
  const available = availableLearningTopics(user, mode).map(([id]) => id);
  const list = {
    all: [
      'today',
      ...(available.includes('money') ? ['expense', 'budget'] : []),
      ...(available.includes('tasks') ? ['task'] : []),
      ...(available.includes('receipt') ? ['scan', 'history'] : []),
      ...(available.includes('reports') ? ['reports'] : []),
    ],
    money: ['expense', 'budget'],
    tasks: ['task'],
    receipt: ['scan', 'history'],
    reports: ['reports'],
  }[topic];
  const guideId = topic.startsWith('guide:') ? topic.slice(6) : null;
  const guide =
    guideId &&
    workspaceGuides.find((item) => item.id === guideId && canUseWorkspaceGuide(item, user));
  const path = guide ? catalogTopics[guide.id] : list?.map((id) => steps[id]);
  const step = path?.[index];
  const [, en, arabic, video] = guide
    ? [guide.id, ...guide.title, guide.video]
    : learningTopics.find(([id]) => id === topic) || [];
  useEffect(() => {
    if (finished || !step?.page) return;
    const frame = requestAnimationFrame(() => navigate.current(step));
    return () => cancelAnimationFrame(frame);
  }, [step, finished]);
  useEffect(() => {
    if (paused || finished || !step) return;
    if (!step.target) {
      heading.current?.focus({ preventScroll: true });
      return;
    }
    setTargetStatus('looking');
    let frame;
    const find = () => {
      const visible = (key) =>
        [...document.querySelectorAll(`[data-tour="${key}"]`)].find(
          (element) => element.getClientRects().length
        );
      const next = visible(step.target) || (step.fallback && visible(step.fallback));
      if (!next) return;
      observer.disconnect();
      clearTimeout(timeout);
      target.current = next;
      next.classList.add('tour-target');
      frame = requestAnimationFrame(() => {
        next.scrollIntoView({
          block: next.closest('.workspace-tab-bar,.companion-dock') ? 'nearest' : 'start',
          inline: 'nearest',
          behavior: 'instant',
        });
        setTargetStatus('ready');
        heading.current?.focus({ preventScroll: true });
      });
    };
    const observer = new MutationObserver(find);
    const timeout = setTimeout(() => setTargetStatus('missing'), 1500);
    observer.observe(document.querySelector('.app-shell'), { childList: true, subtree: true });
    find();
    return () => {
      observer.disconnect();
      clearTimeout(timeout);
      cancelAnimationFrame(frame);
      target.current?.classList.remove('tour-target');
      target.current = null;
    };
  }, [step, paused, finished]);
  useEffect(() => {
    if (finished) heading.current?.focus({ preventScroll: true });
  }, [finished]);
  if (paused || !step) return null;
  return (
    <section
      className="getting-started-coach companion-coach"
      aria-labelledby="companion-guide-title"
      dir={ar ? 'rtl' : 'ltr'}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="tour-top">
        <span>
          {t(`Step ${index + 1} of ${path.length}`, `خطوة ${index + 1} من ${path.length}`)}
        </span>
        <button type="button" className="text-button" onClick={onClose}>
          {finished ? t('Close', 'سكّر') : t('Skip', 'تخطّى')}
        </button>
      </div>
      <div className="tour-body">
        <h2 id="companion-guide-title" tabIndex={-1} ref={heading}>
          {ar ? arabic : en}
        </h2>
        {finished ? (
          <>
            <p role="status">
              <Check size={16} aria-hidden="true" /> {t('Topic completed', 'خلّصت هالموضوع')}
            </p>
            {video && <GuideVideo id={video} language={language} />}
          </>
        ) : (
          <>
            <p aria-live="polite">{step.copy[ar ? 1 : 0]}</p>
            {guide?.link && (
              <a href={guide.link.path + '?lang=' + language}>{t(...guide.link.title)}</a>
            )}
            {step.target && targetStatus === 'missing' && (
              <p role="status">
                {t(
                  ...(step.unavailable || [
                    'This control isn’t available yet.',
                    'هالخيار بعده مش متاح.',
                  ])
                )}
              </p>
            )}
          </>
        )}
      </div>
      {!finished && (
        <footer className="button-row">
          <button
            type="button"
            className="text-button"
            disabled={!index}
            onClick={() => setIndex(index - 1)}
          >
            {t('Back', 'ارجع')}
          </button>
          {step.target && (!step.scan || mode === 'live') && (
            <button
              type="button"
              className="secondary"
              disabled={targetStatus !== 'ready'}
              onClick={() => {
                if (step.scan && mode === 'live') onScan();
                else if (target.current?.matches('input,select')) target.current.focus();
                else target.current?.click();
              }}
            >
              {t('Do it now', 'جرّب هلّق')}
            </button>
          )}
          <button
            type="button"
            className="primary"
            onClick={() => {
              if (index + 1 < path.length) setIndex(index + 1);
              else {
                onFinish(topic);
                setFinished(true);
              }
            }}
          >
            {index + 1 < path.length ? t('Next', 'كمّل') : t('Finish', 'خلّص')}
          </button>
        </footer>
      )}
    </section>
  );
}
