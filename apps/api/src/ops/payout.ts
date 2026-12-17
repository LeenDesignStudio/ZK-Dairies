/** What the rider is paid: delivered stops at the rate, plus the on-time bonus, less deductions. Null when it would go below zero. */
export function payoutTotal(input: { deliveries: number; ratePaisa: number; bonus: number; deductions: number }): number | null {
  if (![input.deliveries, input.ratePaisa, input.bonus, input.deductions].every((value) => Number.isSafeInteger(value) && value >= 0)) {
    return null;
  }
  const total = input.deliveries * input.ratePaisa + input.bonus - input.deductions;
  return total < 0 ? null : total;
}

/** Pay periods are the 1st to the 15th and the 16th to the end of the month. */
export function payPeriod(today: string): { from: string; to: string } {
  const month = today.slice(0, 7);
  if (Number(today.slice(8, 10)) <= 15) {
    return { from: `${month}-01`, to: `${month}-15` };
  }
  const [year, number] = month.split('-').map(Number);
  const last = new Date(Date.UTC(year ?? 1970, number ?? 1, 0)).getUTCDate();
  return { from: `${month}-16`, to: `${month}-${String(last).padStart(2, '0')}` };
}
