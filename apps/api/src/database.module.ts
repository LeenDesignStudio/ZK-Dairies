import { Inject, Injectable, Module, type OnModuleDestroy } from '@nestjs/common';
import { createPrismaClient, PrismaClient } from '@zk/db';
import { fieldKey, loadEnv } from './env.js';

@Injectable()
class DisconnectPrisma implements OnModuleDestroy {
  constructor(@Inject(PrismaClient) private readonly prisma: PrismaClient) {}

  async onModuleDestroy(): Promise<void> {
    await this.prisma.$disconnect();
  }
}

@Module({
  providers: [
    {
      provide: PrismaClient,
      useFactory: () => {
        const env = loadEnv();
        return createPrismaClient(env.DATABASE_URL, fieldKey(env));
      },
    },
    DisconnectPrisma,
  ],
  exports: [PrismaClient],
})
export class DatabaseModule {}
