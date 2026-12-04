import { copyFileSync, mkdirSync } from 'node:fs';

mkdirSync('dist', { recursive: true });
copyFileSync('src/en.json', 'dist/en.json');
copyFileSync('src/ur.json', 'dist/ur.json');
