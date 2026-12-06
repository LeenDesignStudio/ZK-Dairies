import { spawn } from 'node:child_process';
import { cp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { pack } from './archive.mjs';

export function stamp(now) {
  return now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function dumpDatabase(databaseUrl, file) {
  return new Promise((resolve, reject) => {
    const child = spawn('pg_dump', ['--dbname', databaseUrl, '--file', file, '--no-owner', '--no-privileges'], { stdio: 'inherit' });
    child.on('error', () => reject(new Error('pg_dump is not available')));
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`pg_dump exited ${code}`))));
  });
}

export async function createBackup({ databaseUrl, minioDir, destRoot, offsiteRoot, now = new Date(), dump = dumpDatabase }) {
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required to back up');
  }
  const folder = stamp(now);
  const staging = join(tmpdir(), `zk-backup-${folder}`);
  await mkdir(join(staging, 'files'), { recursive: true });
  try {
    await dump(databaseUrl, join(staging, 'db.sql'));
    if (minioDir) {
      await cp(minioDir, join(staging, 'files'), { recursive: true, force: true });
    }
    const dest = join(destRoot, folder);
    await pack(staging, dest);
    if (offsiteRoot && offsiteRoot !== destRoot) {
      await pack(staging, join(offsiteRoot, folder));
    }
    return dest;
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

async function once() {
  const dest = await createBackup({
    databaseUrl: process.env.DATABASE_URL,
    minioDir: process.env.MINIO_DIR || undefined,
    destRoot: process.env.BACKUP_DIR ?? '/backups',
    offsiteRoot: process.env.BACKUP_OFFSITE || undefined,
  });
  console.log(`backup ${dest}`);
}

async function main() {
  if (process.argv.includes('--loop')) {
    for (;;) {
      const ok = await once()
        .then(() => true)
        .catch((error) => {
          console.error(error instanceof Error ? error.message : String(error));
          return false;
        });
      const wait = ok ? 24 * 60 * 60 * 1000 : 60 * 60 * 1000;
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
  await once();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
