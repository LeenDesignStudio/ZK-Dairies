import { constants, createCipheriv, createDecipheriv, generateKeyPairSync, publicEncrypt, randomBytes, } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { decryptFlowRequest, encryptFlowResponse } from './flow-crypto.js';
describe('flow encryption', () => {
    it('decrypts a request and encrypts the response with the flipped initial vector', () => {
        const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
        const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
        const aesKey = randomBytes(16);
        const iv = randomBytes(16);
        const payload = { version: '3.0', action: 'ping' };
        const cipher = createCipheriv('aes-128-gcm', aesKey, iv);
        const encrypted = Buffer.concat([
            cipher.update(JSON.stringify(payload), 'utf8'),
            cipher.final(),
            cipher.getAuthTag(),
        ]);
        const body = {
            encrypted_aes_key: publicEncrypt({ key: publicKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, aesKey).toString('base64'),
            encrypted_flow_data: encrypted.toString('base64'),
            initial_vector: iv.toString('base64'),
        };
        const decrypted = decryptFlowRequest(pem, body);
        expect(decrypted.payload).toEqual(payload);
        const encoded = encryptFlowResponse({ data: { status: 'active' } }, decrypted.aesKey, decrypted.iv);
        const response = Buffer.from(encoded, 'base64');
        const flipped = Buffer.from(iv.map((byte) => byte ^ 0xff));
        const open = createDecipheriv('aes-128-gcm', aesKey, flipped);
        open.setAuthTag(response.subarray(response.length - 16));
        const json = Buffer.concat([open.update(response.subarray(0, response.length - 16)), open.final()]).toString('utf8');
        expect(JSON.parse(json)).toEqual({ data: { status: 'active' } });
    });
});
