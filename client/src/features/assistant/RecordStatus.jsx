import React from 'react';
import { BadgeCheck, FileText, HardDrive } from 'lucide-react';
import { workspaceText } from '../../lib/workspace-text.js';
import './record-status.css';

const states = {
  draft: [FileText, 'Draft to review'],
  device: [HardDrive, 'Saved on this device'],
  workspace: [BadgeCheck, 'Saved to workspace'],
};

export function RecordStatus({ state = 'draft', language, draftCount, onReview }) {
  const t = workspaceText(language);
  const [Icon, label] = states[state];
  if (state === 'draft' && draftCount === 0) return null;
  if (state === 'draft' && draftCount && onReview)
    return (
      <button type="button" className="record-status" data-record-status={state} onClick={onReview}>
        <Icon size={16} aria-hidden="true" />
        {t('Saved drafts ({count}) · Review', { count: draftCount })}
      </button>
    );
  return (
    <span className="record-status" data-record-status={state}>
      <Icon size={16} aria-hidden="true" />
      {state === 'draft' && draftCount
        ? t('Saved drafts ({count})', { count: draftCount })
        : t(label)}
    </span>
  );
}
