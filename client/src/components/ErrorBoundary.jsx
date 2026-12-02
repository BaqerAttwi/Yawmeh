import React, { Component, Suspense } from 'react';
import './error-boundary.css';
import { reportClientError } from '../lib/client-errors.js';

export class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error('[ui-error]', { name: error?.name || 'Error', component: this.props.component });
    reportClientError(error, this.props.component);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const language = this.props.language || document.documentElement.lang;
    const ar = language === 'ar';
    return (
      <section
        className="ui-error-card"
        role="alert"
        lang={ar ? 'ar' : 'en'}
        dir={ar ? 'rtl' : 'ltr'}
      >
        <h2>{ar ? 'صار في مشكلة. حدّث الصفحة.' : 'Something went wrong. Reload the page.'}</h2>
        <button type="button" className="primary" onClick={() => window.location.reload()}>
          {ar ? 'حدّث الصفحة' : 'Reload'}
        </button>
      </section>
    );
  }
}

export function LazySection({ component, language, fallback, children }) {
  return (
    <ErrorBoundary component={component} language={language}>
      <Suspense fallback={fallback}>{children}</Suspense>
    </ErrorBoundary>
  );
}
