import type { WriteResult } from './api';
import type { Meta } from './queue';

export type CashInput = { customerId: string; name: string; amount: number; kind: 'INVOICE' | 'WALLET'; key: string; stopId?: string };

export type Receipt = {
  name: string;
  amount: number;
  kind: 'INVOICE' | 'WALLET';
  saved: boolean;
  receipt: string;
  at: string;
  balance: number | null;
  sent: string[];
};

type Act = (path: string, body: Record<string, unknown>, meta: Meta) => Promise<WriteResult>;

let last: Receipt | null = null;

/** The receipt the rider is looking at. */
export function lastReceipt(): Receipt | null {
  return last;
}

/** The key is made once for each handful of cash, so sending it again never counts it twice. */
export function cashKey(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function recordCash(act: Act, input: CashInput): Promise<Receipt> {
  const wallet = input.kind === 'WALLET';
  const result = await act(
    wallet ? '/run/topup' : '/run/cash',
    { customerId: input.customerId, amount: input.amount, key: input.key },
    { action: wallet ? 'WALLET' : 'CASH', name: input.name, stopId: input.stopId },
  );
  const row = !result.queued && typeof result.value === 'object' && result.value !== null ? (result.value as Record<string, unknown>) : {};
  last = {
    name: input.name,
    amount: input.amount,
    kind: input.kind,
    saved: result.queued,
    receipt: typeof row.receipt === 'string' ? row.receipt : '',
    at: typeof row.at === 'string' ? row.at : new Date().toISOString(),
    balance: typeof row.balance === 'number' ? row.balance : null,
    sent: Array.isArray(row.sent) ? (row.sent as unknown[]).filter((channel): channel is string => typeof channel === 'string') : [],
  };
  return last;
}
