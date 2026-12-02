import React, { useEffect, useRef, useState } from 'react';
import { friendlyDate } from '../lib/friendly-date.js';
import './friendly-date-input.css';

export function FriendlyDateInput({
  value,
  defaultValue,
  onChange,
  language = document.documentElement.lang,
  ...props
}) {
  const [edited, setEdited] = useState(null);
  const input = useRef(null);
  useEffect(() => {
    const form = input.current.form;
    const reset = () => setEdited(null);
    form?.addEventListener('reset', reset);
    return () => form?.removeEventListener('reset', reset);
  }, []);
  const displayed = value ?? edited ?? defaultValue;
  return (
    <span className="friendly-date-input" data-filled={Boolean(displayed)} lang={language}>
      <input
        {...props}
        ref={input}
        type="date"
        value={value}
        defaultValue={defaultValue}
        onChange={(event) => {
          setEdited(event.currentTarget.value);
          onChange?.(event);
        }}
      />
      {displayed && (
        <span className="friendly-date-label" aria-hidden="true" dir="auto">
          {friendlyDate(displayed, undefined, language)}
        </span>
      )}
    </span>
  );
}
