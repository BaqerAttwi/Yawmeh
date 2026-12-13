import { readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const backupDirectory = fileURLToPath(new URL('../../../../backups/', import.meta.url));
export const backupPattern = (name) =>
  name + '-\\d{4}-\\d{2}-\\d{2}T\\d{2}-\\d{2}-\\d{2}-\\d{3}Z\\.sql\\.gz';
const marker = '.last-completed-backup';

export function markBackupSuccess(dir = backupDirectory) {
  return writeFile(join(dir, marker), new Date().toISOString(), { mode: 0o600 });
}

export async function backupStatus({
  now = Date.now(),
  dir = backupDirectory,
  database = process.env.MYSQL_DATABASE || 'daywell',
} = {}) {
  if (!/^[a-zA-Z0-9_]+$/.test(database)) return { stale: true, latest: null, completed: null };
  const pattern = new RegExp('^' + backupPattern(database) + '$');
  const files = await readdir(dir, { withFileTypes: true }).catch((error) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  let latest = null;
  for (const file of files) {
    if (!file.isFile() || !pattern.test(file.name)) continue;
    const info = await stat(join(dir, file.name)).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    if (info && (latest === null || info.mtimeMs > latest)) latest = info.mtimeMs;
  }
  const completed = Date.parse(await readFile(join(dir, marker), 'utf8').catch(() => ''));
  return {
    stale: latest === null || now - latest > 36 * 3600000,
    latest,
    completed: Number.isFinite(completed) ? completed : null,
  };
}
