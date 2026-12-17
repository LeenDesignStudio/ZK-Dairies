/** The gateway page of the payment in progress, so it can be opened again. Never written to the phone. */
let open: { id: string; url: string } | null = null;

export function keepPayment(id: string, url: string): void {
  open = { id, url };
}

export function paymentUrl(id: string): string | null {
  return open?.id === id ? open.url : null;
}
