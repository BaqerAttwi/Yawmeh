import React, { createContext, useContext, useState } from 'react';
import { assistantLooks, Character } from './Character.jsx';
import './companion-look.css';

const LookContext = createContext(['logo', () => {}]);

export function CompanionLookProvider({ account, children }) {
  const key = account + ':look';
  const [look, setLook] = useState(() => {
    try {
      return assistantLooks.find((option) => option.id === localStorage.getItem(key))?.id || 'logo';
    } catch {
      return 'logo';
    }
  });
  function choose(value) {
    setLook(value);
    try {
      localStorage.setItem(key, value);
    } catch {}
  }
  return <LookContext.Provider value={[look, choose]}>{children}</LookContext.Provider>;
}

export function useCompanionLook() {
  return useContext(LookContext);
}

export function CompanionLook({ language }) {
  const [look, choose] = useCompanionLook();
  const ar = language === 'ar';
  return (
    <section className="card companion-look" aria-labelledby="companion-look-heading">
      <h3 id="companion-look-heading">{ar ? 'شكل المساعد' : 'Companion look'}</h3>
      <div className="companion-look-options" role="group" aria-labelledby="companion-look-heading">
        {assistantLooks.map((option) => (
          <button
            key={option.id}
            type="button"
            className="secondary"
            aria-pressed={look === option.id}
            onClick={() => choose(option.id)}
          >
            <Character look={option.id} />
            <span>{ar ? option.ar : option.label}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
