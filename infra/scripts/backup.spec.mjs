import { mkdtemp, readFile, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createBackup } from './backup.mjs';
import { restoreBackup } from './restore.mjs';

describe('backup and restore', () => {
  it('writes a checksummed backup and refuses to apply a dump without a database url', async () => {
    const root = await mkdtemp(join(tmpdir(), 'zk-ops-'));
    const minio = join(root, 'minio');
    const backups = join(root, 'backups');
    const offsite = join(root, 'offsite');
    const restored = join(root, 'restored');
    await mkdir(minio, { recursive: true });
    await writeFile(join(minio, 'proof.txt'), 'photo');
    const now = new Date('2026-12-06T18:00:00.000Z');

    const dest = await createBackup({
      databaseUrl: 'postgresql://zk@localhost/zk',
      minioDir: minio,
      destRoot: backups,
      offsiteRoot: offsite,
      now,
      dump: async (_url, file) => {
        await writeFile(file, 'select 1;');
      },
    });

    expect(await readFile(join(dest, 'db.sql'), 'utf8')).toBe('select 1;');
    expect(await readFile(join(offsite, '20261206T180000Z', 'files', 'proof.txt'), 'utf8')).toBe('photo');
    await restoreBackup({ archive: dest, dest: restored, apply: false });
    expect(await readFile(join(restored, 'db.sql'), 'utf8')).toBe('select 1;');
    await expect(restoreBackup({ archive: dest, dest: join(root, 'applied'), apply: true })).rejects.toThrow(/DATABASE_URL/);
  });
});
