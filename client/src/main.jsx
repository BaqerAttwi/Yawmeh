import './styles/tokens.css';
import './lib/theme.js';
import React, { lazy } from 'react';
import './lib/install.js';
import { createRoot } from 'react-dom/client';
import './styles/styles.css';
import './styles/access.css';
import './styles/workspace.css';
import { AuthGate } from './features/auth/Auth.jsx';
import { WorkspaceLoading } from './features/auth/WorkspaceLoading.jsx';
import { applyPalette, getPalette } from './lib/palette.js';
import { ErrorBoundary, LazySection } from './components/ErrorBoundary.jsx';
import { recoverableImport, reloadOnceForChunk } from './lib/chunk-recovery.js';
import { reportClientError } from './lib/client-errors.js';

applyPalette(getPalette());

let workspaceModule;
function loadWorkspace() {
  return (workspaceModule ??= recoverableImport(() => import('./app/App.jsx')).catch((error) => {
    workspaceModule = undefined;
    throw error;
  }));
}
const App = lazy(loadWorkspace);
const prepareWorkspace = () => {
  void loadWorkspace().catch(() => {});
};

window.addEventListener('error', (event) => reportClientError(event.error, 'Window'));
window.addEventListener('unhandledrejection', (event) =>
  reportClientError(event.reason, 'Promise')
);
window.addEventListener('vite:preloadError', (event) => {
  reportClientError(event.payload, 'ChunkLoader');
  reloadOnceForChunk();
});

createRoot(document.getElementById('root'), { onCaughtError: () => {} }).render(
  <ErrorBoundary component="App">
    <AuthGate prepareWorkspace={prepareWorkspace}>
      {(session) => (
        <LazySection component="Workspace" fallback={<WorkspaceLoading />}>
          <App key={session.mode + session.user.id} session={session} />
        </LazySection>
      )}
    </AuthGate>
  </ErrorBoundary>
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
