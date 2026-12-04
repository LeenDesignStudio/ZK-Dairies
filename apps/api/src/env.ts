import { z } from 'zod';

const postgresUrl = z.string().refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'postgresql:' || url.protocol === 'postgres:';
  } catch {
    return false;
  }
}, 'must be a postgresql:// URL');

const redisUrl = z.string().refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'redis:' || url.protocol === 'rediss:';
  } catch {
    return false;
  }
}, 'must be a redis:// URL');

const httpUrl = z.string().refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}, 'must be an http(s) URL');

const secret = z.string().min(32);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3001),
  DATABASE_URL: postgresUrl,
  REDIS_URL: redisUrl,
  JWT_ACCESS_SECRET: secret,
  JWT_REFRESH_SECRET: secret,
  ADMIN_ORIGIN: httpUrl.default('http://localhost:3000'),
  WHATSAPP_PROVIDER: z.enum(['fake', 'meta']).default('fake'),
  SMS_PROVIDER: z.enum(['fake', 'gateway']).default('fake'),
  MAPS_PROVIDER: z.enum(['fake', 'google']).default('fake'),
  STORAGE_PROVIDER: z.enum(['fake', 's3']).default('fake'),
  S3_ENDPOINT: z.string().min(1).optional(),
  S3_REGION: z.string().min(1).default('us-east-1'),
  S3_ACCESS_KEY: z.string().min(1).optional(),
  S3_SECRET_KEY: z.string().min(1).optional(),
  S3_BUCKET: z.string().min(1).optional(),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const message = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment:\n${message}`);
  }
  return parsed.data;
}
