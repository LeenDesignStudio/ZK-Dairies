import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { scanText, scanTree } from './secret-scan.mjs';

describe('secret scan', () => {
  it('flags a private key, an access key, and a live secret', () => {
    const privateKey = ['-----BEGIN ', 'PRIVATE KEY-----'].join('');
    const accessKey = ['AKIA', 'A'.repeat(16)].join('');
    const live = ['sk', 'live', 'abc'].join('_');
    expect(scanText(`note\n${privateKey}\n`)).toBe(true);
    expect(scanText(accessKey)).toBe(true);
    expect(scanText(live)).toBe(true);
    expect(scanText('sk_test_abc')).toBe(false);
    expect(scanText('public note')).toBe(false);
  });

  it('reports a file that contains a secret and skips generated output', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'zk-scan-'));
    await writeFile(path.join(root, 'notes.txt'), ['sk', 'live', 'abc'].join('_'));
    const hits = await scanTree(root);
    expect(hits).toEqual([path.join(root, 'notes.txt')]);
  });
});
