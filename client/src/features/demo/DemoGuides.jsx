import React, { useState } from 'react';
import { GuideVideo, guideVideos } from './GuideVideo.jsx';

function GuideClip({ id, title, language }) {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <strong>{title}</strong>
      </summary>
      {open && <GuideVideo id={id} language={language} />}
    </details>
  );
}

export function DemoGuides({ can, language = 'en' }) {
  const ar = language === 'ar';
  return (
    <section className="card demo-guides" aria-label={ar ? 'فيديوهات تعليمية' : 'Video tutorials'}>
      <h2>{ar ? 'تعلّم مع فيديوهات قصيرة' : 'Learn with short videos'}</h2>
      <p>
        {ar
          ? 'شروحات ببيانات تجريبية مع ترجمة قابلة للإيقاف.'
          : 'Sample-data walkthroughs with optional captions.'}
      </p>
      {guideVideos
        .filter(
          ([, , , access]) =>
            !access || (access === 'reports' ? can('money') || can('tasks') : can(access))
        )
        .map(([id, en, arabic]) => (
          <GuideClip key={id} id={id} title={ar ? arabic : en} language={language} />
        ))}
    </section>
  );
}
