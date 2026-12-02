import React, { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import {
  canUseWorkspaceGuide,
  guideGroups,
  normalizeGuideText,
  workspaceGuides,
} from './workspace-guides.js';

export function WorkspaceGuideCatalog({ user, language, learned, onSelect }) {
  const ar = language === 'ar',
    t = (en, arabic) => (ar ? arabic : en);
  const [query, setQuery] = useState('');
  const input = useRef(null);
  useEffect(() => {
    input.current?.focus({ preventScroll: true });
  }, []);
  const search = normalizeGuideText(query);
  const guides = workspaceGuides.filter(
    (guide) =>
      canUseWorkspaceGuide(guide, user) &&
      (!search ||
        guide.match.test(search) ||
        guide.title.some((title) => normalizeGuideText(title).includes(search)))
  );
  return (
    <section
      className="companion-tools companion-guides-catalog"
      aria-labelledby="companion-guides-title"
    >
      <h2 id="companion-guides-title">{t('All step-by-step guides', 'كلّ الأدلة خطوة بخطوة')}</h2>
      <label className="field">
        <span>{t('Search guides', 'فتّش بالأدلة')}</span>
        <input
          ref={input}
          dir="auto"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      {!guides.length && (
        <p role="status">{t('No guides match your search.', 'ما في دليل مطابق للبحث.')}</p>
      )}
      {Object.entries(guideGroups).map(([group, title]) => {
        const items = guides.filter((guide) => guide.group === group);
        return (
          items.length > 0 && (
            <section key={group}>
              <h3>{title[ar ? 1 : 0]}</h3>
              <ul>
                {items.map((guide) => (
                  <li key={guide.id}>
                    <button type="button" onClick={() => onSelect(guide.id)}>
                      {learned.includes('guide:' + guide.id) && (
                        <>
                          <Check size={16} aria-hidden="true" />
                          <span className="sr-only">{t('Completed', 'مكتمل')} </span>
                        </>
                      )}
                      {guide.title[ar ? 1 : 0]}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )
        );
      })}
    </section>
  );
}
