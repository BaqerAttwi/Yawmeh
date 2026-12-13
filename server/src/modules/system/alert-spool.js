import { mkdir, open, readdir, readFile, stat, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { today } from '../../../../shared/local-date.js';

const root = fileURLToPath(new URL('../../../../backups/.alerts/', import.meta.url));
const hour = 3600000;

// Share claims across releases, the backup service, and restarts, even when MySQL is down.
export function alertSpool(dir = root) {
  async function claim(name, contents = '') {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    let file;
    try {
      file = await open(join(dir, name), 'wx', 0o600);
      if (contents) await file.writeFile(contents);
      return true;
    } catch (error) {
      if (error.code === 'EEXIST') return false;
      throw error;
    } finally {
      await file?.close();
    }
  }
  return {
    async budget(time, kind) {
      const day = today('Asia/Beirut', new Date(time));
      const browser = kind === 'client_error';
      const prefix = browser ? `quota-browser-${day}` : `quota-${day}`;
      for (let slot = 1; slot <= (browser ? 5 : 20); slot++)
        if (await claim(`${prefix}-${slot}`)) return 'send';
      return (await claim(`${prefix}-overflow`)) ? 'overflow' : 'limited';
    },
    daily: (time, job = 'email') => claim(`summary-${job}-${today('Asia/Beirut', new Date(time))}`),
    async fallback(fingerprint, time) {
      const bucket = Math.floor(time / hour);
      const name = `event-${fingerprint}-${bucket}`;
      const previous = await readFile(
        join(dir, `event-${fingerprint}-${bucket - 1}`),
        'utf8'
      ).catch((error) => {
        if (error.code !== 'ENOENT') throw error;
        return null;
      });
      if (previous && time - Number(previous) < hour) return false;
      return claim(name, String(time));
    },
    async prune(time) {
      await mkdir(dir, { recursive: true, mode: 0o700 });
      for (const item of await readdir(dir, { withFileTypes: true })) {
        if (!item.isFile() || !/^(quota-|summary-|event-)/.test(item.name)) continue;
        const path = join(dir, item.name);
        const info = await stat(path).catch(() => null);
        if (info && time - info.mtimeMs > 3 * 86400000) await unlink(path).catch(() => {});
      }
    },
  };
}
