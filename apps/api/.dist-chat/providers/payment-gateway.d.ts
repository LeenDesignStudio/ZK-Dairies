import type { Env } from '../env.js';
export declare const SANDBOX_SALT = "zk-sandbox-integrity";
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
    checkout(input: {
        topUpId: string;
        amount: number;
    }): Promise<{
        url: string;
    }>;
    /** Null when the signature does not match. The paid flag is not used to credit a wallet. */
    readCallback(payload: Record<string, string>): CallbackClaim | null;
    inquire(input: {
        topUpId: string;
        amount: number;
    }): Promise<Inquiry>;
}
export declare function readSignedCallback(secret: string, name: GatewayName, payload: Record<string, string>): CallbackClaim | null;
export declare class FakePaymentGateway implements PaymentGateway {
    readonly name: GatewayName;
    /** When set, inquire returns this instead of a paid sandbox result. */
    inquiry: Inquiry | null;
    readonly inquiries: {
        topUpId: string;
        amount: number;
    }[];
    constructor(name: GatewayName);
    checkout(input: {
        topUpId: string;
        amount: number;
    }): Promise<{
        url: string;
    }>;
    readCallback(payload: Record<string, string>): CallbackClaim | null;
    inquire(input: {
        topUpId: string;
        amount: number;
    }): Promise<Inquiry>;
}
export type LivePaymentConfig = {
    name: GatewayName;
    merchantId: string;
    secret: string;
    checkoutUrl: string;
    inquiryUrl: string;
    returnUrl: string;
};
export declare class LivePaymentGateway implements PaymentGateway {
    readonly name: GatewayName;
    private readonly config;
    private readonly fetchImpl;
    constructor(name: GatewayName, config: LivePaymentConfig | null, fetchImpl?: typeof fetch);
    checkout(input: {
        topUpId: string;
        amount: number;
    }): Promise<{
        url: string;
    }>;
    readCallback(payload: Record<string, string>): CallbackClaim | null;
    inquire(input: {
        topUpId: string;
        amount: number;
    }): Promise<Inquiry>;
    private ready;
    private checkoutFields;
}
export declare class PaymentGatewaySet {
    private readonly gateways;
    constructor(gateways: Record<GatewayName, PaymentGateway>);
    gateway(name: GatewayName): PaymentGateway;
}
export declare function createPaymentGateways(env: Pick<Env, 'PAYMENTS_PROVIDER' | 'PAYMENTS_RETURN_URL' | 'JAZZCASH_MERCHANT_ID' | 'JAZZCASH_INTEGRITY_SALT' | 'JAZZCASH_CHECKOUT_URL' | 'JAZZCASH_INQUIRY_URL' | 'EASYPAISA_STORE_ID' | 'EASYPAISA_HASH_KEY' | 'EASYPAISA_CHECKOUT_URL' | 'EASYPAISA_INQUIRY_URL' | 'CARD_MERCHANT_ID' | 'CARD_INTEGRITY_SALT' | 'CARD_CHECKOUT_URL' | 'CARD_INQUIRY_URL'>): PaymentGatewaySet;
//# sourceMappingURL=payment-gateway.d.ts.map