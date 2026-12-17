import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';

mkdirSync('dist', { recursive: true });
for (const file of readdirSync('src')) {
  if (file.endsWith('.json')) {
    copyFileSync(`src/${file}`, `dist/${file}`);
  }
}
