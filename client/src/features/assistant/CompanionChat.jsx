import { friendlyDate, friendlyTimestamp } from '../../lib/friendly-date.js';
import { FriendlyDateInput } from '../../components/FriendlyDateInput.jsx';
import { CompanionExamples } from './CompanionExamples.jsx';
import {
  parseCompanionChange,
  proposeCompanionChange,
} from '../../../../shared/companion-changes.js';
import {
  companionRequestTimeoutMs,
  companionStatusMessage,
} from '../../../../shared/companion-status.js';
import { randomId } from '../../../../shared/id.js';
import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Settings2,
  Plus,
  CalendarDays,
  ArrowUp,
  ChevronRight,
  RotateCw,
  Check,
  FileText,
  History,
  MessageSquarePlus,
  Trash2,
  MoreHorizontal,
} from 'lucide-react';
import { localCompanion } from '../../../../shared/local-companion.js';
import { companionReportRequest } from '../../../../shared/companion-report-ai.js';
import { guidanceChoices } from '../../../../shared/companion-guidance.js';
import { currencyCatalog } from '../../../../shared/currency.js';
import { hasAccess } from '../../../../shared/access.js';
import {
  companionLanguage,
  draftFields,
  presentReply,
  replyMetrics,
} from '../../../../shared/companion-presentation.js';
import {
  readCompanionHistory,
  writeCompanionHistory,
  rememberConversation,
  historyKey,
  historyScope,
} from '../../../../shared/companion-history.js';
import { Character, assistantLooks, companionName } from './Character.jsx';
import { useCompanionLook } from './CompanionLook.jsx';
import { availableLearningTopics } from '../demo/CompanionGuide.jsx';
import { WorkspaceGuideCatalog } from '../demo/WorkspaceGuideCatalog.jsx';
import {
  canUseWorkspaceGuide,
  matchWorkspaceGuide,
  requestsWorkspaceGuides,
} from '../demo/workspace-guides.js';
import { CompanionVoice } from './CompanionVoice.jsx';
import { ReceiptScan } from './ReceiptScan.jsx';
import { receiptReview } from './receipt-review.js';
import { RecordStatus } from './RecordStatus.jsx';
import { companionHelp } from '../../../../shared/companion-help.js';
import { workspaceMoneyCategories } from '../../../../shared/expense-splits.js';
import { addDays } from '../../../../shared/planner.js';
import { ReportNarrative, reportAvatar } from '../../components/ReportNarrative.jsx';

const avatar = { id: 'sage', color: 'var(--primary)' };
const read = (key, fallback) => {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
};
const save = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {}
};
const actionNames = {
  task: ['Task', 'مهمة'],
  expense: ['Expense', 'مصروف'],
  income: ['Income', 'دخل'],
  opening: ['Existing savings', 'مدخرات موجودة'],
  withdrawal: ['Withdrawal', 'سحب'],
  budget: ['Budget', 'ميزانية'],
  subscription: ['Subscription', 'اشتراك'],
  item: ['Frequent item', 'عملية متكرّرة'],
};

function BidiText({ text }) {
  return text
    .split(/(\d{4}-\d{2}-\d{2}|\d{2}:\d{2}|[-−]?[\$€£][\d,]+\.\d{2})/g)
    .map((part, i) => (i % 2 ? <bdi key={i}>{part}</bdi> : part));
}

function Reply({
  message,
  look,
  t,
  onReview,
  onDismiss,
  onChoose,
  user,
  busy,
  catalog,
  mode,
  onLearn,
  onBrowse,
  current,
  notice,
  onOpenReportRecords,
}) {
  const { action, answer, language } = message;
  const guide = matchWorkspaceGuide(message.question);
  const savedState =
    message.recordState || (message.saved ? (mode === 'live' ? 'workspace' : 'device') : null);
  const lines = answer.split('\n'),
    long = lines.length > 5,
    visibleAnswer = long ? lines.slice(0, 3).join('\n') : answer;
  return (
    <article className="companion-reply" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      {notice && (
        <small className="companion-chat-note" role="status">
          {notice}
        </small>
      )}
      <div className="companion-message-author">
        <span style={{ background: avatar.color }} />
        {companionName(look, language)}
        <small>
          {message.engine === 'gemini'
            ? t('AI-assisted', 'بمساعدة AI')
            : t('Local helper · drafts & records', 'مساعد محلي · مسودات وسجلات')}
        </small>
      </div>
      {message.hasEnglishDetails && (
        <small className="companion-language-note">بعض التفاصيل المفصّلة بعدها بالإنكليزي.</small>
      )}
      {message.reportId && message.headline && (
        <ReportNarrative
          answer={message}
          language={language}
          account={user.id}
          onOpenRecords={(target) =>
            onOpenReportRecords(
              target === 'records' && !hasAccess(user, 'money') ? 'tasks' : target
            )
          }
        />
      )}
      <div className="companion-reply-sections">
        {visibleAnswer
          .split(/\n\n+/)
          .filter(Boolean)
          .map((part, i) => {
            const metrics = replyMetrics(part, language);
            return metrics ? (
              <section className="companion-metrics" key={i}>
                <small>
                  <BidiText text={metrics.caption} />
                </small>
                <dl>
                  {metrics.items.map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd dir="auto">{value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ) : (
              <p dir="auto" key={i}>
                <BidiText text={part} />
              </p>
            );
          })}
        {long && (
          <details className="companion-full-reply">
            <summary>
              {language === 'ar' ? 'شوف باقي الجواب والملاحظات' : 'Show the rest and notes'}
            </summary>
            {lines
              .slice(3)
              .join('\n')
              .split(/\n\n+/)
              .filter(Boolean)
              .map((part, i) => (
                <p dir="auto" key={i}>
                  <BidiText text={part} />
                </p>
              ))}
          </details>
        )}
      </div>
      {guide && canUseWorkspaceGuide(guide, user) && (
        <div className="companion-guide-reply">
          <details>
            <summary>{t('Read the steps', 'اقرأ الخطوات')}</summary>
            <ol>
              {guide.steps.map((step, index) => (
                <li key={index}>{step[language === 'ar' ? 1 : 0]}</li>
              ))}
            </ol>
          </details>
          <button type="button" className="secondary" onClick={() => onLearn(guide.id)}>
            {t('Start step-by-step guide', 'بلّش الدليل خطوة بخطوة')}
          </button>
        </div>
      )}
      {(requestsWorkspaceGuides(message.question) || message.context?.goal === 'choose_topic') && (
        <button type="button" className="secondary" onClick={onBrowse}>
          {t('Browse all guides', 'شوف كلّ الأدلة')}
        </button>
      )}
      {!message.headline && message.recommendation && (
        <section className="companion-recommendation">
          <strong>{t('AI recommendation', 'اقتراح من الذكاء الاصطناعي')}</strong>
          <p dir="auto">{message.recommendation}</p>
        </section>
      )}
      {message.context?.goal && onChoose && (
        <div className="companion-guidance-choices">
          {guidanceChoices(message.context.goal, user, language).map((choice) => (
            <button
              type="button"
              key={choice.question}
              onClick={() => onChoose(choice.question, choice.label)}
            >
              {choice.label}
            </button>
          ))}
        </div>
      )}
      {message.context?.transaction && onChoose && hasAccess(user, 'money') && (
        <div className="companion-guidance-choices">
          {[
            ['Income', 'دخل'],
            ['Expense', 'مصروف'],
            ['Existing savings', 'مدخرات'],
            ['Withdrawal', 'سحب'],
          ].map(([question, ar]) => (
            <button
              type="button"
              key={question}
              onClick={() => onChoose(question, t(question, ar))}
            >
              {t(question, ar)}
            </button>
          ))}
        </div>
      )}
      {message.change && (
        <section className="companion-draft">
          <div className="record-status-heading companion-draft-heading">
            <strong>{t('Proposed change', 'تغيير مقترح')}</strong>
            <RecordStatus language={language} />
          </div>
          <div className="companion-draft-buttons">
            <button type="button" className="primary" disabled={busy} onClick={onReview}>
              {t('Review change', 'راجع التغيير')}
              <ChevronRight size={15} />
            </button>
            <button type="button" disabled={busy} onClick={onDismiss}>
              {t('Dismiss', 'إلغاء')}
            </button>
          </div>
        </section>
      )}
      {action && (
        <section className="companion-draft" aria-label={t('Draft to review', 'مسودة للمراجعة')}>
          <div className="record-status-heading companion-draft-heading">
            <strong>{actionNames[action.type]?.[language === 'ar' ? 1 : 0] || action.type}</strong>
            <RecordStatus language={language} />
          </div>
          <dl>
            {draftFields(action, language, catalog, (value) => {
              const label = friendlyDate(value, current, language);
              if (value !== current && value !== addDays(current, 1)) return label;
              const short = new Intl.DateTimeFormat(language === 'ar' ? 'ar-LB' : 'en-GB', {
                day: 'numeric',
                month: 'short',
                timeZone: 'UTC',
              });
              return (
                label +
                (language === 'ar' ? '، ' : ', ') +
                short.format(new Date(value + 'T12:00:00Z'))
              );
            }).map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd dir="auto">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="companion-draft-buttons">
            <button type="button" className="primary" disabled={busy} onClick={onReview}>
              {t('Review & save', 'راجع واحفظ')}
              <ChevronRight size={15} />
            </button>
            <button type="button" disabled={busy} onClick={onDismiss}>
              {t('Dismiss', 'إلغاء')}
            </button>
          </div>
          <small>
            {t(
              'Nothing is saved until you confirm in the form.',
              'ما بينحفظ شي قبل ما تأكّد بالنموذج.'
            )}
          </small>
        </section>
      )}
      {savedState && (
        <section className="companion-draft">
          <div className="record-status-heading companion-draft-heading">
            <strong>
              {(message.recordType &&
                actionNames[message.recordType]?.[language === 'ar' ? 1 : 0]) ||
                t('Record saved', 'تم حفظ السجل')}
            </strong>
            <RecordStatus state={savedState} language={language} />
          </div>
        </section>
      )}
      {message.dismissed && (
        <small className="companion-dismissed">
          <Check size={13} />
          {t('Draft dismissed · nothing saved', 'تم إلغاء المسودة · ما انحفظ شي')}
        </small>
      )}
    </article>
  );
}

export function CompanionChat(props) {
  return (
    <CompanionSession
      key={`${props.mode}:${props.user.id}:${historyScope(props.user)}`}
      {...props}
    />
  );
}
function CompanionSession({
  data,
  user,
  date,
  mode,
  isPhone,
  onAction,
  onChangeReview,
  onLearn,
  learned = [],
  guideScan,
  onGuideScanClose,
  openRequested,
  onOpenRequestHandled,
  launcherHost,
  onOpenReportRecords,
}) {
  const key = `daywell-companion:${mode}:${user.id}`;
  const [look, setLook] = useCompanionLook();
  const [history, setHistory] = useState(() =>
    readCompanionHistory(read(historyKey(key), ''), user)
  );
  const historyRef = useRef(history);
  const [sessionId, setSessionId] = useState(() => randomId()),
    [storageError, setStorageError] = useState(false),
    [restored, setRestored] = useState(false);
  const [viewport, setViewport] = useState({
    height: window.visualViewport?.height || window.innerHeight,
    top: 0,
    gap: 0,
    keyboard: false,
  });
  const [compact, setCompact] = useState(() => window.matchMedia('(max-width:600px)').matches);
  const [voiceSettingsHost, setVoiceSettingsHost] = useState(null);
  useEffect(() => {
    const media = window.matchMedia('(max-width:600px)');
    const update = () => setCompact(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const [preference, setPreference] = useState(() => {
    const value = read(key + ':language', 'auto');
    return ['en', 'ar', 'auto'].includes(value) ? value : 'auto';
  });
  useEffect(() => {
    const select = (event) => {
      setPreference(event.detail);
      save(key + ':language', event.detail);
    };
    window.addEventListener('yawmeh:workspace-language', select);
    return () => window.removeEventListener('yawmeh:workspace-language', select);
  }, [key]);
  const [lastLanguage, setLastLanguage] = useState(() =>
    read(key + ':last-language', document.documentElement.lang === 'ar' ? 'ar' : 'en')
  );
  const [open, setOpen] = useState(false),
    [voiceState, setVoiceState] = useState('idle'),
    [thinking, setThinking] = useState(false),
    [tools, setTools] = useState(null);
  const [seenHelp, setSeenHelp] = useState(() => read(key + ':help-seen', '') === 'yes');
  const learnHeading = useRef(null);
  useEffect(() => {
    if (guideScan) {
      setOpen(true);
      setTools('add');
    }
  }, [guideScan]);
  useEffect(() => {
    if (open && tools === 'learn') learnHeading.current?.focus({ preventScroll: true });
  }, [open, tools]);
  const [useAI, setUseAI] = useState(() => read(key + ':ai', 'on') === 'on'),
    [aiAvailable, setAIAvailable] = useState(false),
    [aiReason, setAIReason] = useState(null),
    [aiNotice, setAINotice] = useState('');
  const remote = useRef(),
    requestGeneration = useRef(0),
    inFlight = useRef(false);
  useEffect(() => {
    if (mode !== 'live') return;
    const controller = new AbortController();
    fetch('/api/companion/ai', { credentials: 'same-origin', signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((r) => {
        if (!controller.signal.aborted) {
          setAIAvailable(!!r?.available);
          setAIReason(r?.reason || (!r ? 'unavailable' : null));
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setAIAvailable(false);
          setAIReason('unavailable');
        }
      });
    return () => controller.abort();
  }, [mode, open]);
  const [text, setText] = useState(''),
    [start, setStart] = useState(date),
    [end, setEnd] = useState(date),
    [messages, setMessages] = useState([]),
    [promptPage, setPromptPage] = useState(0);
  const conversation = useRef(null),
    pending = useRef(null),
    sequence = useRef(0),
    input = useRef(),
    launcher = useRef(),
    log = useRef();
  const language = companionLanguage(preference, text, lastLanguage),
    ar = language === 'ar',
    t = (en, arabic) => (ar ? arabic : en);
  const name = companionName(look, language);
  const state = voiceState !== 'idle' ? voiceState : thinking ? 'thinking' : 'idle';
  const stateLabel = {
    idle: t('Here to help', 'جاهز ساعدك'),
    thinking: t('Thinking…', 'عم حضّر الجواب…'),
    preparing: t('Preparing voice…', 'عم حضّر الصوت…'),
    speaking: t('Speaking…', 'عم احكي…'),
  }[state];
  useEffect(() => {
    if (open && !tools && window.matchMedia('(pointer:fine)').matches) input.current?.focus();
  }, [open]);
  useLayoutEffect(() => {
    const transcript = log.current;
    if (!transcript || transcript.hidden) return;
    const latest = transcript.querySelector(
      thinking ? '.companion-thinking' : '.companion-reply:last-of-type'
    );
    if (!latest) {
      transcript.scrollTop = 0;
      return;
    }
    const showLatest = () => {
      const logRect = transcript.getBoundingClientRect(),
        replyRect = latest.getBoundingClientRect();
      const bottom = transcript.scrollTop + replyRect.bottom - logRect.top;
      transcript.scrollTop = Math.max(
        0,
        bottom -
          transcript.clientHeight +
          Math.min(8, Math.max(0, transcript.clientHeight - replyRect.height))
      );
    };
    showLatest();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(showLatest);
    observer.observe(transcript);
    observer.observe(latest);
    return () => observer.disconnect();
  }, [messages, open, thinking, tools, compact, viewport.height]);
  useEffect(
    () => () => {
      clearTimeout(pending.current);
      remote.current?.abort();
      requestGeneration.current++;
    },
    []
  );
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const update = () =>
      setViewport({
        height: view.height,
        top: Math.max(0, view.offsetTop),
        gap: Math.max(0, window.innerHeight - view.height - view.offsetTop),
        keyboard: view.scale === 1 && view.height < window.innerHeight * 0.78,
      });
    update();
    view.addEventListener('resize', update);
    view.addEventListener('scroll', update);
    return () => {
      view.removeEventListener('resize', update);
      view.removeEventListener('scroll', update);
    };
  }, []);
  useEffect(() => {
    const current = {
      id: sessionId,
      updated: Date.now(),
      messages,
      text,
      context: conversation.current,
      start,
      end,
    };
    const next = rememberConversation(historyRef.current, current);
    historyRef.current = next;
    setHistory(next);
    try {
      localStorage.setItem(historyKey(key), writeCompanionHistory(next, user));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [messages, text, start, end, sessionId]);
  function cancelPending() {
    clearTimeout(pending.current);
    remote.current?.abort();
    remote.current = null;
    requestGeneration.current++;
    inFlight.current = false;
    setThinking(false);
  }
  function newChat() {
    cancelPending();
    setAINotice('');
    conversation.current = null;
    setMessages([]);
    setText('');
    setSessionId(randomId());
    setStart(date);
    setEnd(date);
    setRestored(false);
    setTools(null);
  }
  function restoreChat(saved) {
    cancelPending();
    const restoredLanguage = saved.messages.at(-1)?.language;
    if (restoredLanguage) {
      setLastLanguage(restoredLanguage);
      save(key + ':last-language', restoredLanguage);
    }
    conversation.current = saved.context;
    setMessages(saved.messages);
    setText(saved.text);
    setStart(saved.start);
    setEnd(saved.end);
    setSessionId(saved.id);
    sequence.current = Math.max(0, ...saved.messages.map((m) => m.id));
    setRestored(true);
    setTools(null);
  }
  function deleteChat(id) {
    const next = historyRef.current.filter((s) => s.id !== id);
    historyRef.current = next;
    setHistory(next);
    try {
      localStorage.setItem(historyKey(key), writeCompanionHistory(next, user));
    } catch {
      setStorageError(true);
    }
    if (id === sessionId) newChat();
  }

  function clearDrafts() {
    conversation.current = null;
    setMessages((old) => old.map((m) => ({ ...m, action: undefined, change: undefined })));
  }
  function ask(question, displayQuestion = question, forceLocal = false) {
    if (!question.trim() || thinking || inFlight.current) return;
    if (compact || tools === 'learn' || tools === 'guides') setTools(null);
    inFlight.current = true;
    const generation = ++requestGeneration.current;
    const nextLanguage = companionLanguage(preference, displayQuestion, lastLanguage);
    setLastLanguage(nextLanguage);
    save(key + ':last-language', nextLanguage);
    setThinking(true);
    setText('');
    // Yield once so the activity indicator paints while preparing a local reply.
    pending.current = setTimeout(async () => {
      try {
        const guide = matchWorkspaceGuide(question);
        const help =
          companionHelp(user, question, nextLanguage) ||
          (guide && {
            help: true,
            answer: canUseWorkspaceGuide(guide, user)
              ? guide.title[nextLanguage === 'ar' ? 1 : 0]
              : nextLanguage === 'ar'
                ? 'هالدليل مرتبط بقسم ما عندك صلاحية تستعمله.'
                : 'This guide is for an area your account cannot access.',
          }) ||
          (requestsWorkspaceGuides(question) && {
            help: true,
            answer:
              nextLanguage === 'ar'
                ? 'اختار شو بدّك تتعلّم من قائمة الأدلة.'
                : 'Choose what you’d like to learn from the guide library.',
          });
        const changeRequest = !help && parseCompanionChange(question);
        const report = !help && !changeRequest && companionReportRequest(question, user);
        const prepared = help
          ? { ...help, context: conversation.current }
          : changeRequest
            ? proposeCompanionChange(user, changeRequest, nextLanguage)
            : localCompanion(
                data,
                user,
                report?.command || question,
                date,
                { start, end },
                report ? null : conversation.current
              );
        setAINotice('');
        let result = prepared,
          reply;
        if (mode === 'live' && useAI && aiAvailable && report && !forceLocal) {
          const controller = new AbortController();
          remote.current = controller;
          const timeout = setTimeout(() => controller.abort(), companionRequestTimeoutMs);
          try {
            const response = await fetch('/api/companion/chat', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json' },
              signal: controller.signal,
              body: JSON.stringify({
                question,
                language: nextLanguage,
                avatar: reportAvatar(look),
                start,
                end,
              }),
            });
            if (!response.ok) {
              const failure = await response.json().catch(() => ({}));
              throw Object.assign(
                new Error(
                  failure.code || (response.status === 429 ? 'rate_limited' : 'unavailable')
                ),
                { allowance: failure.allowance }
              );
            }
            const received = await response.json();
            if (generation !== requestGeneration.current) return;
            result = received;
            reply = result;
            if (received.language === 'ar' || received.language === 'en') {
              setLastLanguage(received.language);
              save(key + ':last-language', received.language);
            }
            setAINotice('');
          } catch (error) {
            if (generation !== requestGeneration.current) return;
            setAINotice(
              companionStatusMessage(
                controller.signal.aborted ? 'timeout' : error.message,
                nextLanguage,
                error.allowance
              )
            );
          } finally {
            clearTimeout(timeout);
            if (remote.current === controller) remote.current = null;
          }
        }
        if (generation !== requestGeneration.current) return;
        conversation.current = result.context || null;
        reply ??= presentReply(result, nextLanguage);
        setMessages((old) =>
          [
            ...old.map((m) => ({ ...m, action: undefined, change: undefined })),
            { ...reply, question: displayQuestion, id: ++sequence.current },
          ].slice(-20)
        );
      } finally {
        if (generation === requestGeneration.current) {
          inFlight.current = false;
          setThinking(false);
          pending.current = null;
        }
      }
    }, 80);
  }
  function close() {
    cancelPending();
    pending.current = null;
    setOpen(false);
    setTools(null);
    if (guideScan) onGuideScanClose();
    requestAnimationFrame(() => launcher.current?.focus({ preventScroll: true }));
  }
  function openChat() {
    setOpen(true);
    if (!seenHelp) {
      setSeenHelp(true);
      save(key + ':help-seen', 'yes');
      setTools('learn');
    }
  }
  useEffect(() => {
    if (!openRequested) return;
    openChat();
    onOpenRequestHandled();
  }, [openRequested]);
  function startDraft(type) {
    clearDrafts();
    close();
    onAction(type, {}, language);
  }
  function reviewMessage(message) {
    if (inFlight.current) return;
    close();
    const saved = (_receipt, recordState) => {
      conversation.current = null;
      setMessages((old) =>
        old.map((m) =>
          m.id === message.id
            ? {
                ...m,
                action: undefined,
                change: undefined,
                recordState,
                recordType: message.action?.type,
              }
            : m
        )
      );
    };
    if (message.change) onChangeReview(message.change, message.language, saved);
    else
      onAction(message.action.type, message.action.initial, message.language, saved, () =>
        saved(undefined, 'device')
      );
  }
  const prompts = [
    ['What can I ask?', 'شو فيني اسأل؟'],
    ...(hasAccess(user, 'money')
      ? [
          ['Where is Needs review?', 'وين قائمة المراجعة؟'],
          ['How do I edit a transaction?', 'كيف عدّل معاملة؟'],
        ]
      : []),
    ...(hasAccess(user, 'tasks')
      ? [
          ['Plan my day', 'رتّب يومي'],
          ['I have 15 minutes', 'عندي ١٥ دقيقة'],
          ['What is my next task?', 'شو اعمل هلق؟'],
          ['Show overdue tasks', 'شو المهام المتأخرة؟'],
          ['What have I completed today?', 'شو خلصت اليوم؟'],
          ['Upcoming tasks', 'مهامي الجاي'],
        ]
      : []),
    ...(hasAccess(user, 'money')
      ? [
          ['How can I save more?', 'كيف فيني وفر أكتر؟'],
          ['What are my savings?', 'شو مدخراتي؟'],
          ['Budget status', 'وضع الميزانية'],
          ['Review subscriptions', 'راجع الاشتراكات'],
          ['Compare spending this month', 'قارن مصاريف الشهر'],
        ]
      : []),
    ...(hasAccess(user, 'money')
      ? [
          ['Recent expenses', 'آخر المصاريف'],
          ['Largest expense this month', 'أكبر مصروف هالشهر'],
          ['Which subscriptions are due?', 'شو الاشتراكات المستحقة؟'],
          ['Can you add expenses?', 'ضيف مصروف'],
        ]
      : []),
    ['Weekly report', 'تقرير الأسبوع'],
  ];
  const catalog = currencyCatalog(data.settings);
  function reviewReceipt(result) {
    close();
    onAction('expense', receiptReview(result, catalog, data.entries), language);
  }
  const pageCount = Math.ceil(prompts.length / 3),
    visiblePrompts = prompts.slice((promptPage % pageCount) * 3, (promptPage % pageCount) * 3 + 3);
  const showStarter = !messages.length && !thinking;
  const footerNote = t(
    'Based on your records · You review every draft',
    'حسب سجلاتك · بتراجع كل مسودة قبل الحفظ'
  );
  function toggleTool(tool) {
    if (compact) input.current?.blur();
    setTools(tools === tool ? null : tool);
  }
  const languageTabs = (
    <div
      className="companion-language-tabs"
      role="group"
      aria-label={t('Reply language', 'لغة الرد')}
    >
      {[
        ['en', 'English'],
        ['ar', 'عربي'],
        ['auto', t('Auto', 'تلقائي')],
      ].map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={preference === value}
          onClick={() => {
            setPreference(value);
            save(key + ':language', value);
          }}
        >
          {label}
        </button>
      ))}
      {!isPhone && <small>{t('Your everyday companion', 'رفيق نهارك')}</small>}
    </div>
  );
  const aiNotes = (
    <>
      {mode === 'live' && useAI && aiAvailable && tools !== 'settings' && (
        <small className="companion-chat-note">
          {t(
            'AI recommendations are on for supported reports. Google receives report figures and dates.',
            'اقتراحات الذكاء الاصطناعي مفعّلة للتقارير المدعومة. Google بياخد أرقام وتواريخ من التقرير.'
          )}
        </small>
      )}
      {mode === 'live' && useAI && !aiAvailable && aiReason && (
        <small className="companion-chat-note" role="status">
          {companionStatusMessage(aiReason, language)}
        </small>
      )}
    </>
  );
  const settingsPanel = (
    <section className="companion-tools companion-settings">
      {compact && languageTabs}
      <label>
        {t('Customize assistant appearance', 'خصّص شكل المساعد')}
        <select
          value={assistantLooks.some((option) => option.id === look) ? look : 'logo'}
          onChange={(event) => setLook(event.target.value)}
        >
          {assistantLooks.map((option) => (
            <option key={option.id} value={option.id}>
              {ar ? option.ar : option.label}
            </option>
          ))}
        </select>
      </label>
      <label className="companion-motion-option">
        <input
          type="checkbox"
          disabled={!aiAvailable || mode !== 'live'}
          checked={useAI && aiAvailable && mode === 'live'}
          onChange={(e) => {
            cancelPending();
            setUseAI(e.target.checked);
            save(key + ':ai', e.target.checked ? 'on' : 'off');
            setAINotice('');
          }}
        />
        {t('Gemini recommendations for reports', 'اقتراحات Gemini للتقارير')}
      </label>
      <small>
        {aiAvailable
          ? t(
              'Google receives figures and dates for supported reports. Private record names, drafts, and chat history stay in Yawmeh. Daily and shared monthly limits apply.',
              'Google بياخد أرقام وتواريخ من التقارير المدعومة. أسامي السجلّات الخاصّة والمسودّات والمحادثات بتضلّ بيومِه. في حد يومي وحد شهري مشترك.'
            )
          : companionStatusMessage(aiReason || 'unavailable', language)}
      </small>
      {(compact || !showStarter) && <small>{footerNote}</small>}
      {compact && (
        <>
          {aiNotes}
          <div ref={setVoiceSettingsHost} />
        </>
      )}
    </section>
  );
  const promptButtons = (
    <div className="companion-prompts">
      {visiblePrompts.map(([question, label]) => (
        <button
          type="button"
          key={question}
          disabled={thinking}
          onClick={() => ask(question, ar ? label : question)}
        >
          {ar ? label : question}
        </button>
      ))}
      {pageCount > 1 && (
        <button
          type="button"
          className="companion-more-prompts"
          aria-label={t('More suggestions', 'اقتراحات إضافية')}
          onClick={() => setPromptPage((p) => p + 1)}
        >
          <RotateCw size={14} />
        </button>
      )}
    </div>
  );
  const guideChips = (
    <div className="companion-guide-actions">
      <button
        type="button"
        className="secondary companion-guide-chip"
        onClick={() => setTools('learn')}
      >
        {t('Help me learn', 'ساعدني على التعلّم')}
      </button>
      <button
        type="button"
        className="secondary companion-guide-chip"
        aria-expanded={tools === 'guides'}
        onClick={() => setTools(tools === 'guides' ? null : 'guides')}
      >
        {t('Browse all guides', 'شوف كلّ الأدلة')}
      </button>
    </div>
  );
  const toolButtons = (
    <div className="companion-bottom-tools">
      <button
        type="button"
        aria-expanded={tools === 'examples'}
        onClick={() => setTools(tools === 'examples' ? null : 'examples')}
      >
        <FileText size={15} />
        {t('Examples', 'أمثلة')}
      </button>
      <button
        type="button"
        aria-expanded={tools === 'history'}
        onClick={() => setTools(tools === 'history' ? null : 'history')}
      >
        <History size={15} />
        {t('Recent chats', 'آخر المحادثات')}
      </button>
      <button
        type="button"
        aria-expanded={tools === 'add'}
        onClick={() => setTools(tools === 'add' ? null : 'add')}
      >
        <Plus size={15} />
        {t('Quick add', 'إضافة')}
      </button>
      <button
        type="button"
        aria-expanded={tools === 'dates'}
        onClick={() => setTools(tools === 'dates' ? null : 'dates')}
      >
        <CalendarDays size={15} />
        {t('Date range', 'فترة التقرير')}
      </button>
    </div>
  );
  const panels = (
    <>
      {tools === 'history' && (
        <section
          className="companion-tools companion-history"
          aria-label={t('Recent chats', 'المحادثات الأخيرة')}
        >
          <div className="companion-history-heading">
            <strong>{t('Recent chats', 'المحادثات الأخيرة')}</strong>
            {history.length > 0 && (
              <button type="button" onClick={newChat}>
                <MessageSquarePlus size={15} />
                {t('New chat', 'محادثة جديدة')}
              </button>
            )}
          </div>
          <small>
            {t(
              'Saved on this browser for 30 days. Previous answers are snapshots.',
              'محفوظة بهالمتصفح لـ٣٠ يوم. الأجوبة السابقة بتعكس وقت السؤال.'
            )}
          </small>
          {history.length ? (
            history.map((saved) => (
              <div className="companion-history-row" key={saved.id}>
                <button type="button" onClick={() => restoreChat(saved)}>
                  <strong dir="auto">
                    {saved.messages[0]?.question ||
                      saved.text ||
                      t('Unfinished chat', 'محادثة غير مكتملة')}
                  </strong>
                  <small>
                    {friendlyTimestamp(saved.updated, language, { showTime: false })} ·{' '}
                    {saved.context?.draft
                      ? t('Unfinished draft', 'مسودة غير محفوظة')
                      : t('Conversation', 'محادثة')}
                  </small>
                </button>
                <button
                  type="button"
                  aria-label={t('Delete chat', 'حذف المحادثة')}
                  onClick={() => deleteChat(saved.id)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))
          ) : (
            <div className="empty actionable-empty">
              <Character look={look} className="empty-character" />
              <p>{t('No saved chats yet.', 'ما في محادثات محفوظة بعد.')}</p>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  newChat();
                  input.current?.focus();
                }}
              >
                {t('New chat', 'محادثة جديدة')}
              </button>
            </div>
          )}
        </section>
      )}
      {tools === 'examples' && (
        <CompanionExamples
          user={user}
          language={language}
          text={text}
          onChoose={(example) => {
            setText(example);
            setTools(null);
            input.current?.focus();
          }}
        />
      )}
      {tools === 'learn' && (
        <section
          className="companion-tools companion-learn"
          aria-labelledby="companion-learn-title"
        >
          <h2 id="companion-learn-title" tabIndex={-1} ref={learnHeading}>
            {t(
              `Hi, I’m ${name}. What would you like to learn?`,
              `أهلا، أنا ${name}. شو بدك تتعلّم؟`
            )}
          </h2>
          <div className="companion-learn-options">
            {availableLearningTopics(user, mode).map(([id, en, arabic]) => (
              <button
                className="secondary"
                type="button"
                key={id}
                onClick={() => {
                  close();
                  onLearn?.(id);
                }}
              >
                {learned.includes(id) && (
                  <>
                    <Check size={16} aria-hidden="true" />
                    <span className="sr-only">{t('Completed', 'مكتمل')} </span>
                  </>
                )}
                {ar ? arabic : en}
              </button>
            ))}
            <button
              className="secondary"
              type="button"
              onClick={() => {
                setTools(null);
                input.current?.focus();
              }}
            >
              {t('Just ask me', 'اسألني مباشرةً')}
            </button>
          </div>
        </section>
      )}
      {tools === 'guides' && (
        <WorkspaceGuideCatalog
          user={user}
          language={language}
          learned={learned}
          onSelect={(id) => {
            close();
            onLearn('guide:' + id);
          }}
        />
      )}
    </>
  );
  const entryTools = (
    <>
      {tools === 'add' && (
        <section
          className="companion-tools companion-add-grid"
          aria-label={t('Quick add', 'إضافة سريعة')}
        >
          {Object.entries(actionNames)
            .filter(([type]) => hasAccess(user, type === 'task' ? 'tasks' : 'money'))
            .map(([type, names]) => (
              <button type="button" key={type} onClick={() => startDraft(type)}>
                <Plus size={14} />
                {names[ar ? 1 : 0]}
              </button>
            ))}
        </section>
      )}
      {tools === 'add' && mode === 'live' && hasAccess(user, 'money') && (
        <ReceiptScan
          available={aiAvailable}
          busy={thinking}
          language={language}
          categories={workspaceMoneyCategories(data)}
          onReview={reviewReceipt}
        />
      )}
      {tools === 'dates' && (
        <form
          className="companion-date-form"
          onSubmit={(e) => {
            e.preventDefault();
            setTools(null);
            ask(
              'Report for selected dates',
              t('Report for selected dates', 'تقرير للفترة المختارة')
            );
          }}
        >
          <label>
            {t('From', 'من')}
            <FriendlyDateInput
              language={language}
              required
              value={start}
              max={end}
              onChange={(e) => setStart(e.target.value)}
            />
          </label>
          <label>
            {t('Through', 'إلى')}
            <FriendlyDateInput
              language={language}
              required
              value={end}
              min={start}
              onChange={(e) => setEnd(e.target.value)}
            />
          </label>
          <button type="submit" disabled={thinking}>
            {t('Report', 'تقرير')}
          </button>
        </form>
      )}
    </>
  );
  const launchButton = (
    <button
      ref={launcher}
      data-tour="companion-launcher"
      className={`companion-launcher${state === 'speaking' ? ' is-speaking' : ''}`}
      aria-label={
        open ? t('Close companion chat', 'إغلاق المحادثة') : t('Open Companion', 'افتح المساعد')
      }
      aria-expanded={open}
      onClick={() => (open ? close() : openChat())}
    >
      <Character state={state} look={look} portrait={isPhone} />
      <span className="companion-launcher-label">
        {state === 'idle'
          ? open
            ? t('Close', 'إغلاق')
            : t('Ask ' + name, 'اسأل ' + name)
          : stateLabel}
      </span>
    </button>
  );
  return (
    <div
      className={`companion-dock companion-state-${state}`}
      style={{
        '--companion-accent': avatar.color,
        '--companion-viewport-height': viewport.height + 'px',
        '--companion-viewport-top': viewport.top + 'px',
        '--companion-keyboard-gap': viewport.gap + 'px',
      }}
    >
      {open && (
        <section
          className={
            'companion-chat-panel companion-redesign' +
            (viewport.keyboard ? ' companion-keyboard-open' : '')
          }
          data-conversation={showStarter ? 'starter' : 'active'}
          role="dialog"
          aria-label={t(`${name} companion chat`, `محادثة مع ${name}`)}
          dir={ar ? 'rtl' : 'ltr'}
          lang={ar ? 'ar' : 'en'}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              tools ? setTools(null) : close();
            }
          }}
        >
          <header className="companion-panel-header">
            <div className="companion-header-avatar">
              <Character state={state} look={look} portrait={isPhone} />
            </div>
            <div className="companion-header-title">
              <strong>{name}</strong>
              {isPhone && !compact && (
                <small className="companion-header-tagline">
                  {t('Your everyday companion', 'رفيق نهارك')}
                </small>
              )}
              <small className="companion-header-status" role="status">
                <i />
                {stateLabel}
              </small>
            </div>
            <button
              type="button"
              aria-label={t('Companion settings', 'إعدادات المساعد')}
              aria-expanded={tools === 'settings'}
              onClick={() => toggleTool('settings')}
            >
              <Settings2 size={19} />
            </button>
            <button
              type="button"
              aria-label={t('Close companion chat', 'إغلاق المحادثة')}
              onClick={close}
            >
              <X size={20} />
            </button>
          </header>
          {compact ? (
            tools && (
              <div className="companion-tool-view">
                <button
                  type="button"
                  className="text-button companion-tool-back"
                  onClick={() => setTools(null)}
                >
                  {t('Back', 'رجوع')}
                </button>
                {tools === 'more' && (
                  <>
                    {toolButtons}
                    {guideChips}
                  </>
                )}
                {tools === 'settings' && settingsPanel}
                {panels}
                {entryTools}
              </div>
            )
          ) : (
            <>
              {languageTabs}
              {tools === 'settings' && settingsPanel}
              {showStarter && aiNotes}
              {panels}
            </>
          )}
          <div
            className="companion-chat-log"
            ref={log}
            hidden={
              compact
                ? !!tools
                : tools === 'history' ||
                  tools === 'examples' ||
                  tools === 'learn' ||
                  tools === 'guides'
            }
            role="log"
            aria-label={t('Conversation', 'المحادثة')}
            aria-live="polite"
            aria-busy={thinking}
          >
            {restored && (
              <p className="companion-restored-note">
                {t(
                  'Reopened chat · Previous answers show saved snapshots. New questions use your current records. Review dates before saving an unfinished draft.',
                  'محادثة سابقة · الأجوبة القديمة بتعكس وقت السؤال. الأسئلة الجديدة بتستعمل سجلاتك الحالية. راجع التواريخ قبل حفظ أي مسودة.'
                )}
              </p>
            )}
            {!messages.length && (
              <div className="companion-welcome">
                <span className="companion-eyebrow">
                  {t('A LITTLE CLARITY, EVERY DAY', 'شوي وضوح، كل يوم')}
                </span>
                <h2>{t(`Hi, I’m ${name}.`, `أهلا، أنا ${name}.`)}</h2>
                <small>
                  {t(
                    'Plan your day, check your money, or prepare something to add.',
                    'رتّب نهارك، راجع مصاريك، أو حضّر عملية جديدة.'
                  )}
                </small>
              </div>
            )}
            {messages.map((message, i) => (
              <React.Fragment key={i}>
                <div className="companion-question" dir="auto">
                  <span className="sr-only">{t('You', 'أنت')}: </span>
                  {message.question}
                </div>
                <Reply
                  current={date}
                  notice={i === messages.length - 1 ? aiNotice : null}
                  message={message}
                  look={look}
                  catalog={catalog}
                  t={t}
                  user={user}
                  busy={thinking}
                  onChoose={
                    i === messages.length - 1 && !thinking
                      ? (question, label) => ask(question, label, true)
                      : undefined
                  }
                  mode={mode}
                  onLearn={(id) => {
                    close();
                    onLearn('guide:' + id);
                  }}
                  onBrowse={() => setTools('guides')}
                  onOpenReportRecords={(target) => {
                    close();
                    onOpenReportRecords(target);
                  }}
                  onReview={() => reviewMessage(message)}
                  onDismiss={() => {
                    if (inFlight.current) return;
                    conversation.current = null;
                    setMessages((old) =>
                      old.map((m, index) =>
                        index === i
                          ? { ...m, action: undefined, change: undefined, dismissed: true }
                          : m
                      )
                    );
                    input.current?.focus();
                  }}
                />
              </React.Fragment>
            ))}
            {thinking && (
              <div className="companion-thinking">
                <span />
                <span />
                <span />
                <small>{stateLabel}</small>
              </div>
            )}
            {compact && showStarter && (
              <>
                {promptButtons}
                {guideChips}
              </>
            )}
          </div>
          {!compact && (
            <>
              {showStarter && tools !== 'learn' && tools !== 'guides' && promptButtons}
              {guideChips}
              {toolButtons}
              {entryTools}
            </>
          )}
          <div className="companion-composer" hidden={tools === 'guides'}>
            <CompanionVoice
              compact={compact}
              settingsHost={compact ? voiceSettingsHost : null}
              key={sessionId}
              storageKey={key}
              mode={mode}
              avatar={avatar.id}
              conversationId={sessionId}
              onStateChange={setVoiceState}
              response={messages.at(-1)}
              language={language}
              busy={thinking}
            />
            <form
              className="companion-chat-input"
              onSubmit={(e) => {
                e.preventDefault();
                ask(text);
              }}
            >
              {compact && (
                <button
                  type="button"
                  className="companion-more-tools"
                  aria-expanded={Boolean(tools && tools !== 'settings')}
                  onClick={() => toggleTool('more')}
                >
                  <MoreHorizontal size={18} aria-hidden="true" />
                  {t('More', 'المزيد')}
                </button>
              )}
              <label className="sr-only" htmlFor="companion-question">
                {t('Ask your companion', 'اسأل مساعدك')}
              </label>
              <input
                id="companion-question"
                dir="auto"
                ref={input}
                value={text}
                maxLength={1000}
                onChange={(e) => setText(e.target.value)}
                placeholder={t('What’s on your mind?', 'شو ببالك؟')}
              />
              <button
                disabled={!text.trim() || thinking}
                type="submit"
                aria-label={t('Send message', 'إرسال الرسالة')}
              >
                <ArrowUp size={19} />
              </button>
            </form>
          </div>
          {((!compact && showStarter) || storageError) && (
            <small className="companion-chat-note">
              {storageError
                ? t('Chat could not be saved in this browser.', 'ما قدرنا نحفظ المحادثة بهالمتصفح.')
                : footerNote}
            </small>
          )}
        </section>
      )}
      {launcherHost ? createPortal(launchButton, launcherHost) : launchButton}
    </div>
  );
}
