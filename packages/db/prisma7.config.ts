import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';
import { defineConfig } from 'prisma/config';

loadDotenv({ path: resolve(import.meta.dirname, '../../.env') });

const databaseUrl = process.env.DATABASE_URL ?? 'postgresql://zk:zk@localhost:5432/zk';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: databaseUrl,
  },
});
