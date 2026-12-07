import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SKIP = new Set(['node_modules', 'dist', '.git', '.next', 'generated']);
const livePrefix = ['sk', 'live', ''].join('_');
const SECRET = new RegExp(`-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY|AKIA[0-9A-Z]{16}|${livePrefix}`);

export function scanText(text) {
  return SECRET.test(text);
}

export async function scanTree(root) {
  const hits = [];
  async function walk(dir) {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (SKIP.has(entry.name)) {
        continue;
      }
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
        continue;
      }
      if (!entry.isFile()) {
        continue;
      }
      const text = await readFile(full, 'utf8').catch(() => '');
      if (scanText(text)) {
        hits.push(full);
      }
    }
  }
  await walk(root);
  return hits;
}

const calledDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (calledDirectly) {
  const hits = await scanTree(process.cwd());
  if (hits.length > 0) {
    console.error(hits.join('\n'));
    process.exit(1);
  }
}
