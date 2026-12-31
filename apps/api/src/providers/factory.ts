import type { Env } from '../env.js';
import {
  FakeEmailProvider,
  FakeMapsProvider,
  FakeMaskProvider,
  FakePushProvider,
  FakeSmsProvider,
  FakeStorageProvider,
  FakeWhatsAppProvider,
  LiveMaskProvider,
} from './fake.js';
import { MetaWhatsAppProvider } from './meta-whatsapp.js';
import { createPaymentGateways, type PaymentGatewaySet } from './payment-gateway.js';
import { GatewayEmailProvider, GatewayPushProvider, GatewaySmsProvider, GoogleMapsProvider, S3StorageProvider } from './real.js';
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

export function createProviders(
  env: Pick<
    Env,
    | 'WHATSAPP_PROVIDER'
    | 'SMS_PROVIDER'
    | 'MAPS_PROVIDER'
    | 'STORAGE_PROVIDER'
    | 'PUSH_PROVIDER'
    | 'PAYMENTS_PROVIDER'
    | 'MASK_PROVIDER'
    | 'PAYMENTS_RETURN_URL'
    | 'JAZZCASH_MERCHANT_ID'
    | 'JAZZCASH_INTEGRITY_SALT'
    | 'JAZZCASH_CHECKOUT_URL'
    | 'JAZZCASH_INQUIRY_URL'
    | 'EASYPAISA_STORE_ID'
    | 'EASYPAISA_HASH_KEY'
    | 'EASYPAISA_CHECKOUT_URL'
    | 'EASYPAISA_INQUIRY_URL'
    | 'CARD_MERCHANT_ID'
    | 'CARD_INTEGRITY_SALT'
  | 'CARD_CHECKOUT_URL'
  | 'CARD_INQUIRY_URL'
  > &
    Partial<
      Pick<
        Env,
        | 'EMAIL_PROVIDER'
        | 'WHATSAPP_ACCESS_TOKEN'
        | 'WHATSAPP_PHONE_NUMBER_ID'
        | 'WHATSAPP_GRAPH_VERSION'
        | 'MAPS_API_KEY'
        | 'SMS_GATEWAY_URL'
        | 'SMS_GATEWAY_METHOD'
        | 'SMS_GATEWAY_BODY'
        | 'SMS_GATEWAY_CONTENT_TYPE'
        | 'SMS_GATEWAY_SUCCESS'
        | 'SMTP_URL'
        | 'EMAIL_FROM'
        | 'EXPO_ACCESS_TOKEN'
      >
    >,
): ProviderSet {
  const whatsapp =
    env.WHATSAPP_PROVIDER === 'meta'
      ? new MetaWhatsAppProvider({
          token: env.WHATSAPP_ACCESS_TOKEN,
          phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID,
          graphVersion: env.WHATSAPP_GRAPH_VERSION,
        })
      : new FakeWhatsAppProvider();
  const sms =
    env.SMS_PROVIDER === 'gateway'
      ? new GatewaySmsProvider({
          url: env.SMS_GATEWAY_URL,
          method: env.SMS_GATEWAY_METHOD,
          body: env.SMS_GATEWAY_BODY,
          contentType: env.SMS_GATEWAY_CONTENT_TYPE,
          success: env.SMS_GATEWAY_SUCCESS,
        })
      : new FakeSmsProvider();
  const email = env.EMAIL_PROVIDER === 'gateway' ? new GatewayEmailProvider({ url: env.SMTP_URL, from: env.EMAIL_FROM }) : new FakeEmailProvider();
  const maps = env.MAPS_PROVIDER === 'google' ? new GoogleMapsProvider(env.MAPS_API_KEY) : new FakeMapsProvider();
  const storage = env.STORAGE_PROVIDER === 's3' ? new S3StorageProvider() : new FakeStorageProvider();
  const push = env.PUSH_PROVIDER === 'gateway' ? new GatewayPushProvider(env.EXPO_ACCESS_TOKEN) : new FakePushProvider();
  const mask = env.MASK_PROVIDER === 'live' ? new LiveMaskProvider() : new FakeMaskProvider();
  const payments = createPaymentGateways(env);
  console.info(
    `Providers: whatsapp=${whatsapp.name} sms=${sms.name} email=${email.name} maps=${maps.name} storage=${storage.name} push=${push.name} payments=${env.PAYMENTS_PROVIDER} mask=${mask.name}`,
  );
  return { whatsapp, sms, email, maps, storage, push, payments, mask };
}
