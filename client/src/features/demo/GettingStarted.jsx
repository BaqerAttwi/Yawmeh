import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronLeft, Compass, Play, X } from 'lucide-react';
import { GuideAvatar } from './GuideAvatar.jsx';
import { companionName } from '../assistant/Character.jsx';
import { useCompanionLook } from '../assistant/CompanionLook.jsx';
import './creation-guide.css';
import { DemoGuides } from './DemoGuides.jsx';
import {
  gettingStartedSteps,
  guideStepReached,
  guideTopics,
} from '../../../../shared/getting-started.js';
import './getting-started.css';

export function GettingStarted({
  language,
  user,
  page,
  tab,
  overviewTab,
  can,
  open,
  onClose,
  onOpen,
  onNavigate,
  onTourChange,
  onStartRecord,
  firstTask,
  firstIncome,
  onTutorials,
  onTrailer,
}) {
  const [look] = useCompanionLook();
  const name = companionName(look, language);
  const [view, setView] = useState('choices'),
    [index, setIndex] = useState(null),
    [completed, setCompleted] = useState(false);
  const [focus, setFocus] = useState('all');
  const [topic, setTopic] = useState('');
  const dialog = useRef(),
    next = useRef();
  const steps = gettingStartedSteps(user, focus),
    step = index === null ? null : steps[index],
    reached = guideStepReached(step, { page, tab, overviewTab });
  const showDialog = open;
  function dismissGuide() {
    onClose();
  }
  useEffect(() => {
    if (showDialog) {
      setView('choices');
      if (dialog.current && !dialog.current.open) dialog.current.showModal();
    }
  }, [showDialog]);
  useEffect(() => {
    onTourChange(index !== null);
    return () => onTourChange(false);
  }, [index !== null, onTourChange]);
  useEffect(() => {
    if (!step) return;
    const target = document.querySelector(
      `[data-tour="${reached && step.target ? step.target : 'nav-' + step.page}"]`
    );
    target?.classList.add('tour-target');
    const frame = requestAnimationFrame(() =>
      target?.scrollIntoView({
        block: reached && step.target ? 'start' : 'nearest',
        inline: 'nearest',
      })
    );
    const escape = (e) => {
      if (e.key === 'Escape') {
        setIndex(null);
        next.current?.focus();
      }
    };
    document.addEventListener('keydown', escape);
    return () => {
      cancelAnimationFrame(frame);
      target?.classList.remove('tour-target');
      document.removeEventListener('keydown', escape);
    };
  }, [step?.id, reached]);
  function begin(nextTopic) {
    onClose();
    setCompleted(false);
    setFocus(nextTopic);
    setIndex(0);
  }
  function finish() {
    setIndex(null);
    setCompleted(true);
    onOpen();
  }
  return (
    <>
      {showDialog && (
        <dialog
          ref={dialog}
          className="start-here-dialog"
          aria-label="Start here"
          onCancel={(e) => {
            e.preventDefault();
            dismissGuide();
          }}
        >
          <header>
            <span className="eyebrow">YOUR FIRST SMALL STEPS</span>
            <button
              type="button"
              className="icon-button"
              aria-label="Close getting started"
              onClick={dismissGuide}
            >
              <X size={20} />
            </button>
          </header>
          <div className="start-here-intro">
            <GuideAvatar />
            <div>
              <h2>{completed ? 'You know your way around.' : 'Let’s find your starting point.'}</h2>
              <p>
                {completed
                  ? 'Come back any time for a refresher.'
                  : language === 'ar'
                    ? `أنا ${name}. بلّش بالجولة أو شوف الفيديوهات قبل ما تجرّب الخطوات.`
                    : `I’m ${name}. Start with the guided tour, or watch the steps before trying them yourself.`}
              </p>
            </div>
          </div>
          {(firstTask || firstIncome) && (
            <div className="start-topic-buttons">
              {firstTask && (
                <button
                  type="button"
                  className="primary"
                  onClick={() => {
                    dismissGuide();
                    onStartRecord('task');
                  }}
                >
                  Start with Tasks <ArrowRight size={15} />
                </button>
              )}
              {firstIncome && (
                <button
                  type="button"
                  className="primary"
                  onClick={() => {
                    dismissGuide();
                    onStartRecord('income');
                  }}
                >
                  Start with Money <ArrowRight size={15} />
                </button>
              )}
            </div>
          )}
          <div className="start-topic-buttons">
            {can('tasks') && (
              <button type="button" className="secondary" onClick={() => begin('tasks')}>
                All task steps <ArrowRight size={15} />
              </button>
            )}
            {can('money') && (
              <button type="button" className="secondary" onClick={() => begin('money')}>
                All money steps <ArrowRight size={15} />
              </button>
            )}
          </div>
          <div className="start-topic-buttons">
            <label className="field">
              <span>Or choose one topic</span>
              <select value={topic} onChange={(event) => setTopic(event.target.value)}>
                <option value="">Select a topic</option>
                {guideTopics
                  .filter(([, , permission]) => !permission || can(permission))
                  .map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
              </select>
            </label>
            <button
              type="button"
              className="secondary"
              disabled={!topic}
              onClick={() => begin('topic:' + topic)}
            >
              Start topic
            </button>
          </div>
          <div className="start-here-choices">
            <button onClick={() => begin('all')}>
              <Compass size={24} />
              <strong>Guide me step by step</strong>
              <small>
                {can('tasks') && can('money')
                  ? 'Cover Money and Tasks, then finish on Today.'
                  : 'Cover your available features, then finish on Today.'}
              </small>
              <span>
                Start full tour <ArrowRight size={15} />
              </span>
            </button>
            <button
              onClick={() => setView(view === 'videos' ? 'choices' : 'videos')}
              aria-expanded={view === 'videos'}
            >
              <Play size={24} />
              <strong>Watch, then try</strong>
              <small>
                A first-day walkthrough, followed by short task and money tutorials. English / عربي
                captions.
              </small>
              <span>
                {view === 'videos' ? 'Hide videos' : 'Show videos'} <ArrowRight size={15} />
              </span>
            </button>
          </div>
          <div className="button-row">
            {onTutorials && (
              <button className="secondary" onClick={onTutorials}>
                Video tutorials
              </button>
            )}
            {onTrailer && (
              <button className="secondary" onClick={onTrailer}>
                Watch demo
              </button>
            )}
          </div>
          {view === 'videos' && (
            <section className="start-here-videos">
              <h3>Your first day, step by step</h3>
              <p>
                Start in Settings, add your first record, then return to Today. Recorded in a demo
                workspace.
              </p>
              <DemoGuides can={can} language={language} />
            </section>
          )}
          <footer>
            <button className="text-button" onClick={dismissGuide}>
              I’ll explore on my own
            </button>
            <small>Look for the G Guide button in the sidebar or top bar.</small>
          </footer>
        </dialog>
      )}
      {step && (
        <section className="getting-started-coach" aria-label="Guided tour">
          <div className="tour-top">
            <span>
              STEP {index + 1} OF {steps.length}
            </span>
            <button
              className="icon-button"
              aria-label="Pause guided tour"
              onClick={() => setIndex(null)}
            >
              <X size={18} />
            </button>
          </div>
          <div key={step.id} className="tour-body" aria-live="polite" tabIndex={0}>
            <div className="tour-copy">
              <GuideAvatar />
              <div>
                <h2>{step.title}</h2>
                <p className="tour-instruction">
                  {reached ? (
                    <>
                      <Check size={16} /> You’re in the right place.
                    </>
                  ) : (
                    step.instruction
                  )}
                </p>
                <p>{step.explanation}</p>
                {step.example && <p className="tour-example">{step.example}</p>}
              </div>
            </div>
          </div>
          <footer>
            <button
              className="text-button"
              disabled={!index}
              onClick={() => setIndex((i) => i - 1)}
            >
              <ChevronLeft size={15} />
              Back
            </button>
            {!reached ? (
              <button className="primary" onClick={() => onNavigate(step)}>
                Take me there <ArrowRight size={15} />
              </button>
            ) : (
              <button
                ref={next}
                className="primary"
                onClick={() => (index === steps.length - 1 ? finish() : setIndex((i) => i + 1))}
              >
                {index === steps.length - 1 ? 'Finish tour' : 'Next step'} <ArrowRight size={15} />
              </button>
            )}
          </footer>
        </section>
      )}
    </>
  );
}
