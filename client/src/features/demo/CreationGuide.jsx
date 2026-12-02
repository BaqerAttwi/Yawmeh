import React, { useState } from 'react';
import { CircleHelp } from 'lucide-react';
import { formGuideSteps } from './form-guide-steps.js';
import { GuideAvatar } from './GuideAvatar.jsx';
import './creation-guide.css';

export function CreationGuide({ kind, language = 'en' }) {
  const [open, setOpen] = useState(false);
  const ar = language === 'ar';
  const steps = formGuideSteps[kind];
  if (!steps) return null;
  const label = ar ? 'دليل الخطوات' : 'Step-by-step guide';
  return (
    <section className="creation-guide">
      <button
        type="button"
        className="text-button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <CircleHelp size={15} />
        {label}
      </button>
      {open && (
        <div>
          <div className="form-guide-steps">
            <GuideAvatar />
            <ol>
              {steps.map(([en, arabic]) => (
                <li key={en}>{ar ? arabic : en}</li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </section>
  );
}
