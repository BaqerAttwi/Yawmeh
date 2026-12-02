import { reportClientError } from './client-errors.js';

const reloadKey = 'yawmeh:chunk-reload';

export function reloadOnceForChunk() {
  try {
    if (window.sessionStorage.getItem(reloadKey)) return;
    window.sessionStorage.setItem(reloadKey, '1');
  } catch {
    // A reload is only safe when the guard survives it.
    return;
  }
  window.location.reload();
}

export function recoverableImport(load) {
  return load().catch((error) => {
    reportClientError(error, 'ChunkLoader');
    reloadOnceForChunk();
    throw error;
  });
}
