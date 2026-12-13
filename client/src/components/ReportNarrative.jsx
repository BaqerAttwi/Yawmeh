import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ThumbsDown, ThumbsUp } from 'lucide-react';
import {
  companionRequestTimeoutMs,
  companionStatusMessage,
} from '../../../shared/companion-status.js';
import { useCompanionLook } from '../features/assistant/CompanionLook.jsx';
import './report-narrative.css';
import { ProBadge, usePlan } from '../features/plans/Plans.jsx';

export function reportAvatar(look) {
  return ['sage', 'nova', 'pip'].includes(look) ? look : 'sage';
}

function readVotes(key) {
  try {
    return Object.entries(JSON.parse(localStorage.getItem(key) || '{}'));
  } catch {
    return [];
  }
}

function ReportVote({ reportId, token, account, t }) {
  const key = 'yawmeh:report-votes:' + account;
  const [vote, setVote] = useState(() => new Map(readVotes(key)).get(reportId));
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  async function choose(value) {
    setPending(true);
    setFailed(false);
    try {
      const response = await fetch('/api/companion/report-feedback', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reportId, token, vote: value }),
      });
      if (!response.ok) throw new Error('feedback_failed');
      setVote(value);
      const votes = new Map(readVotes(key));
      votes.delete(reportId);
      votes.set(reportId, value);
      try {
        localStorage.setItem(key, JSON.stringify(Object.fromEntries([...votes].slice(-100))));
      } catch {}
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }
  return (
    <div
      className="ai-report-feedback"
      role="group"
      aria-label={t('Was this useful?', 'فيدك هالتقرير؟')}
    >
      <span>{t('Was this useful?', 'فيدك هالتقرير؟')}</span>
      <button
        type="button"
        className="secondary"
        aria-pressed={vote === 'up'}
        disabled={pending}
        aria-label={t('Useful', 'مفيد')}
        onClick={() => choose('up')}
      >
        <ThumbsUp size={16} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="secondary"
        aria-pressed={vote === 'down'}
        disabled={pending}
        aria-label={t('Not useful', 'مش مفيد')}
        onClick={() => choose('down')}
      >
        <ThumbsDown size={16} aria-hidden="true" />
      </button>
      {failed && (
        <span role="alert">
          {t('Couldn’t save your vote. Try again.', 'ما قدرنا نحفظ رأيك. جرّب مرّة تانية.')}
        </span>
      )}
    </div>
  );
}

export function ReportNarrative({ answer, language, account, evidence, onOpenRecords }) {
  const t = (en, ar) => (language === 'ar' ? ar : en);
  return (
    <section
      className="ai-report-card"
      data-mood={answer.mood}
      aria-label={t('Report observations', 'ملاحظات عن التقرير')}
    >
      <h3 dir="auto">{answer.headline}</h3>
      <p dir="auto">{answer.story}</p>
      {Boolean(answer.insights?.length) && (
        <div className="ai-report-insights">
          {answer.insights.map((insight) => (
            <details key={insight.factIds[0]}>
              <summary>
                <span dir="auto">{insight.title}</span>
                <ChevronDown size={16} aria-hidden="true" />
              </summary>
              <div className="ai-report-insight">
                <p dir="auto">{insight.text}</p>
                {evidence?.(insight.target)}
                {insight.whatToDo && (
                  <p>
                    <strong>{t('What to do', 'شو تعمل')}</strong> <bdi>{insight.whatToDo}</bdi>
                  </p>
                )}
                {insight.check && (
                  <p>
                    <strong>{t('How to check', 'كيف تتأكّد')}</strong> <bdi>{insight.check}</bdi>
                  </p>
                )}
                {onOpenRecords && (
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => onOpenRecords(insight.target)}
                  >
                    {t('Open matching records', 'افتح السجلّات المطابقة')}
                  </button>
                )}
              </div>
            </details>
          ))}
        </div>
      )}
      {answer.move && (
        <div className="ai-report-move">
          <strong>{t('Your move this week', 'خطوتك هالأسبوع')}</strong>
          <p dir="auto">{answer.move}</p>
        </div>
      )}
      {answer.feedbackToken && (
        <ReportVote
          key={answer.reportId}
          reportId={answer.reportId}
          token={answer.feedbackToken}
          account={account}
          t={t}
        />
      )}
    </section>
  );
}

export function RequestReportNarrative({
  api,
  request,
  language,
  account,
  evidence,
  onOpenRecords,
}) {
  const { guardAI, openUpgrade } = usePlan();
  const t = (en, ar) => (language === 'ar' ? ar : en);
  const [look] = useCompanionLook();
  const [answer, setAnswer] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const active = useRef(null);
  useEffect(() => () => active.current?.abort(), []);

  async function explain() {
    if (active.current || !guardAI()) return;
    const controller = new AbortController();
    active.current = controller;
    setPending(true);
    setError('');
    try {
      const result = await api(
        '/companion/chat',
        'POST',
        {
          question: 'report',
          ...request,
          language: language === 'ar' ? 'ar' : 'en',
          avatar: reportAvatar(look),
        },
        { timeoutMs: companionRequestTimeoutMs, signal: controller.signal }
      );
      if (!result.headline || !result.story || !Array.isArray(result.insights))
        throw new Error(
          t('The explanation was incomplete. Try again.', 'الشرح ما كان كامل. جرّب مرّة تانية.')
        );
      if (!controller.signal.aborted) setAnswer(result);
    } catch (failure) {
      if (!controller.signal.aborted && failure.code !== 'plan_required')
        setError(
          failure.code
            ? companionStatusMessage(failure.code, language, failure.allowance)
            : failure.message
        );
    } finally {
      if (!controller.signal.aborted) {
        active.current = null;
        setPending(false);
      }
    }
  }

  return (
    <section
      className="ai-report-request"
      aria-label={t('AI report explanation', 'شرح التقرير بالذكاء الاصطناعي')}
    >
      <p>
        {t(
          'Gemini receives figures and dates from this report. Private record names stay in Yawmeh.',
          'Gemini بياخد أرقام وتواريخ من هالتقرير. أسامي السجلّات الخاصّة بتضلّ بيومِه.'
        )}
      </p>
      <button type="button" className="secondary" disabled={pending} onClick={explain}>
        {answer
          ? t('Explain again', 'اشرح مرّة تانية')
          : t('Explain with AI', 'اشرح بالذكاء الاصطناعي')}
        <ProBadge />
      </button>
      {pending && <p role="status">{t('Reviewing your records…', 'عم نراجع سجلاتك…')}</p>}
      {error && <p role="alert">{error}</p>}
      {answer?.reason === 'plan_required' && (
        <button type="button" className="secondary" onClick={openUpgrade}>
          {companionStatusMessage(answer.reason, language)}
        </button>
      )}
      {answer && (
        <div aria-live="polite">
          <ReportNarrative
            answer={answer}
            language={language}
            account={account}
            evidence={evidence}
            onOpenRecords={onOpenRecords}
          />
        </div>
      )}
    </section>
  );
}
