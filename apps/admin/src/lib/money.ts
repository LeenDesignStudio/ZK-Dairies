/** Whole rupees, or rupees and one or two decimals, as integer paisa. A leading minus is a debit. */
export function rupeesToPaisa(text: string): number | null {
  const trimmed = text.trim();
  const negative = trimmed.startsWith('-');
  const body = negative ? trimmed.slice(1) : trimmed;
  if (!/^\d+(\.\d{1,2})?$/.test(body)) {
    return null;
  }
  const [whole, frac = ''] = body.split('.');
  const paisa = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  if (!Number.isSafeInteger(paisa) || paisa > 100_000_000) {
    return null;
  }
  return negative ? -paisa : paisa;
}
