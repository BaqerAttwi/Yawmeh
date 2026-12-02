import React from 'react';
import { Ellipsis, Volume2, Compass } from 'lucide-react';
import './assistant-icon.css';

export const assistantLooks = [
  { id: 'logo', label: 'Yawmeh logo', ar: 'شعار يومِه' },
  { id: 'sage', label: 'Sage', ar: 'سيج' },
  { id: 'nova', label: 'Nova', ar: 'نوفا' },
  { id: 'pip', label: 'Pip', ar: 'بيب' },
];

export function companionName(look, language) {
  if (look === 'logo') return language === 'ar' ? 'يومِه' : 'Yawmeh';
  const option = assistantLooks.find((candidate) => candidate.id === look);
  return option?.[language === 'ar' ? 'ar' : 'label'] || (language === 'ar' ? 'يومِه' : 'Yawmeh');
}

export function Character({ state = 'idle', className = '', look = 'logo', portrait = false }) {
  const artwork =
    look !== 'logo' && assistantLooks.some((option) => option.id === look) ? look : null;
  const Badge =
    state === 'speaking'
      ? Volume2
      : state === 'guide'
        ? Compass
        : ['thinking', 'preparing'].includes(state)
          ? Ellipsis
          : null;
  if (portrait)
    return (
      <i
        aria-hidden="true"
        className="companion-portrait"
        data-state={state}
        data-look={artwork ? 'classic' : 'logo'}
        style={artwork ? { backgroundImage: `url(/characters/${artwork}-wave.webp)` } : undefined}
      >
        {!artwork && (
          <img
            className="assistant-icon-logo"
            src="/branding/yawmeh-logo-64.webp"
            srcSet="/branding/yawmeh-logo-128.webp 2x"
            alt=""
            decoding="async"
          />
        )}
        {Badge && <Badge className="assistant-icon-badge" strokeWidth={2} />}
      </i>
    );
  return (
    <i
      aria-hidden="true"
      className={`assistant-icon ${className}`}
      data-state={state}
      data-look={artwork ? 'classic' : 'logo'}
    >
      {artwork ? (
        <span
          className="assistant-icon-face assistant-icon-artwork"
          style={{ backgroundImage: `url(/characters/${artwork}-wave.webp)` }}
        />
      ) : (
        <img
          className="assistant-icon-face assistant-icon-logo"
          src="/branding/yawmeh-watch-64.webp"
          alt=""
          decoding="async"
        />
      )}
      {Badge && <Badge className="assistant-icon-badge" strokeWidth={2} />}
    </i>
  );
}
