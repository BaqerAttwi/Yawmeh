import { useEffect, useState } from 'react';

export function useRecordReviewViewport() {
  const [viewport, setViewport] = useState(null);
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    function update() {
      setViewport(
        view.scale === 1 && view.height < window.innerHeight * 0.78
          ? { top: view.offsetTop, height: view.height }
          : null
      );
    }
    update();
    view.addEventListener('resize', update);
    view.addEventListener('scroll', update);
    return () => {
      view.removeEventListener('resize', update);
      view.removeEventListener('scroll', update);
    };
  }, []);
  return (
    viewport && {
      '--record-viewport-top': viewport.top + 'px',
      '--record-viewport-height': viewport.height + 'px',
    }
  );
}
