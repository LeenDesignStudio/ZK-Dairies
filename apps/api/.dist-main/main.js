import 'reflect-metadata';
import './load-dotenv.js';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { loadEnv } from './env.js';
import { securityHeaders } from './http/helmet.js';
import { parseOrigins } from './http/origins.js';
import { initSentry } from './http/sentry.js';
async function bootstrap() {
    const env = loadEnv();
    await initSentry(env.SENTRY_DSN);
    const app = await NestFactory.create(AppModule, { rawBody: true });
    app.use(securityHeaders());
    if (env.TRUST_PROXY) {
        app.getHttpAdapter().getInstance().set('trust proxy', 1);
    }
    app.enableCors({ origin: parseOrigins(env.ADMIN_ORIGIN), credentials: true });
    app.enableShutdownHooks();
    await app.listen(env.PORT);
}
bootstrap().catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    process.exit(1);
});
//# sourceMappingURL=main.js.map