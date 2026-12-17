import { z } from 'zod';
declare const envSchema: z.ZodObject<{
    NODE_ENV: z.ZodDefault<z.ZodEnum<{
        development: "development";
        test: "test";
        production: "production";
    }>>;
    PORT: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    DATABASE_URL: z.ZodString;
    REDIS_URL: z.ZodString;
    JWT_ACCESS_SECRET: z.ZodString;
    JWT_REFRESH_SECRET: z.ZodString;
    ADMIN_ORIGIN: z.ZodDefault<z.ZodString>;
    TRUST_PROXY: z.ZodPipe<z.ZodDefault<z.ZodEnum<{
        true: "true";
        false: "false";
    }>>, z.ZodTransform<boolean, "true" | "false">>;
    RATE_LIMIT_AUTH: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    RATE_LIMIT_WEBHOOK: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    SENTRY_DSN: z.ZodPreprocess<z.ZodOptional<z.ZodString>, unknown>;
    WHATSAPP_PROVIDER: z.ZodDefault<z.ZodEnum<{
        fake: "fake";
        meta: "meta";
    }>>;
    WHATSAPP_ACCESS_TOKEN: z.ZodPreprocess<z.ZodOptional<z.ZodString>, unknown>;
    WHATSAPP_PHONE_NUMBER_ID: z.ZodPreprocess<z.ZodOptional<z.ZodString>, unknown>;
    WHATSAPP_APP_SECRET: z.ZodPreprocess<z.ZodOptional<z.ZodString>, unknown>;
    WHATSAPP_VERIFY_TOKEN: z.ZodPreprocess<z.ZodOptional<z.ZodString>, unknown>;
    WHATSAPP_GRAPH_VERSION: z.ZodPreprocess<z.ZodDefault<z.ZodString>, unknown>;
    WHATSAPP_REGISTER_FLOW_ID: z.ZodPreprocess<z.ZodDefault<z.ZodString>, unknown>;
    WHATSAPP_FLOW_PRIVATE_KEY: z.ZodPreprocess<z.ZodOptional<z.ZodString>, unknown>;
    SMS_PROVIDER: z.ZodDefault<z.ZodEnum<{
        fake: "fake";
        gateway: "gateway";
    }>>;
    EMAIL_PROVIDER: z.ZodDefault<z.ZodEnum<{
        fake: "fake";
        gateway: "gateway";
    }>>;
    MAPS_PROVIDER: z.ZodDefault<z.ZodEnum<{
        fake: "fake";
        google: "google";
    }>>;
    MAPS_API_KEY: z.ZodPreprocess<z.ZodOptional<z.ZodString>, unknown>;
    STORAGE_PROVIDER: z.ZodDefault<z.ZodEnum<{
        fake: "fake";
        s3: "s3";
    }>>;
    PUSH_PROVIDER: z.ZodDefault<z.ZodEnum<{
        fake: "fake";
        gateway: "gateway";
    }>>;
    PAYMENTS_PROVIDER: z.ZodDefault<z.ZodEnum<{
        fake: "fake";
        live: "live";
    }>>;
    MASK_PROVIDER: z.ZodDefault<z.ZodEnum<{
        fake: "fake";
        live: "live";
    }>>;
    PAYMENTS_RETURN_URL: z.ZodDefault<z.ZodString>;
    JAZZCASH_MERCHANT_ID: z.ZodPreprocess<z.ZodOptional<z.ZodString>, unknown>;
    JAZZCASH_INTEGRITY_SALT: z.ZodPreprocess<z.ZodOptional<z.ZodString>, unknown>;
    JAZZCASH_CHECKOUT_URL: z.ZodPreprocess<z.ZodOptional<z.ZodString>, unknown>;
    JAZZCASH_INQUIRY_URL: z.ZodPreprocess<z.ZodOptional<z.ZodString>, unknown>;
    EASYPAISA_STORE_ID: z.ZodPreprocess<z.ZodOptional<z.ZodString>, unknown>;
    EASYPAISA_HASH_KEY: z.ZodPreprocess<z.ZodOptional<z.ZodString>, unknown>;
    EASYPAISA_CHECKOUT_URL: z.ZodPreprocess<z.ZodOptional<z.ZodString>, unknown>;
    EASYPAISA_INQUIRY_URL: z.ZodPreprocess<z.ZodOptional<z.ZodString>, unknown>;
    CARD_MERCHANT_ID: z.ZodPreprocess<z.ZodOptional<z.ZodString>, unknown>;
    CARD_INTEGRITY_SALT: z.ZodPreprocess<z.ZodOptional<z.ZodString>, unknown>;
    CARD_CHECKOUT_URL: z.ZodPreprocess<z.ZodOptional<z.ZodString>, unknown>;
    CARD_INQUIRY_URL: z.ZodPreprocess<z.ZodOptional<z.ZodString>, unknown>;
    S3_ENDPOINT: z.ZodOptional<z.ZodString>;
    S3_REGION: z.ZodDefault<z.ZodString>;
    S3_ACCESS_KEY: z.ZodOptional<z.ZodString>;
    S3_SECRET_KEY: z.ZodOptional<z.ZodString>;
    S3_BUCKET: z.ZodOptional<z.ZodString>;
    FIELD_ENCRYPTION_KEY: z.ZodPreprocess<z.ZodOptional<z.ZodString>, unknown>;
    REVIEWER_CUSTOMER_PHONE: z.ZodPreprocess<z.ZodOptional<z.ZodString>, unknown>;
    REVIEWER_CUSTOMER_CODE: z.ZodPreprocess<z.ZodOptional<z.ZodString>, unknown>;
    REVIEWER_RIDER_PHONE: z.ZodPreprocess<z.ZodOptional<z.ZodString>, unknown>;
    REVIEWER_RIDER_CODE: z.ZodPreprocess<z.ZodOptional<z.ZodString>, unknown>;
}, z.core.$strip>;
export type Env = z.infer<typeof envSchema>;
export declare const DEV_FIELD_KEY = "dev-field-key-not-for-production-000000";
export declare function fieldKey(env: Env): string;
export declare function loadEnv(source?: NodeJS.ProcessEnv): Env;
export {};
//# sourceMappingURL=env.d.ts.map