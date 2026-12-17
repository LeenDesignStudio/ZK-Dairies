import { createCipheriv, createDecipheriv, createHash, createHmac } from 'node:crypto';

const PREFIX = 'zk1.';
const SENSITIVE = new Set(['phone', 'addressText', 'text', 'reference', 'gatewayRef', 'contactEmail']);

export function isSealed(value: string): boolean {
  return value.startsWith(PREFIX);
}

function keyBytes(secret: string): Buffer {
  return createHash('sha256').update(secret).digest();
}

/** Same text and field always seal the same way, so an equality lookup still matches. */
export function seal(secret: string, field: string, plain: string): string {
  if (plain.length === 0 || isSealed(plain)) {
    return plain;
  }
  const key = keyBytes(secret);
  const iv = createHmac('sha256', key).update(`${field}\0${plain}`).digest().subarray(0, 12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${Buffer.concat([iv, tag, body]).toString('base64url')}`;
}

export function open(secret: string, field: string, stored: string): string {
  if (!isSealed(stored)) {
    return stored;
  }
  try {
    const raw = Buffer.from(stored.slice(PREFIX.length), 'base64url');
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const body = raw.subarray(28);
    const decipher = createDecipheriv('aes-256-gcm', keyBytes(secret), iv);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8');
    if (seal(secret, field, plain) !== stored) {
      return stored;
    }
    return plain;
  } catch {
    return stored;
  }
}

function plainObject(value: object): boolean {
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function sealFilter(secret: string, field: string, value: unknown): unknown {
  if (typeof value === 'string') {
    return seal(secret, field, value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => sealFilter(secret, field, item));
  }
  if (typeof value !== 'object' || value === null || !plainObject(value)) {
    return value;
  }
  const record = value as Record<string, unknown>;
  if (typeof record.equals === 'string') {
    record.equals = seal(secret, field, record.equals);
  }
  if (typeof record.not === 'string') {
    record.not = seal(secret, field, record.not);
  }
  if (Array.isArray(record.in)) {
    record.in = record.in.map((item: unknown) => (typeof item === 'string' ? seal(secret, field, item) : item));
  }
  return record;
}

export function sealInput(secret: string, value: unknown): void {
  if (Array.isArray(value)) {
    for (const item of value) {
      sealInput(secret, item);
    }
    return;
  }
  if (typeof value !== 'object' || value === null || !plainObject(value)) {
    return;
  }
  const record = value as Record<string, unknown>;
  for (const [key, entry] of Object.entries(record)) {
    if (SENSITIVE.has(key)) {
      record[key] = sealFilter(secret, key, entry);
      continue;
    }
    sealInput(secret, entry);
  }
}

export function openOutput(secret: string, value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => openOutput(secret, item));
  }
  if (typeof value !== 'object' || value === null || !plainObject(value)) {
    return value;
  }
  const record = value as Record<string, unknown>;
  for (const [key, entry] of Object.entries(record)) {
    if (SENSITIVE.has(key) && typeof entry === 'string') {
      record[key] = open(secret, key, entry);
      continue;
    }
    record[key] = openOutput(secret, entry);
  }
  return record;
}
