export type PaymentSlice = { invoiceId: string; amount: number };

export type Allocation = { slices: PaymentSlice[]; unallocated: number };

/** Oldest-first stays the full list. A chosen invoice is the only target. */
export function allocationTargets<T extends { id: string }>(rows: readonly T[], invoiceId: string | undefined): T[] | null {
  if (!invoiceId) {
    return [...rows];
  }
  const chosen = rows.find((row) => row.id === invoiceId);
  return chosen ? [chosen] : null;
}

/** Apply a payment to open invoices in the order given, which the caller sorts oldest first. */
export function allocate(amount: number, invoices: readonly { id: string; remaining: number }[]): Allocation {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new Error('Payment amount must be a positive number of paisa');
  }
  let left = amount;
  const slices: PaymentSlice[] = [];
  for (const invoice of invoices) {
    if (left === 0) {
      break;
    }
    if (!Number.isInteger(invoice.remaining) || invoice.remaining <= 0) {
      continue;
    }
    const take = Math.min(left, invoice.remaining);
    slices.push({ invoiceId: invoice.id, amount: take });
    left -= take;
  }
  return { slices, unallocated: left };
}

export function daysAfter(issuedOn: string, today: string): number {
  const start = Date.parse(`${issuedOn}T00:00:00.000Z`);
  const end = Date.parse(`${today}T00:00:00.000Z`);
  return Math.round((end - start) / 86_400_000);
}

/** Reminder offsets that fall on this day, are still unpaid, and have not been sent. */
export function dueReminderOffsets(input: {
  issuedOn: string;
  today: string;
  offsets: readonly number[];
  sent: readonly number[];
  balance: number;
}): number[] {
  if (input.balance <= 0) {
    return [];
  }
  const age = daysAfter(input.issuedOn, input.today);
  return input.offsets.filter((offset) => offset === age && !input.sent.includes(offset));
}

export function reminderDayList(value: unknown): number[] {
  const fallback = [2, 5, 7];
  if (!Array.isArray(value)) {
    return fallback;
  }
  const days = value.filter((item): item is number => typeof item === 'number' && Number.isInteger(item) && item >= 0 && item <= 60);
  const unique = [...new Set(days)].sort((left, right) => left - right);
  return unique.length > 0 ? unique : fallback;
}

export function weekStart(today: string): string {
  const date = new Date(`${today}T00:00:00.000Z`);
  const day = date.getUTCDay();
  const back = day === 0 ? 6 : day - 1;
  date.setUTCDate(date.getUTCDate() - back);
  return date.toISOString().slice(0, 10);
}

export function statementDue(weekday: number, today: string, balance: number, alreadySent: boolean): boolean {
  if (balance <= 0 || alreadySent) {
    return false;
  }
  return new Date(`${today}T00:00:00.000Z`).getUTCDay() === weekday;
}
