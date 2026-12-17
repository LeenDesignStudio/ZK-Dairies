import { createCipheriv, createDecipheriv, privateDecrypt, constants } from 'node:crypto';
export class FlowCryptoError extends Error {
    constructor(message) {
        super(message);
        this.name = 'FlowCryptoError';
    }
}
function field(body, key) {
    if (typeof body !== 'object' || body === null) {
        throw new FlowCryptoError('Encrypted payload is missing');
    }
    const value = body[key];
    if (typeof value !== 'string' || value.length === 0) {
        throw new FlowCryptoError('Encrypted payload is missing');
    }
    return value;
}
export function decryptFlowRequest(privateKeyPem, body) {
    try {
        const aesKey = privateDecrypt({
            key: privateKeyPem,
            padding: constants.RSA_PKCS1_OAEP_PADDING,
            oaepHash: 'sha256',
        }, Buffer.from(field(body, 'encrypted_aes_key'), 'base64'));
        const iv = Buffer.from(field(body, 'initial_vector'), 'base64');
        const encrypted = Buffer.from(field(body, 'encrypted_flow_data'), 'base64');
        const tag = encrypted.subarray(encrypted.length - 16);
        const data = encrypted.subarray(0, encrypted.length - 16);
        const decipher = createDecipheriv('aes-128-gcm', aesKey, iv);
        decipher.setAuthTag(tag);
        const json = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
        return { payload: JSON.parse(json), aesKey, iv };
    }
    catch (error) {
        if (error instanceof FlowCryptoError) {
            throw error;
        }
        throw new FlowCryptoError('Decryption failed');
    }
}
export function encryptFlowResponse(response, aesKey, iv) {
    const flipped = Buffer.from(iv.map((byte) => byte ^ 0xff));
    const cipher = createCipheriv('aes-128-gcm', aesKey, flipped);
    const body = Buffer.concat([cipher.update(JSON.stringify(response), 'utf8'), cipher.final(), cipher.getAuthTag()]);
    return body.toString('base64');
}
//# sourceMappingURL=flow-crypto.js.map