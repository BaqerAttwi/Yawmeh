import React from 'react';

export const guideVideos = [
  ['getting-started', 'Full tour', 'جولة كاملة'],
  ['record-money', 'Money and budgets', 'المال والميزانيات', 'money'],
  ['create-task', 'Create a task', 'أضف مهمة', 'tasks'],
  ['receipt', 'Scan and split a receipt', 'امسح إيصالًا وقسّمه', 'money'],
  ['reports', 'Reports', 'التقارير', 'reports'],
];

export function GuideVideo({ id, language = 'en' }) {
  const ar = language === 'ar',
    locale = ar ? 'ar' : 'en';
  const video = guideVideos.find(([key]) => key === id);
  const source = `/guides/${id}.${locale}`;
  return (
    <video
      key={source}
      controls
      playsInline
      preload="none"
      poster={source + '.webp'}
      aria-label={video[ar ? 2 : 1]}
    >
      <source src={source + '.mp4'} type="video/mp4" />
      <track
        kind="captions"
        src={source + '.vtt'}
        srcLang={locale}
        label={ar ? 'العربية' : 'English'}
        default
      />
    </video>
  );
}
