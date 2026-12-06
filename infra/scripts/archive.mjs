import { createHash } from 'node:crypto';
import { copyFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const SUMS = 'SHA256SUMS';

async function filesIn(dir) {
  const found = [];
  async function walk(current) {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) {
        await walk(path);
      } else if (entry.name !== SUMS) {
        found.push(path);
      }
    }
  }
  await walk(dir);
  return found.sort();
}

function asRelative(dir, file) {
  return relative(dir, file).split(sep).join('/');
}

export async function writeChecksums(dir) {
  const lines = [];
  for (const file of await filesIn(dir)) {
    const hash = createHash('sha256').update(await readFile(file)).digest('hex');
    lines.push(`${hash}  ${asRelative(dir, file)}`);
  }
  if (lines.length === 0) {
    throw new Error('Backup directory is empty');
  }
  await writeFile(join(dir, SUMS), `${lines.join('\n')}\n`);
}

export async function verifyChecksums(dir) {
  const text = await readFile(join(dir, SUMS), 'utf8');
  const lines = text.split('\n').filter((line) => line.length > 0);
  if (lines.length === 0) {
    throw new Error('Backup checksum list is empty');
  }
  for (const line of lines) {
    const hash = line.slice(0, 64);
    const name = line.slice(66);
    if (!/^[a-f0-9]{64}$/.test(hash) || name.length === 0 || name.includes('..')) {
      throw new Error('Backup checksum list is invalid');
    }
    let actual;
    try {
      actual = createHash('sha256').update(await readFile(join(dir, ...name.split('/')))).digest('hex');
    } catch {
      throw new Error(`Backup file is missing: ${name}`);
    }
    if (actual !== hash) {
      throw new Error(`Backup file does not match its checksum: ${name}`);
    }
  }
}

async function copyTree(source, dest) {
  await mkdir(dest, { recursive: true });
  for (const file of await filesIn(source)) {
    const target = join(dest, relative(source, file));
    await mkdir(dirname(target), { recursive: true });
    await copyFile(file, target);
  }
}

export async function pack(source, dest) {
  await copyTree(source, dest);
  await writeChecksums(dest);
}

export async function unpack(source, dest) {
  await verifyChecksums(source);
  await copyTree(source, dest);
  await writeChecksums(dest);
}

async function main() {
  const [command, source, dest] = process.argv.slice(2);
  if ((command !== 'pack' && command !== 'unpack') || !source || !dest) {
    throw new Error('Usage: archive.mjs pack|unpack <source> <dest>');
  }
  if (command === 'pack') {
    await pack(source, dest);
  } else {
    await unpack(source, dest);
  }
  console.log(`${command} ${dest}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
