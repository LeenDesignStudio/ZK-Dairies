import type { Env } from '../env.js';
import { hashMatches, integrityHash } from './payment-hash.js';

export const SANDBOX_SALT = 'zk-sandbox-integrity';

export type GatewayName = 'jazzcash' | 'easypaisa' | 'card';

export type CallbackClaim = {
  topUpId: string;
  amount: number;
  gatewayRef: string;
  paid: boolean;
};

export type Inquiry = {
  paid: boolean;
  failed: boolean;
  amount: number;
  gatewayRef: string;
};

export interface PaymentGateway {
  readonly name: GatewayName;
  checkout(input: { topUpId: string; amount: number }): Promise<{ url: string }>;
  /** Null when the signature does not match. The paid flag is not used to credit a wallet. */
  readCallback(payload: Record<string, string>): CallbackClaim | null;
  inquire(input: { topUpId: string; amount: number }): Promise<Inquiry>;
}

type CallbackFields = { id: string; amount: string; code: string; ref: string; hash: string; paidCode: string };

const CALLBACK_FIELDS: Record<GatewayName, CallbackFields> = {
  jazzcash: {
    id: 'pp_BillReference',
    amount: 'pp_Amount',
    code: 'pp_ResponseCode',
    ref: 'pp_RetreivalReferenceNo',
    hash: 'pp_SecureHash',
    paidCode: '000',
  },
  easypaisa: {
    id: 'ep_orderRefNum',
    amount: 'ep_amount',
    code: 'ep_responseCode',
    ref: 'ep_transactionId',
    hash: 'ep_SecureHash',
    paidCode: '0000',
  },
  card: {
    id: 'cd_orderId',
    amount: 'cd_amount',
    code: 'cd_responseCode',
    ref: 'cd_txnId',
    hash: 'cd_SecureHash',
    paidCode: '00',
  },
};

export function readSignedCallback(secret: string, name: GatewayName, payload: Record<string, string>): CallbackClaim | null {
  const fields = CALLBACK_FIELDS[name];
  const hash = payload[fields.hash];
  if (!hash || !hashMatches(secret, payload, hash)) {
    return null;
  }
  const topUpId = payload[fields.id]?.trim() ?? '';
  const gatewayRef = payload[fields.ref]?.trim() ?? '';
  const amount = Number(payload[fields.amount]);
  if (topUpId.length === 0 || gatewayRef.length === 0 || !Number.isSafeInteger(amount) || amount <= 0) {
    return null;
  }
  return { topUpId, amount, gatewayRef, paid: payload[fields.code] === fields.paidCode };
}

export class FakePaymentGateway implements PaymentGateway {
  /** When set, inquire returns this instead of a paid sandbox result. */
  inquiry: Inquiry | null = null;
  readonly inquiries: { topUpId: string; amount: number }[] = [];

  constructor(readonly name: GatewayName) {}

  checkout(input: { topUpId: string; amount: number }): Promise<{ url: string }> {
    const url = `https://payments.sandbox.invalid/${this.name}?ref=${encodeURIComponent(input.topUpId)}&amount=${input.amount}`;
    return Promise.resolve({ url });
  }

  readCallback(payload: Record<string, string>): CallbackClaim | null {
    return readSignedCallback(SANDBOX_SALT, this.name, payload);
  }

  inquire(input: { topUpId: string; amount: number }): Promise<Inquiry> {
    this.inquiries.push(input);
    if (this.inquiry) {
      return Promise.resolve(this.inquiry);
    }
    return Promise.resolve({ paid: true, failed: false, amount: input.amount, gatewayRef: `sandbox:${input.topUpId}` });
  }
}

export type LivePaymentConfig = {
  name: GatewayName;
  merchantId: string;
  secret: string;
  checkoutUrl: string;
  inquiryUrl: string;
  returnUrl: string;
};

type InquiryResponse = {
  paid?: unknown;
  failed?: unknown;
  amount?: unknown;
  gatewayRef?: unknown;
  secureHash?: unknown;
};

function flag(value: unknown): boolean {
  return value === true || value === 'true';
}

export class LivePaymentGateway implements PaymentGateway {
  constructor(
    readonly name: GatewayName,
    private readonly config: LivePaymentConfig | null,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async checkout(input: { topUpId: string; amount: number }): Promise<{ url: string }> {
    const config = this.ready();
    const fields = this.checkoutFields(config, input);
    const hashName = CALLBACK_FIELDS[this.name].hash;
    const signed = { ...fields, [hashName]: integrityHash(config.secret, fields) };
    const url = new URL(config.checkoutUrl);
    for (const [key, value] of Object.entries(signed)) {
      url.searchParams.set(key, value);
    }
    return { url: url.toString() };
  }

  readCallback(payload: Record<string, string>): CallbackClaim | null {
    return readSignedCallback(this.ready().secret, this.name, payload);
  }

  async inquire(input: { topUpId: string; amount: number }): Promise<Inquiry> {
    const config = this.ready();
    const response = await this.fetchImpl(config.inquiryUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ topUpId: input.topUpId, amount: String(input.amount) }),
    });
    if (!response.ok) {
      throw new Error('not configured');
    }
    const body = (await response.json()) as InquiryResponse;
    const fields = {
      amount: String(body.amount ?? ''),
      failed: String(body.failed ?? ''),
      gatewayRef: String(body.gatewayRef ?? ''),
      paid: String(body.paid ?? ''),
    };
    if (typeof body.secureHash !== 'string' || !hashMatches(config.secret, fields, body.secureHash)) {
      throw new Error('Payment signature is not valid');
    }
    const amount = Number(fields.amount);
    if (!Number.isSafeInteger(amount) || amount <= 0 || fields.gatewayRef.trim().length === 0) {
      throw new Error('Payment could not be confirmed');
    }
    return { paid: flag(body.paid), failed: flag(body.failed), amount, gatewayRef: fields.gatewayRef };
  }

  private ready(): LivePaymentConfig {
    if (!this.config) {
      throw new Error('not configured');
    }
    return this.config;
  }

  private checkoutFields(config: LivePaymentConfig, input: { topUpId: string; amount: number }): Record<string, string> {
    const amount = String(input.amount);
    if (this.name === 'jazzcash') {
      return {
        pp_Amount: amount,
        pp_BillReference: input.topUpId,
        pp_MerchantID: config.merchantId,
        pp_ReturnURL: config.returnUrl,
      };
    }
    if (this.name === 'easypaisa') {
      return {
        ep_amount: amount,
        ep_orderRefNum: input.topUpId,
        ep_returnUrl: config.returnUrl,
        ep_storeId: config.merchantId,
      };
    }
    return {
      cd_amount: amount,
      cd_merchantId: config.merchantId,
      cd_orderId: input.topUpId,
      cd_returnUrl: config.returnUrl,
    };
  }
}

export class PaymentGatewaySet {
  constructor(private readonly gateways: Record<GatewayName, PaymentGateway>) {}

  gateway(name: GatewayName): PaymentGateway {
    return this.gateways[name];
  }
}

function liveConfig(
  name: GatewayName,
  merchantId: string | undefined,
  secret: string | undefined,
  checkoutUrl: string | undefined,
  inquiryUrl: string | undefined,
  returnUrl: string,
): LivePaymentConfig | null {
  if (!merchantId || !secret || !checkoutUrl || !inquiryUrl) {
    return null;
  }
  return { name, merchantId, secret, checkoutUrl, inquiryUrl, returnUrl };
}

export function createPaymentGateways(
  env: Pick<
    Env,
    | 'PAYMENTS_PROVIDER'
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
  >,
): PaymentGatewaySet {
  if (env.PAYMENTS_PROVIDER === 'fake') {
    return new PaymentGatewaySet({
      jazzcash: new FakePaymentGateway('jazzcash'),
      easypaisa: new FakePaymentGateway('easypaisa'),
      card: new FakePaymentGateway('card'),
    });
  }
  return new PaymentGatewaySet({
    jazzcash: new LivePaymentGateway(
      'jazzcash',
      liveConfig(
        'jazzcash',
        env.JAZZCASH_MERCHANT_ID,
        env.JAZZCASH_INTEGRITY_SALT,
        env.JAZZCASH_CHECKOUT_URL,
        env.JAZZCASH_INQUIRY_URL,
        env.PAYMENTS_RETURN_URL,
      ),
    ),
    easypaisa: new LivePaymentGateway(
      'easypaisa',
      liveConfig(
        'easypaisa',
        env.EASYPAISA_STORE_ID,
        env.EASYPAISA_HASH_KEY,
        env.EASYPAISA_CHECKOUT_URL,
        env.EASYPAISA_INQUIRY_URL,
        env.PAYMENTS_RETURN_URL,
      ),
    ),
    card: new LivePaymentGateway(
      'card',
      liveConfig('card', env.CARD_MERCHANT_ID, env.CARD_INTEGRITY_SALT, env.CARD_CHECKOUT_URL, env.CARD_INQUIRY_URL, env.PAYMENTS_RETURN_URL),
    ),
  });
}
