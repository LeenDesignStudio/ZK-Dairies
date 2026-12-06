import { mkdtemp, readFile, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { pack, unpack } from './archive.mjs';

describe('backup archive', () => {
  it('restores a backup only when every file matches its checksum', async () => {
    const root = await mkdtemp(join(tmpdir(), 'zk-backup-'));
    const source = join(root, 'source');
    const archive = join(root, 'archive');
    const restored = join(root, 'restored');
    await mkdir(join(source, 'files'), { recursive: true });
    await writeFile(join(source, 'db.sql'), 'select 1;');
    await writeFile(join(source, 'files', 'proof.txt'), 'photo');

    await pack(source, archive);
    await unpack(archive, restored);
    expect(await readFile(join(restored, 'db.sql'), 'utf8')).toBe('select 1;');
    expect(await readFile(join(restored, 'files', 'proof.txt'), 'utf8')).toBe('photo');

    const sql = await readFile(join(archive, 'db.sql'));
    sql[0] = sql[0] === 115 ? 116 : 115;
    await writeFile(join(archive, 'db.sql'), sql);
    await expect(unpack(archive, join(root, 'bad'))).rejects.toThrow(/does not match its checksum/);
  });
});
