import { Secret, TOTP } from 'otpauth';

const ISSUER = 'ZK Premier Dairies';

function totp(secret: string, label: string): TOTP {
  return new TOTP({
    issuer: ISSUER,
    label,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secret),
  });
}

export function createTotpSecret(): string {
  return new Secret({ size: 20 }).base32;
}

export function totpUrl(email: string, secret: string): string {
  return totp(secret, email).toString();
}

export function totpValid(secret: string, code: string): boolean {
  return totp(secret, 'staff').validate({ token: code, window: 1 }) !== null;
}
