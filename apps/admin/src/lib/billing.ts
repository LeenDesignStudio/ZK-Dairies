import type { BadgeTone } from '@/components/kit';

export type InvoiceState = 'PAID' | 'UNPAID' | 'PART' | 'PENDING' | 'OVERDUE' | 'CARRIED' | 'CREDIT';
export type PaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'OTHER';
export type PaymentStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED';

/** INV-0142 or CN-0007, the way invoices and credit notes are printed. */
export function documentNumber(kind: string, number: number): string {
  return `${kind === 'CREDIT_NOTE' ? 'CN' : 'INV'}-${String(number).padStart(4, '0')}`;
}

export const stateTone: Record<InvoiceState, BadgeTone> = {
  PAID: 'success',
  UNPAID: 'neutral',
  PART: 'warning',
  PENDING: 'brand',
  OVERDUE: 'danger',
  CARRIED: 'neutral',
  CREDIT: 'brand',
};

export const paymentTone: Record<PaymentStatus, BadgeTone> = { PENDING: 'warning', CONFIRMED: 'success', REJECTED: 'danger' };

/** Whole rupees, as the billing screens show amounts in tables ("4,620"). */
export function plainRupees(paisa: number): string {
  return new Intl.NumberFormat('en-PK', { maximumFractionDigits: 0 }).format(Math.round(paisa / 100));
}
