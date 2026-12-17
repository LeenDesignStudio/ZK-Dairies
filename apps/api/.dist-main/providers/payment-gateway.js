import { hashMatches, integrityHash } from './payment-hash.js';
export const SANDBOX_SALT = 'zk-sandbox-integrity';
const CALLBACK_FIELDS = {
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
export function readSignedCallback(secret, name, payload) {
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
export class FakePaymentGateway {
    name;
    /** When set, inquire returns this instead of a paid sandbox result. */
    inquiry = null;
    inquiries = [];
    constructor(name) {
        this.name = name;
    }
    checkout(input) {
        const url = `https://payments.sandbox.invalid/${this.name}?ref=${encodeURIComponent(input.topUpId)}&amount=${input.amount}`;
        return Promise.resolve({ url });
    }
    readCallback(payload) {
        return readSignedCallback(SANDBOX_SALT, this.name, payload);
    }
    inquire(input) {
        this.inquiries.push(input);
        if (this.inquiry) {
            return Promise.resolve(this.inquiry);
        }
        return Promise.resolve({ paid: true, failed: false, amount: input.amount, gatewayRef: `sandbox:${input.topUpId}` });
    }
}
function flag(value) {
    return value === true || value === 'true';
}
export class LivePaymentGateway {
    name;
    config;
    fetchImpl;
    constructor(name, config, fetchImpl = fetch) {
        this.name = name;
        this.config = config;
        this.fetchImpl = fetchImpl;
    }
    async checkout(input) {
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
    readCallback(payload) {
        return readSignedCallback(this.ready().secret, this.name, payload);
    }
    async inquire(input) {
        const config = this.ready();
        const response = await this.fetchImpl(config.inquiryUrl, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ topUpId: input.topUpId, amount: String(input.amount) }),
        });
        if (!response.ok) {
            throw new Error('not configured');
        }
        const body = (await response.json());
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
    ready() {
        if (!this.config) {
            throw new Error('not configured');
        }
        return this.config;
    }
    checkoutFields(config, input) {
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
    gateways;
    constructor(gateways) {
        this.gateways = gateways;
    }
    gateway(name) {
        return this.gateways[name];
    }
}
function liveConfig(name, merchantId, secret, checkoutUrl, inquiryUrl, returnUrl) {
    if (!merchantId || !secret || !checkoutUrl || !inquiryUrl) {
        return null;
    }
    return { name, merchantId, secret, checkoutUrl, inquiryUrl, returnUrl };
}
export function createPaymentGateways(env) {
    if (env.PAYMENTS_PROVIDER === 'fake') {
        return new PaymentGatewaySet({
            jazzcash: new FakePaymentGateway('jazzcash'),
            easypaisa: new FakePaymentGateway('easypaisa'),
            card: new FakePaymentGateway('card'),
        });
    }
    return new PaymentGatewaySet({
        jazzcash: new LivePaymentGateway('jazzcash', liveConfig('jazzcash', env.JAZZCASH_MERCHANT_ID, env.JAZZCASH_INTEGRITY_SALT, env.JAZZCASH_CHECKOUT_URL, env.JAZZCASH_INQUIRY_URL, env.PAYMENTS_RETURN_URL)),
        easypaisa: new LivePaymentGateway('easypaisa', liveConfig('easypaisa', env.EASYPAISA_STORE_ID, env.EASYPAISA_HASH_KEY, env.EASYPAISA_CHECKOUT_URL, env.EASYPAISA_INQUIRY_URL, env.PAYMENTS_RETURN_URL)),
        card: new LivePaymentGateway('card', liveConfig('card', env.CARD_MERCHANT_ID, env.CARD_INTEGRITY_SALT, env.CARD_CHECKOUT_URL, env.CARD_INQUIRY_URL, env.PAYMENTS_RETURN_URL)),
    });
}
//# sourceMappingURL=payment-gateway.js.map