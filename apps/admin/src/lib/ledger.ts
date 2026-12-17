import type { MessageKey } from '@zk/i18n';
import type { Words } from '@/lib/page';

export type LedgerLine = {
  id: string;
  walletId: string;
  at: string;
  amount: number;
  kind: string;
  method: string | null;
  qty: number | null;
  unit: string | null;
  stop: number | null;
  detail: string | null;
  reference: string | null;
  by: { kind: 'GATEWAY' | 'SYSTEM' | 'RIDER' | 'STAFF'; name: string | null };
};

const METHODS = ['jazzcash', 'easypaisa', 'card', 'bank', 'cash'] as const;

export function methodName(method: string, words: Words): string {
  const known = METHODS.find((item) => item === method);
  return known ? words.w(`ops.method.${known}`) : method;
}

/** "Top-up · JazzCash" or "Delivery · 2 × 1L · stop 35". */
export function entryText(line: LedgerLine, words: Words): string {
  return [
    words.w(`ops.entry.${line.kind}` as MessageKey),
    line.method ? methodName(line.method, words) : '',
    line.qty ? `${line.qty} × ${line.unit ?? ''}`.trim() : '',
    line.stop ? words.w('ops.entry.stop', { number: line.stop }) : '',
    line.detail ?? '',
  ]
    .filter(Boolean)
    .join(' · ');
}

export function entryBy(line: LedgerLine, words: Words): string {
  if (line.by.name) {
    return line.by.name;
  }
  return line.by.kind === 'GATEWAY' ? words.w('ops.gateway') : words.w('ops.system');
}
