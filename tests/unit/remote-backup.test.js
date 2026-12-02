import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { uploadBackup } from '../../server/scripts/backup.js';

const env = { BACKUP_REMOTE: 'backup:daily', BACKUP_ENCRYPT_TO: 'sample-recipient' };
const filename = (day) => `daywell-2026-11-${String(day).padStart(2, '0')}T03-15-00-000Z.sql.gz`;

test('remote backup is opt-in and requires a recipient', async () => {
  const unexpected = () => assert.fail('A remote command was run without both settings.');
  await uploadBackup('unused', 'daywell', {}, unexpected);
  await assert.rejects(
    () => uploadBackup('unused', 'daywell', { BACKUP_REMOTE: env.BACKUP_REMOTE }, unexpected),
    /Set BACKUP_ENCRYPT_TO/
  );
});

test('remote backup uploads only ciphertext and retains the newest fourteen matching files', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'yawmeh-backup-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const target = join(dir, filename(16));
  await writeFile(target, 'local gzip fixture');
  const calls = [];
  const files = Array.from({ length: 16 }, (_, index) => filename(index + 1) + '.age');
  await uploadBackup(target, 'daywell', env, async (tool, args) => {
    calls.push([tool, ...args]);
    if (tool === 'age') await writeFile(args[4], 'encrypted fixture');
    if (args[0] === 'lsf')
      return { stdout: [...files.toReversed(), filename(1), 'another-db.sql.gz.age'].join('\n') };
    return { stdout: '' };
  });
  assert.deepEqual(
    calls.map(([tool, action]) => [tool, action]),
    [
      ['age', '--encrypt'],
      ['rclone', 'copy'],
      ['rclone', 'lsf'],
      ['rclone', 'deletefile'],
      ['rclone', 'deletefile'],
    ]
  );
  assert.equal(calls[0].at(-1), target);
  assert.equal(calls[1].at(-2), calls[0].at(-2));
  assert.equal(basename(calls[1].at(-2)), filename(16) + '.age');
  assert.deepEqual(
    calls.slice(3).map((call) => call.at(-1)),
    [2, 1].map((day) => 'backup:daily/' + filename(day) + '.age')
  );
  assert.deepEqual(await readdir(dir), [filename(16)]);
});

test('a failed encryption leaves the local dump and does not expose tool arguments', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'yawmeh-backup-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const target = join(dir, filename(1));
  await writeFile(target, 'local gzip fixture');
  await assert.rejects(
    () =>
      uploadBackup(target, 'daywell', env, async (tool) => {
        assert.equal(tool, 'age');
        throw new Error(env.BACKUP_ENCRYPT_TO);
      }),
    (error) =>
      error.message.startsWith('Backup encryption failed.') &&
      !error.message.includes(env.BACKUP_ENCRYPT_TO)
  );
  assert.deepEqual(await readdir(dir), [filename(1)]);
});
