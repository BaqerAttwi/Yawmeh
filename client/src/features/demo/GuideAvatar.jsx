import React from 'react';
import { Character } from '../assistant/Character.jsx';
import { useCompanionLook } from '../assistant/CompanionLook.jsx';

export function GuideAvatar() {
  const [look] = useCompanionLook();
  return <Character state="guide" className="guide-avatar" look={look} />;
}
