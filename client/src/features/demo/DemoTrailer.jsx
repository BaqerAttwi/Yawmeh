import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  X,
  Check,
  Plus,
  Mail,
  Wallet,
  ShieldCheck,
  CheckSquare,
  Sparkles,
  Grid3X3,
} from 'lucide-react';
const scenes = [
  {
    title: 'Your apps. Your access.',
    caption:
      'Create an account with your email or Google. New accounts stay inactive until the owner grants access. Your owner chooses which apps you can use.',
    icon: ShieldCheck,
    label: '01 · SIGN IN',
    kind: 'access',
  },
  {
    title: 'One place for your next small win.',
    caption:
      'Open Tasks, press Add task, give it a name, pick a category and choose a due date. Set a priority so you know what needs your attention.',
    icon: Plus,
    label: '02 · MAKE A PLAN',
    kind: 'task',
  },
  {
    title: 'Let a reminder do the remembering.',
    caption:
      'Choose an optional email reminder date when creating a task. Add your reminder email in Settings. Email delivery needs the server’s email setup.',
    icon: Mail,
    label: '03 · GET A NUDGE',
    kind: 'reminder',
  },
  {
    title: 'Tick it off. See your progress.',
    caption:
      'Click the checkbox beside a finished task. Your totals and progress chart update. Click it again if you need to reopen the task.',
    icon: CheckSquare,
    label: '04 · SMALL WINS',
    kind: 'complete',
  },
  {
    title: 'Give your money a simple plan.',
    caption:
      'With Money access, record $700 of income and put $300 into savings. That leaves $400 to spend. Log purchases and keep a reason for every savings withdrawal.',
    icon: Wallet,
    label: '05 · MAKE ROOM',
    kind: 'money',
  },
  {
    title: 'A little guidance, whenever you need it.',
    caption:
      'Use the sidebar to switch between your allowed apps. Tap your free companion to review your records or prepare a draft. No paid API is needed.',
    icon: Sparkles,
    label: '06 · YOUR EVERYDAY',
    kind: 'apps',
  },
];
export function DemoTrailer({ close }) {
  const dialog = useRef(),
    [index, setIndex] = useState(0),
    [playing, setPlaying] = useState(false);
  useEffect(() => {
    dialog.current.showModal();
    setPlaying(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, []);
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      if (index === scenes.length - 1) setPlaying(false);
      else setIndex(index + 1);
    }, 7000);
    return () => clearTimeout(timer);
  }, [index, playing]);
  const scene = scenes[index],
    Icon = scene.icon;
  function move(next) {
    setPlaying(false);
    setIndex(next);
  }
  return (
    <dialog
      className="trailer-dialog"
      ref={dialog}
      aria-label="yawmeh.me demo walkthrough"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="trailer-top">
        <span>
          <Play size={15} />
          THE YAWMEH.ME DEMO
        </span>
        <button className="icon-button" onClick={close} aria-label="Close demo">
          <X size={20} />
        </button>
      </div>
      <div className="trailer-stage" key={scene.kind}>
        <span className="trailer-scene-icon">
          <Icon size={28} />
        </span>
        {scene.kind === 'access' ? (
          <div className="trailer-access">
            <div>
              <ShieldCheck size={18} />
              <strong>Admin chooses your apps</strong>
            </div>
            {['Money', 'Tasks'].map((app, i) => (
              <div key={app}>
                <span className={'mini-check ' + (i === 2 ? 'unchecked' : '')}>
                  {i < 2 && <Check size={14} />}
                </span>
                <span>{app}</span>
                <small>{i < 2 ? 'Access granted' : 'Not selected'}</small>
              </div>
            ))}
          </div>
        ) : scene.kind === 'task' ? (
          <div className="trailer-task">
            <span className="eyebrow">NEW TASK</span>
            <strong>Finish my portfolio homepage</strong>
            <div>
              <span>Work · Due today</span>
              <span className="badge high">High priority</span>
            </div>
            <span className="trailer-fake-button">
              <Plus size={14} />
              Save task
            </span>
          </div>
        ) : scene.kind === 'reminder' ? (
          <div className="trailer-task">
            <Mail size={28} />
            <span className="eyebrow">A FRIENDLY REMINDER</span>
            <strong>Your task is waiting for you.</strong>
            <p>Finish my portfolio homepage</p>
            <small>To: your reminder email</small>
          </div>
        ) : scene.kind === 'complete' ? (
          <div className="trailer-complete">
            <div className="demo-ring">
              <span>
                3 / 4<small>tasks completed</small>
              </span>
            </div>
            <div>
              <Check size={16} />
              <span>Finish my portfolio homepage</span>
            </div>
          </div>
        ) : scene.kind === 'money' ? (
          <div className="trailer-money">
            <div>
              <small>Income</small>
              <strong>$700</strong>
            </div>
            <span>↓</span>
            <section>
              <div>
                <small>Spending</small>
                <strong>$400</strong>
              </div>
              <div>
                <small>Savings</small>
                <strong>$300</strong>
              </div>
            </section>
          </div>
        ) : (
          <div className="trailer-apps">
            <Grid3X3 size={23} />
            <div>
              {[
                [Wallet, 'Money'],
                [CheckSquare, 'Tasks'],
                [Sparkles, 'Local companion'],
              ].map(([App, label]) => (
                <span key={label}>
                  <App size={24} />
                  {label}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="trailer-copy" aria-live={playing ? 'off' : 'polite'}>
        <span className="eyebrow">{scene.label}</span>
        <h2>{scene.title}</h2>
        <p>{scene.caption}</p>
      </div>
      <div className="trailer-timeline">
        {scenes.map((s, i) => (
          <button
            key={s.kind}
            onClick={() => move(i)}
            className={i === index ? 'current' : i < index ? 'watched' : ''}
            aria-label={`Scene ${i + 1}: ${s.title}`}
            aria-current={i === index ? 'step' : undefined}
          />
        ))}
      </div>
      <div className="trailer-controls">
        <button
          className="secondary"
          onClick={() => {
            if (index === scenes.length - 1 && !playing) setIndex(0);
            setPlaying(!playing);
          }}
        >
          {playing ? (
            <Pause size={15} />
          ) : index === scenes.length - 1 ? (
            <RotateCcw size={15} />
          ) : (
            <Play size={15} />
          )}{' '}
          {playing ? 'Pause' : index === scenes.length - 1 ? 'Replay' : 'Play'}
        </button>
        <span>
          {index + 1} / {scenes.length} · Guided demo
        </span>
        <div>
          <button
            className="icon-button"
            aria-label="Previous scene"
            disabled={index === 0}
            onClick={() => move(index - 1)}
          >
            <ChevronLeft size={21} />
          </button>
          <button
            className="icon-button"
            aria-label="Next scene"
            disabled={index === scenes.length - 1}
            onClick={() => move(index + 1)}
          >
            <ChevronRight size={21} />
          </button>
        </div>
      </div>
      <small className="trailer-disclaimer">
        Illustrative sample screens. This demo doesn’t change your records.
      </small>
    </dialog>
  );
}
