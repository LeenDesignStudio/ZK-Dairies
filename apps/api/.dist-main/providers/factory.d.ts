import type { Env } from '../env.js';
import { type PaymentGatewaySet } from './payment-gateway.js';
import type { EmailProvider, MapsProvider, MaskProvider, PushProvider, SmsProvider, StorageProvider, WhatsAppProvider } from './types.js';
export type ProviderSet = {
    whatsapp: WhatsAppProvider;
    sms: SmsProvider;
    email: EmailProvider;
    maps: MapsProvider;
    storage: StorageProvider;
    push: PushProvider;
    payments: PaymentGatewaySet;
    mask: MaskProvider;
};
export declare function createProviders(env: Pick<Env, 'WHATSAPP_PROVIDER' | 'SMS_PROVIDER' | 'MAPS_PROVIDER' | 'STORAGE_PROVIDER' | 'PUSH_PROVIDER' | 'PAYMENTS_PROVIDER' | 'MASK_PROVIDER' | 'PAYMENTS_RETURN_URL' | 'JAZZCASH_MERCHANT_ID' | 'JAZZCASH_INTEGRITY_SALT' | 'JAZZCASH_CHECKOUT_URL' | 'JAZZCASH_INQUIRY_URL' | 'EASYPAISA_STORE_ID' | 'EASYPAISA_HASH_KEY' | 'EASYPAISA_CHECKOUT_URL' | 'EASYPAISA_INQUIRY_URL' | 'CARD_MERCHANT_ID' | 'CARD_INTEGRITY_SALT' | 'CARD_CHECKOUT_URL' | 'CARD_INQUIRY_URL'> & Partial<Pick<Env, 'EMAIL_PROVIDER' | 'WHATSAPP_ACCESS_TOKEN' | 'WHATSAPP_PHONE_NUMBER_ID' | 'WHATSAPP_GRAPH_VERSION' | 'MAPS_API_KEY'>>): ProviderSet;
//# sourceMappingURL=factory.d.ts.map