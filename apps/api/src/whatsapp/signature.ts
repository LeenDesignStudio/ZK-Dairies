import { createHmac, timingSafeEqual } from 'node:crypto';

export function signWhatsApp(secret: string, raw: Buffer): string {
  return `sha256=${createHmac('sha256', secret).update(raw).digest('hex')}`;
}

export function signatureValid(secret: string, raw: Buffer, received: string | undefined): boolean {
  if (!received || received.length === 0) {
    return false;
  }
  const expected = Buffer.from(signWhatsApp(secret, raw));
  const actual = Buffer.from(received);
  if (expected.length !== actual.length) {
    return false;
  }
  return timingSafeEqual(expected, actual);
}
