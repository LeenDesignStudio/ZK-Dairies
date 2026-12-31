import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '../generated/prisma/client.js';
import { openOutput, sealInput } from './seal.js';

export { Prisma, PrismaClient };
export { isSealed, open, openOutput, seal, sealInput } from './seal.js';

/** Local and tests use this when FIELD_ENCRYPTION_KEY is empty. Production must set its own key. */
export const DEV_FIELD_KEY = 'dev-field-key-not-for-production-000000';

/** Same key the API uses, so seed lookups match sealed phone rows. */
export function fieldKeyFromEnv(env: NodeJS.ProcessEnv = process.env): string {
  const key = env.FIELD_ENCRYPTION_KEY;
  if (typeof key === 'string' && key.length >= 32) {
    return key;
  }
  if (env.NODE_ENV === 'production') {
    throw new Error('FIELD_ENCRYPTION_KEY is required to seed');
  }
  return DEV_FIELD_KEY;
}

export function createPrismaClient(databaseUrl: string, fieldKey?: string): PrismaClient {
  // Times are stored without a zone, as UTC. The ledger function uses now(), which follows the session zone.
  const adapter = new PrismaPg({ connectionString: databaseUrl, options: '-c TimeZone=UTC' });
  const client = new PrismaClient({ adapter });
  if (!fieldKey) {
    return client;
  }
  const sealed = client.$extends({
    query: {
      $allModels: {
        async $allOperations({ args, query }) {
          sealInput(fieldKey, args);
          const result: unknown = await query(args);
          return openOutput(fieldKey, result) as Awaited<ReturnType<typeof query>>;
        },
      },
    },
  });
  return sealed as unknown as PrismaClient;
}
