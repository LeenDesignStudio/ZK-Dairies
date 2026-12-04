import type { Env } from '../env.js';
import {
  FakeMapsProvider,
  FakeSmsProvider,
  FakeStorageProvider,
  FakeWhatsAppProvider,
} from './fake.js';
import {
  GatewaySmsProvider,
  GoogleMapsProvider,
  MetaWhatsAppProvider,
  S3StorageProvider,
} from './real.js';
import type { MapsProvider, SmsProvider, StorageProvider, WhatsAppProvider } from './types.js';

export type ProviderSet = {
  whatsapp: WhatsAppProvider;
  sms: SmsProvider;
  maps: MapsProvider;
  storage: StorageProvider;
};

export function createProviders(env: Pick<Env, 'WHATSAPP_PROVIDER' | 'SMS_PROVIDER' | 'MAPS_PROVIDER' | 'STORAGE_PROVIDER'>): ProviderSet {
  const whatsapp = env.WHATSAPP_PROVIDER === 'meta' ? new MetaWhatsAppProvider() : new FakeWhatsAppProvider();
  const sms = env.SMS_PROVIDER === 'gateway' ? new GatewaySmsProvider() : new FakeSmsProvider();
  const maps = env.MAPS_PROVIDER === 'google' ? new GoogleMapsProvider() : new FakeMapsProvider();
  const storage = env.STORAGE_PROVIDER === 's3' ? new S3StorageProvider() : new FakeStorageProvider();
  console.info(
    `Providers: whatsapp=${whatsapp.name} sms=${sms.name} maps=${maps.name} storage=${storage.name}`,
  );
  return { whatsapp, sms, maps, storage };
}
