import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { DemoGuides } from './DemoGuides.jsx';

export function TutorialDialog({ can, close, language = 'en' }) {
  const dialog = useRef();
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  const ar = language === 'ar',
    title = ar ? 'فيديوهات تعليمية' : 'Video tutorials';
  return (
    <dialog
      ref={dialog}
      className="tutorial-dialog"
      dir={ar ? 'rtl' : 'ltr'}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <div className="modal-heading">
        <h2>{title}</h2>
        <button
          type="button"
          className="icon-button"
          aria-label={ar ? 'أغلق الفيديوهات' : 'Close video tutorials'}
          onClick={close}
        >
          <X size={20} />
        </button>
      </div>
      <DemoGuides can={can} language={language} />
    </dialog>
  );
}
