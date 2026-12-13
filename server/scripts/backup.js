import 'dotenv/config';
import { execFile, spawn } from 'node:child_process';
import { existsSync, createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, rename, rm, unlink, stat, readdir } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import { createGzip } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import {
  backupDirectory,
  backupPattern,
  markBackupSuccess,
} from '../src/modules/system/backup-status.js';
import { alertOwner } from '../src/modules/system/alerts.js';
import { pool } from '../src/database/connection.js';

const exec = promisify(execFile);

export async function uploadBackup(target, database, env = process.env, run = exec) {
  const remote = env.BACKUP_REMOTE?.trim();
  if (!remote) return;
  const recipient = env.BACKUP_ENCRYPT_TO?.trim();
  if (!recipient) throw new Error('Set BACKUP_ENCRYPT_TO before enabling remote backups.');
  if (!/^[a-zA-Z0-9_][a-zA-Z0-9_. -]*:/.test(remote))
    throw new Error('BACKUP_REMOTE must name an rclone remote.');
  if (!/^[a-zA-Z0-9_]+$/.test(database)) throw new Error('Unsupported database name.');

  const staging = await mkdtemp(resolve(dirname(target), '.remote-'));
  const encrypted = resolve(staging, basename(target) + '.age');
  async function execute(tool, args, failure) {
    // Child-process errors may contain arguments or remote diagnostics. Log a fixed message instead.
    try {
      return await run(tool, args, { windowsHide: true });
    } catch {
      throw new Error(failure);
    }
  }
  try {
    await execute(
      'age',
      ['--encrypt', '--recipient', recipient, '--output', encrypted, target],
      'Backup encryption failed. Verify age is installed and the public recipient is valid.'
    );
    await execute(
      'rclone',
      ['copy', '--', encrypted, remote],
      'Encrypted backup upload failed. Check the rclone remote and its write access.'
    );
    const { stdout } = await execute(
      'rclone',
      ['lsf', '--files-only', '--', remote],
      'Could not list remote backups. Check the rclone remote and its list access.'
    );
    const pattern = new RegExp('^' + backupPattern(database) + '\\.age$');
    const expired = [...new Set(stdout.split(/\r?\n/).filter((file) => pattern.test(file)))]
      .sort()
      .reverse()
      .slice(14);
    const destination = remote.endsWith(':') || remote.endsWith('/') ? remote : remote + '/';
    for (const file of expired) {
      await execute(
        'rclone',
        ['deletefile', '--', destination + file],
        'Could not prune old remote backups. Check the rclone remote and its delete access.'
      );
    }
    console.log('Encrypted backup uploaded. Up to 14 remote copies retained.');
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

export async function backup({ daily = false } = {}) {
  const dir = backupDirectory;
  await mkdir(dir, { recursive: true });
  const database = process.env.MYSQL_DATABASE || 'daywell';
  if (!/^[a-zA-Z0-9_]+$/.test(database)) throw new Error('Unsupported database name.');
  const executable =
    process.env.MYSQLDUMP_PATH ||
    (existsSync('C:/xampp/mysql/bin/mysqldump.exe')
      ? 'C:/xampp/mysql/bin/mysqldump.exe'
      : 'mysqldump');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const target = resolve(dir, `${database}-${stamp}.sql.gz`),
    temporary = target + '.partial';
  // Password travels only in the child environment, never in command-line arguments.
  const child = spawn(
    executable,
    [
      '--host=' + (process.env.MYSQL_HOST || '127.0.0.1'),
      '--port=' + (process.env.MYSQL_PORT || 3306),
      '--user=' + (process.env.MYSQL_USER || 'daywell'),
      '--single-transaction',
      '--quick',
      '--hex-blob',
      '--default-character-set=utf8mb4',
      database,
    ],
    {
      windowsHide: true,
      env: { ...process.env, MYSQL_PWD: process.env.MYSQL_PASSWORD || '' },
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );
  child.stderr.resume(); // Never echo database diagnostic text that could contain sensitive values.
  const completed = new Promise((resolve, reject) => {
    child.once('error', () =>
      reject(new Error('Cannot launch mysqldump. Set MYSQLDUMP_PATH to its executable.'))
    );
    child.once('close', (code) =>
      code === 0
        ? resolve()
        : reject(
            new Error(
              'Database backup failed. Check that MySQL is running and credentials permit backups.'
            )
          )
    );
  });
  try {
    await Promise.all([
      completed,
      pipeline(
        child.stdout,
        createGzip(),
        createWriteStream(temporary, { flags: 'wx', mode: 0o600 })
      ),
    ]);
    if ((await stat(temporary)).size < 100) throw new Error('Backup output is unexpectedly small.');
    await rename(temporary, target);
    console.log('Backup created: ' + target);
  } catch (error) {
    child.kill();
    await unlink(temporary).catch(() => {});
    throw error;
  }
  if (daily) await pruneLocal(target, database);
  await uploadBackup(target, database);
  await markBackupSuccess(dir);
  return target;
}
async function pruneLocal(target, database) {
  const dir = dirname(target);
  const pattern = new RegExp('^' + backupPattern(database) + '$');
  const cutoff = Date.now() - 14 * 86400000;
  for (const file of await readdir(dir, { withFileTypes: true })) {
    if (!file.isFile() || file.name === basename(target) || !pattern.test(file.name)) continue;
    const path = resolve(dir, file.name);
    if ((await stat(path)).mtimeMs < cutoff) await unlink(path);
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await backup({ daily: process.argv.includes('--daily') });
  } catch {
    console.error('Database backup failed. Check the backup service and database configuration.');
    process.exitCode = 1;
    await alertOwner(
      { kind: 'backup', code: 'BACKUP_FAILED', route: 'backup' },
      { standalone: true }
    );
  } finally {
    await pool.end();
  }
}
