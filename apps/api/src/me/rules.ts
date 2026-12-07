const DAY_MS = 24 * 60 * 60 * 1000;

export function isoDate(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) {
    return null;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return value;
}

export function spanDays(from: string, to: string): number | null {
  const start = isoDate(from);
  const end = isoDate(to);
  if (!start || !end) {
    return null;
  }
  return Math.round((Date.parse(`${end}T00:00:00.000Z`) - Date.parse(`${start}T00:00:00.000Z`)) / DAY_MS);
}

export function validPin(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

export function validStars(stars: number): boolean {
  return Number.isInteger(stars) && stars >= 1 && stars <= 5;
}

export function orderAmount(lines: readonly { qty: number; price: number }[]): number | null {
  let total = 0;
  for (const line of lines) {
    if (!Number.isInteger(line.qty) || line.qty < 1 || !Number.isInteger(line.price) || line.price < 0) {
      return null;
    }
    total += line.qty * line.price;
  }
  return total;
}

export function statementCsv(rows: readonly { at: string; type: string; amount: number }[]): string {
  const lines = ['date,type,amount'];
  for (const row of rows) {
    lines.push(`${row.at},${row.type},${row.amount}`);
  }
  return lines.join('\n');
}

export function asDay(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

export function dayIso(value: Date): string {
  return value.toISOString().slice(0, 10);
}
