import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { unpack } from './archive.mjs';

export function applyDump(databaseUrl, file) {
  return new Promise((resolve, reject) => {
    const child = spawn('psql', ['--dbname', databaseUrl, '--file', file, '--set', 'ON_ERROR_STOP=1'], { stdio: 'inherit' });
    child.on('error', () => reject(new Error('psql is not available')));
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`psql exited ${code}`))));
  });
}

export async function restoreBackup({ archive, dest, databaseUrl, apply, applyDumpImpl = applyDump }) {
  await unpack(archive, dest);
  if (apply) {
    if (!databaseUrl) {
      throw new Error('DATABASE_URL is required to restore');
    }
    await applyDumpImpl(databaseUrl, join(dest, 'db.sql'));
  }
  return dest;
}

async function main() {
  const archive = process.argv[2];
  const dest = process.argv[3];
  if (!archive || !dest) {
    throw new Error('Usage: restore.mjs <archive> <dest> [--apply]');
  }
  await restoreBackup({
    archive,
    dest,
    databaseUrl: process.env.DATABASE_URL,
    apply: process.argv.includes('--apply'),
  });
  console.log(`restored ${dest}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
