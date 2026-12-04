import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const entry = join(dirname(require.resolve('prisma/package.json')), 'build', 'index.js');

// Node 22.11 cannot require() an ES module. Prisma's CLI does, and that
// ability is unflagged only from 22.12. The flag is a no-op on newer Node.
const result = spawnSync(
  process.execPath,
  ['--experimental-require-module', entry, ...process.argv.slice(2)],
  { stdio: 'inherit', env: process.env },
);

process.exit(result.status ?? 1);
