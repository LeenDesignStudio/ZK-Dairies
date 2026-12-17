import { z } from 'zod';
import { reviewerLogin } from './handover/reviewer.js';
import { parseOrigins } from './http/origins.js';
const postgresUrl = z.string().refine((value) => {
    try {
        const url = new URL(value);
        return url.protocol === 'postgresql:' || url.protocol === 'postgres:';
    }
    catch {
        return false;
    }
}, 'must be a postgresql:// URL');
const redisUrl = z.string().refine((value) => {
    try {
        const url = new URL(value);
        return url.protocol === 'redis:' || url.protocol === 'rediss:';
    }
    catch {
        return false;
    }
}, 'must be a redis:// URL');
const secret = z.string().min(32);
function emptyAsUndefined(value) {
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
        }
        catch {
            return false;
        }
    }, 'must be a comma-separated list of http(s) origins'),
    TRUST_PROXY: z
        .enum(['true', 'false'])
        .default('false')
        .transform((value) => value === 'true'),
    RATE_LIMIT_AUTH: z.coerce.number().int().positive().max(100_000).default(20),
    RATE_LIMIT_WEBHOOK: z.coerce.number().int().positive().max(100_000).default(600),
    SENTRY_DSN: z.preprocess(emptyAsUndefined, z.string().url().optional()),
    WHATSAPP_PROVIDER: z.enum(['fake', 'meta']).default('fake'),
    WHATSAPP_ACCESS_TOKEN: optionalText,
    WHATSAPP_PHONE_NUMBER_ID: optionalText,
    WHATSAPP_APP_SECRET: optionalText,
    WHATSAPP_VERIFY_TOKEN: optionalText,
    WHATSAPP_GRAPH_VERSION: z.preprocess(emptyAsUndefined, z.string().min(1).default('v22.0')),
    WHATSAPP_REGISTER_FLOW_ID: z.preprocess(emptyAsUndefined, z.string().min(1).default('register')),
    WHATSAPP_FLOW_PRIVATE_KEY: optionalText,
    SMS_PROVIDER: z.enum(['fake', 'gateway']).default('fake'),
    EMAIL_PROVIDER: z.enum(['fake', 'gateway']).default('fake'),
    MAPS_PROVIDER: z.enum(['fake', 'google']).default('fake'),
    MAPS_API_KEY: optionalText,
    STORAGE_PROVIDER: z.enum(['fake', 's3']).default('fake'),
    PUSH_PROVIDER: z.enum(['fake', 'gateway']).default('fake'),
    PAYMENTS_PROVIDER: z.enum(['fake', 'live']).default('fake'),
    MASK_PROVIDER: z.enum(['fake', 'live']).default('fake'),
    PAYMENTS_RETURN_URL: z.string().url().default('http://localhost:8081/wallet'),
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
export const DEV_FIELD_KEY = 'dev-field-key-not-for-production-000000';
export function fieldKey(env) {
    if (env.FIELD_ENCRYPTION_KEY) {
        return env.FIELD_ENCRYPTION_KEY;
    }
    if (env.NODE_ENV === 'production') {
        throw new Error('Invalid environment:\nFIELD_ENCRYPTION_KEY: required in production');
    }
    return DEV_FIELD_KEY;
}
export function loadEnv(source = process.env) {
    const parsed = envSchema.safeParse(source);
    if (!parsed.success) {
        const message = parsed.error.issues
            .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
            .join('\n');
        throw new Error(`Invalid environment:\n${message}`);
    }
    reviewerLogin(parsed.data.REVIEWER_CUSTOMER_PHONE, parsed.data.REVIEWER_CUSTOMER_CODE, 'REVIEWER_CUSTOMER');
    reviewerLogin(parsed.data.REVIEWER_RIDER_PHONE, parsed.data.REVIEWER_RIDER_CODE, 'REVIEWER_RIDER');
    return parsed.data;
}
//# sourceMappingURL=env.js.map