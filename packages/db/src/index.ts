import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '../generated/prisma/client.js';
import { openOutput, sealInput } from './seal.js';

export { Prisma, PrismaClient };
export { isSealed, open, openOutput, seal, sealInput } from './seal.js';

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
