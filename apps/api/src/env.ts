import { z } from 'zod';
import { reviewerLogin } from './handover/reviewer.js';
import { parseOrigins } from './http/origins.js';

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

const secret = z.string().min(32);

function emptyAsUndefined(value: unknown): unknown {
  return typeof value === 'string' && value.trim() === '' ? undefined : value;
}

const optionalText = z.preprocess(emptyAsUndefined, z.string().min(1).optional());

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3001),
  DATABASE_URL: postgresUrl,
  REDIS_URL: redisUrl,
  JWT_ACCESS_SECRET: secret,
  JWT_REFRESH_SECRET: secret,
  ADMIN_ORIGIN: z
    .string()
    .default('http://localhost:3000')
    .refine((value) => {
      try {
        parseOrigins(value);
        return true;
      } catch {
        return false;
      }
    }, 'must be a comma-separated list of http(s) origins'),
  TRUST_PROXY: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  RATE_LIMIT_AUTH: z.coerce.number().int().positive().max(100_000).default(20),
  RATE_LIMIT_WEBHOOK: z.coerce.number().int().positive().max(100_000).default(600),
  /** Public address-search calls per minute from one IP address. */
  RATE_LIMIT_PLACES: z.coerce.number().int().positive().max(100_000).default(60),
  SENTRY_DSN: z.preprocess(emptyAsUndefined, z.string().url().optional()),
  WHATSAPP_PROVIDER: z.enum(['fake', 'meta']).default('fake'),
  WHATSAPP_ACCESS_TOKEN: optionalText,
  WHATSAPP_PHONE_NUMBER_ID: optionalText,
  WHATSAPP_APP_SECRET: optionalText,
  WHATSAPP_VERIFY_TOKEN: optionalText,
  WHATSAPP_GRAPH_VERSION: z.preprocess(emptyAsUndefined, z.string().min(1).default('v22.0')),
  WHATSAPP_REGISTER_FLOW_ID: z.preprocess(emptyAsUndefined, z.string().min(1).default('register')),
  WHATSAPP_FLOW_PRIVATE_KEY: optionalText,
  /** An approved WhatsApp authentication template with the code as its only variable and a Copy code button. */
  WHATSAPP_OTP_TEMPLATE: z.preprocess(emptyAsUndefined, z.string().min(1).default('zk_sign_in_code')),
  SMS_PROVIDER: z.enum(['fake', 'gateway']).default('fake'),
  SMS_GATEWAY_URL: optionalText,
  SMS_GATEWAY_METHOD: z.preprocess(emptyAsUndefined, z.enum(['GET', 'POST']).default('GET')),
  SMS_GATEWAY_BODY: optionalText,
  SMS_GATEWAY_CONTENT_TYPE: z.preprocess(emptyAsUndefined, z.string().min(1).default('application/json')),
  SMS_GATEWAY_SUCCESS: optionalText,
  EMAIL_PROVIDER: z.enum(['fake', 'gateway']).default('fake'),
  SMTP_URL: optionalText,
  EMAIL_FROM: optionalText,
  MAPS_PROVIDER: z.enum(['fake', 'google']).default('fake'),
  MAPS_API_KEY: optionalText,
  STORAGE_PROVIDER: z.enum(['fake', 's3']).default('fake'),
  PUSH_PROVIDER: z.enum(['fake', 'gateway']).default('fake'),
  EXPO_ACCESS_TOKEN: optionalText,
  /** Comma list of providers allowed to stay fake in production, e.g. "mask" while call masking is not bought. */
  ALLOW_FAKE_PROVIDERS: optionalText,
  PAYMENTS_PROVIDER: z.enum(['fake', 'live']).default('fake'),
  MASK_PROVIDER: z.enum(['fake', 'live']).default('fake'),
  PAYMENTS_RETURN_URL: z.preprocess(emptyAsUndefined, z.string().url().default('http://localhost:8081/wallet')),
  JAZZCASH_MERCHANT_ID: optionalText,
  JAZZCASH_INTEGRITY_SALT: optionalText,
  JAZZCASH_CHECKOUT_URL: optionalText,
  JAZZCASH_INQUIRY_URL: optionalText,
  EASYPAISA_STORE_ID: optionalText,
  EASYPAISA_HASH_KEY: optionalText,
  EASYPAISA_CHECKOUT_URL: optionalText,
  EASYPAISA_INQUIRY_URL: optionalText,
  CARD_MERCHANT_ID: optionalText,
  CARD_INTEGRITY_SALT: optionalText,
  CARD_CHECKOUT_URL: optionalText,
  CARD_INQUIRY_URL: optionalText,
  S3_ENDPOINT: z.string().min(1).optional(),
  S3_REGION: z.string().min(1).default('us-east-1'),
  S3_ACCESS_KEY: z.string().min(1).optional(),
  S3_SECRET_KEY: z.string().min(1).optional(),
  S3_BUCKET: z.string().min(1).optional(),
  FIELD_ENCRYPTION_KEY: z.preprocess(emptyAsUndefined, z.string().min(32).optional()),
  REVIEWER_CUSTOMER_PHONE: optionalText,
  REVIEWER_CUSTOMER_CODE: optionalText,
  REVIEWER_RIDER_PHONE: optionalText,
  REVIEWER_RIDER_CODE: optionalText,
});

export type Env = z.infer<typeof envSchema>;

export const DEV_FIELD_KEY = 'dev-field-key-not-for-production-000000';

export function fieldKey(env: Env): string {
  if (env.FIELD_ENCRYPTION_KEY) {
    return env.FIELD_ENCRYPTION_KEY;
  }
  if (env.NODE_ENV === 'production') {
    throw new Error('Invalid environment:\nFIELD_ENCRYPTION_KEY: required in production');
  }
  return DEV_FIELD_KEY;
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const message = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment:\n${message}`);
  }
  const problems = productionProblems(parsed.data);
  if (problems.length > 0) {
    throw new Error(`Invalid environment for production:\n${problems.join('\n')}`);
  }
  reviewerLogin(parsed.data.REVIEWER_CUSTOMER_PHONE, parsed.data.REVIEWER_CUSTOMER_CODE, 'REVIEWER_CUSTOMER');
  reviewerLogin(parsed.data.REVIEWER_RIDER_PHONE, parsed.data.REVIEWER_RIDER_CODE, 'REVIEWER_RIDER');
  return parsed.data;
}

const PROVIDERS = ['whatsapp', 'sms', 'email', 'maps', 'storage', 'push', 'payments', 'mask'] as const;

/**
 * What stops a production start: a provider left on the fake (which would drop real
 * messages and money silently) or a real provider without the settings it needs.
 */
export function productionProblems(env: Env): string[] {
  if (env.NODE_ENV !== 'production') {
    return [];
  }
  const allowed = new Set((env.ALLOW_FAKE_PROVIDERS ?? '').split(',').map((name) => name.trim().toLowerCase()));
  const chosen: Record<(typeof PROVIDERS)[number], string> = {
    whatsapp: env.WHATSAPP_PROVIDER,
    sms: env.SMS_PROVIDER,
    email: env.EMAIL_PROVIDER,
    maps: env.MAPS_PROVIDER,
    storage: env.STORAGE_PROVIDER,
    push: env.PUSH_PROVIDER,
    payments: env.PAYMENTS_PROVIDER,
    mask: env.MASK_PROVIDER,
  };
  const problems: string[] = [];
  for (const name of PROVIDERS) {
    if (chosen[name] === 'fake' && !allowed.has(name)) {
      problems.push(`${name.toUpperCase()}_PROVIDER: is "fake"; set the real provider, or list "${name}" in ALLOW_FAKE_PROVIDERS`);
    }
  }
  const need = (when: boolean, keys: (keyof Env)[]) => {
    if (!when) {
      return;
    }
    for (const key of keys) {
      if (env[key] === undefined || env[key] === '') {
        problems.push(`${key}: required`);
      }
    }
  };
  need(env.WHATSAPP_PROVIDER === 'meta', ['WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_APP_SECRET', 'WHATSAPP_VERIFY_TOKEN']);
  need(env.SMS_PROVIDER === 'gateway', ['SMS_GATEWAY_URL']);
  need(env.EMAIL_PROVIDER === 'gateway', ['SMTP_URL', 'EMAIL_FROM']);
  need(env.MAPS_PROVIDER === 'google', ['MAPS_API_KEY']);
  need(env.STORAGE_PROVIDER === 's3', ['S3_ENDPOINT', 'S3_ACCESS_KEY', 'S3_SECRET_KEY', 'S3_BUCKET']);
  need(true, ['FIELD_ENCRYPTION_KEY']);
  if (env.PAYMENTS_PROVIDER === 'live') {
    const gateways = [
      ['JAZZCASH_MERCHANT_ID', 'JAZZCASH_INTEGRITY_SALT', 'JAZZCASH_CHECKOUT_URL', 'JAZZCASH_INQUIRY_URL'],
      ['EASYPAISA_STORE_ID', 'EASYPAISA_HASH_KEY', 'EASYPAISA_CHECKOUT_URL', 'EASYPAISA_INQUIRY_URL'],
      ['CARD_MERCHANT_ID', 'CARD_INTEGRITY_SALT', 'CARD_CHECKOUT_URL', 'CARD_INQUIRY_URL'],
    ] as const;
    if (!gateways.some((keys) => keys.every((key) => env[key]))) {
      problems.push('PAYMENTS_PROVIDER: "live" needs every setting of at least one gateway (JazzCash, Easypaisa or card)');
    }
    if (env.PAYMENTS_RETURN_URL.startsWith('http://localhost')) {
      problems.push('PAYMENTS_RETURN_URL: still points at localhost');
    }
  }
  if (env.ADMIN_ORIGIN.includes('localhost')) {
    problems.push('ADMIN_ORIGIN: still points at localhost');
  }
  return problems;
}
