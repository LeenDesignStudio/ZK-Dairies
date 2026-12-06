import { MiddlewareConsumer, Module, RequestMethod, type NestModule } from '@nestjs/common';
import { RateLimitMiddleware } from './security.middleware.js';

@Module({ providers: [RateLimitMiddleware] })
export class SecurityModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RateLimitMiddleware).forRoutes({ path: '{*path}', method: RequestMethod.ALL });
  }
}
