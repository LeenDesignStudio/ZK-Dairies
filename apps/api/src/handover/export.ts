const SECRET_FIELDS = new Set([
  'passwordHash',
  'pinHash',
  'codeHash',
  'tokenHash',
  'rawCallback',
  'accessToken',
  'refreshToken',
]);

export type HandoverFile = {
  money: 'paisa';
  exportedAt: string;
  zones: unknown[];
  products: unknown[];
  customers: unknown[];
  addresses: unknown[];
  subscriptions: unknown[];
  riders: unknown[];
  deliveries: unknown[];
  invoices: unknown[];
  payments: unknown[];
  wallets: unknown[];
  ledger: unknown[];
  topUps: unknown[];
};

export function stripSecrets(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => stripSecrets(item));
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      if (SECRET_FIELDS.has(key)) {
        continue;
      }
      out[key] = stripSecrets(item);
    }
    return out;
  }
  return value;
}

export function handoverFile(input: Omit<HandoverFile, 'money'>): HandoverFile {
  const stripped = stripSecrets(input);
  if (stripped === null || typeof stripped !== 'object' || Array.isArray(stripped)) {
    throw new Error('Handover export was empty');
  }
  return { money: 'paisa', ...(stripped as Omit<HandoverFile, 'money'>) };
}
