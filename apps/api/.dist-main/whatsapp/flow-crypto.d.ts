export declare class FlowCryptoError extends Error {
    constructor(message: string);
}
export type DecryptedFlow = {
    payload: unknown;
    aesKey: Buffer;
    iv: Buffer;
};
export declare function decryptFlowRequest(privateKeyPem: string, body: unknown): DecryptedFlow;
export declare function encryptFlowResponse(response: unknown, aesKey: Buffer, iv: Buffer): string;
//# sourceMappingURL=flow-crypto.d.ts.map