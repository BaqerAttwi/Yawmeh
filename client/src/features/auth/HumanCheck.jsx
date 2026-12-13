import React, { useEffect, useRef, useState } from 'react';

export function HumanCheck({ action, language, onToken, onFailure }) {
  const frame = useRef(null);
  const [height, setHeight] = useState(65);
  useEffect(() => {
    const receive = (event) => {
      if (
        event.origin !== location.origin ||
        event.source !== frame.current?.contentWindow ||
        event.data?.type !== 'yawmeh-human-check'
      )
        return;
      if (typeof event.data.token === 'string') onToken(event.data.token);
      if ([65, 140].includes(event.data.height)) setHeight(event.data.height);
      if (event.data.failed) onFailure();
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [onToken, onFailure]);
  return (
    <iframe
      className="auth-human-check"
      ref={frame}
      height={height}
      title={language === 'ar' ? 'التأكّد إنّك مش روبوت' : 'Human verification'}
      src={`/api/auth/human-check?action=${action}&lang=${language}`}
    />
  );
}
