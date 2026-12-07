import type { Env } from '../env.js';
import {
  FakeMapsProvider,
  FakePushProvider,
  FakeSmsProvider,
  FakeStorageProvider,
  FakeWhatsAppProvider,
} from './fake.js';
import { MetaWhatsAppProvider } from './meta-whatsapp.js';
import { GatewayPushProvider, GatewaySmsProvider, GoogleMapsProvider, S3StorageProvider } from './real.js';
import type { MapsProvider, PushProvider, SmsProvider, StorageProvider, WhatsAppProvider } from './types.js';

export type ProviderSet = {
  whatsapp: WhatsAppProvider;
  sms: SmsProvider;
  maps: MapsProvider;
  storage: StorageProvider;
  push: PushProvider;
};

export function createProviders(
  env: Pick<Env, 'WHATSAPP_PROVIDER' | 'SMS_PROVIDER' | 'MAPS_PROVIDER' | 'STORAGE_PROVIDER' | 'PUSH_PROVIDER'> &
    Partial<Pick<Env, 'WHATSAPP_ACCESS_TOKEN' | 'WHATSAPP_PHONE_NUMBER_ID' | 'WHATSAPP_GRAPH_VERSION'>>,
): ProviderSet {
  const whatsapp =
    env.WHATSAPP_PROVIDER === 'meta'
      ? new MetaWhatsAppProvider({
          token: env.WHATSAPP_ACCESS_TOKEN,
          phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID,
          graphVersion: env.WHATSAPP_GRAPH_VERSION,
        })
      : new FakeWhatsAppProvider();
  const sms = env.SMS_PROVIDER === 'gateway' ? new GatewaySmsProvider() : new FakeSmsProvider();
  const maps = env.MAPS_PROVIDER === 'google' ? new GoogleMapsProvider() : new FakeMapsProvider();
  const storage = env.STORAGE_PROVIDER === 's3' ? new S3StorageProvider() : new FakeStorageProvider();
  const push = env.PUSH_PROVIDER === 'gateway' ? new GatewayPushProvider() : new FakePushProvider();
  console.info(
    `Providers: whatsapp=${whatsapp.name} sms=${sms.name} maps=${maps.name} storage=${storage.name} push=${push.name}`,
  );
  return { whatsapp, sms, maps, storage, push };
}
