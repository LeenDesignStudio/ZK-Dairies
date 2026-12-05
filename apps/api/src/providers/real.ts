import type { MapsProvider, SmsProvider, StorageProvider } from './types.js';
export { MetaWhatsAppProvider } from './meta-whatsapp.js';

function notConfigured(): never {
  throw new Error('not configured');
}

export class GatewaySmsProvider implements SmsProvider {
  readonly name = 'gateway';
  async send(): Promise<{ id: string }> {
    notConfigured();
  }
}

export class GoogleMapsProvider implements MapsProvider {
  readonly name = 'google';
  async geocode(): Promise<{ lat: string; lng: string; formatted: string }> {
    notConfigured();
  }

  async optimiseRoute(): Promise<string[] | null> {
    notConfigured();
  }
}

export class S3StorageProvider implements StorageProvider {
  readonly name = 's3';
  async put(): Promise<{ key: string }> {
    notConfigured();
  }
  async signedUrl(): Promise<string> {
    notConfigured();
  }
}
