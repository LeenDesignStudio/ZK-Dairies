import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export function placeholderLines(text) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#') && line.includes('replace-this'));
}

async function main() {
  const file = process.argv[2];
  if (!file) {
    throw new Error('Usage: deploy-check.mjs <env file>');
  }
  const lines = placeholderLines(await readFile(file, 'utf8'));
  if (lines.length > 0) {
    throw new Error('The env file still has placeholders. Replace them before deploy.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
