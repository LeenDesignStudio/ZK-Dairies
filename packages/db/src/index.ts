import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '../generated/prisma/client.js';
import { openOutput, sealInput } from './seal.js';

export { Prisma, PrismaClient };
export { isSealed, open, openOutput, seal, sealInput } from './seal.js';

export function createPrismaClient(databaseUrl: string, fieldKey?: string): PrismaClient {
  const adapter = new PrismaPg({ connectionString: databaseUrl });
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
