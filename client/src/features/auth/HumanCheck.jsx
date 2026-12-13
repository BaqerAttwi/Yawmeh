import React, { useEffect, useRef } from 'react';

export function HumanCheck({ action, language, onToken, onFailure }) {
  const frame = useRef(null);
  useEffect(() => {
    const receive = (event) => {
      if (
        event.origin !== location.origin ||
        event.source !== frame.current?.contentWindow ||
        event.data?.type !== 'yawmeh-human-check'
      )
        return;
      onToken(typeof event.data.token === 'string' ? event.data.token : '');
      if (event.data.failed) onFailure();
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [onToken, onFailure]);
  return (
    <iframe
      className="auth-human-check"
      ref={frame}
      title={language === 'ar' ? 'التأكّد إنّك مش روبوت' : 'Human verification'}
      src={`/api/auth/human-check?action=${action}&lang=${language}`}
    />
  );
}
