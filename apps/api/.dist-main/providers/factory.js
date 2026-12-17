import { FakeEmailProvider, FakeMapsProvider, FakeMaskProvider, FakePushProvider, FakeSmsProvider, FakeStorageProvider, FakeWhatsAppProvider, LiveMaskProvider, } from './fake.js';
import { MetaWhatsAppProvider } from './meta-whatsapp.js';
import { createPaymentGateways } from './payment-gateway.js';
import { GatewayEmailProvider, GatewayPushProvider, GatewaySmsProvider, GoogleMapsProvider, S3StorageProvider } from './real.js';
export function createProviders(env) {
    const whatsapp = env.WHATSAPP_PROVIDER === 'meta'
        ? new MetaWhatsAppProvider({
            token: env.WHATSAPP_ACCESS_TOKEN,
            phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID,
            graphVersion: env.WHATSAPP_GRAPH_VERSION,
        })
        : new FakeWhatsAppProvider();
    const sms = env.SMS_PROVIDER === 'gateway' ? new GatewaySmsProvider() : new FakeSmsProvider();
    const email = env.EMAIL_PROVIDER === 'gateway' ? new GatewayEmailProvider() : new FakeEmailProvider();
    const maps = env.MAPS_PROVIDER === 'google' ? new GoogleMapsProvider(env.MAPS_API_KEY) : new FakeMapsProvider();
    const storage = env.STORAGE_PROVIDER === 's3' ? new S3StorageProvider() : new FakeStorageProvider();
    const push = env.PUSH_PROVIDER === 'gateway' ? new GatewayPushProvider() : new FakePushProvider();
    const mask = env.MASK_PROVIDER === 'live' ? new LiveMaskProvider() : new FakeMaskProvider();
    const payments = createPaymentGateways(env);
    console.info(`Providers: whatsapp=${whatsapp.name} sms=${sms.name} email=${email.name} maps=${maps.name} storage=${storage.name} push=${push.name} payments=${env.PAYMENTS_PROVIDER} mask=${mask.name}`);
    return { whatsapp, sms, email, maps, storage, push, payments, mask };
}
//# sourceMappingURL=factory.js.map