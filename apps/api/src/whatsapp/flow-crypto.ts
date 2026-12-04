import { createCipheriv, createDecipheriv, privateDecrypt, constants } from 'node:crypto';

export class FlowCryptoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FlowCryptoError';
  }
}

export type DecryptedFlow = {
  payload: unknown;
  aesKey: Buffer;
  iv: Buffer;
};

function field(body: unknown, key: string): string {
  if (typeof body !== 'object' || body === null) {
    throw new FlowCryptoError('Encrypted payload is missing');
  }
  const value = (body as Record<string, unknown>)[key];
  if (typeof value !== 'string' || value.length === 0) {
    throw new FlowCryptoError('Encrypted payload is missing');
  }
  return value;
}

export function decryptFlowRequest(privateKeyPem: string, body: unknown): DecryptedFlow {
  try {
    const aesKey = privateDecrypt(
      {
        key: privateKeyPem,
        padding: constants.RSA_PKCS1_OAEP_PADDING,
        oaepHash: 'sha256',
      },
      Buffer.from(field(body, 'encrypted_aes_key'), 'base64'),
    );
    const iv = Buffer.from(field(body, 'initial_vector'), 'base64');
    const encrypted = Buffer.from(field(body, 'encrypted_flow_data'), 'base64');
    const tag = encrypted.subarray(encrypted.length - 16);
    const data = encrypted.subarray(0, encrypted.length - 16);
    const decipher = createDecipheriv('aes-128-gcm', aesKey, iv);
    decipher.setAuthTag(tag);
    const json = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
    return { payload: JSON.parse(json) as unknown, aesKey, iv };
  } catch (error) {
    if (error instanceof FlowCryptoError) {
      throw error;
    }
    throw new FlowCryptoError('Decryption failed');
  }
}

export function encryptFlowResponse(response: unknown, aesKey: Buffer, iv: Buffer): string {
  const flipped = Buffer.from(iv.map((byte) => byte ^ 0xff));
  const cipher = createCipheriv('aes-128-gcm', aesKey, flipped);
  const body = Buffer.concat([cipher.update(JSON.stringify(response), 'utf8'), cipher.final(), cipher.getAuthTag()]);
  return body.toString('base64');
}
