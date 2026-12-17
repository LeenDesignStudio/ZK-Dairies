import { useSyncExternalStore } from 'react';

/** Add-ons picked so far, by product. It lives while the app is open and empties once the order is placed. */
export type Basket = Readonly<Record<string, number>>;

export const MAX_EACH = 20;

let basket: Basket = {};
const listeners = new Set<() => void>();

export function setInBasket(current: Basket, productId: string, qty: number): Basket {
  const rest = Object.fromEntries(Object.entries(current).filter(([id]) => id !== productId));
  return qty < 1 ? rest : { ...rest, [productId]: Math.min(qty, MAX_EACH) };
}

export function countOf(current: Basket): number {
  return Object.values(current).reduce((sum, qty) => sum + qty, 0);
}

export function putInBasket(productId: string, qty: number): void {
  basket = setInBasket(basket, productId, qty);
  listeners.forEach((tell) => tell());
}

export function emptyBasket(): void {
  basket = {};
  listeners.forEach((tell) => tell());
}

export function useBasket(): Basket {
  return useSyncExternalStore(
    (tell) => {
      listeners.add(tell);
      return () => listeners.delete(tell);
    },
    () => basket,
    () => basket,
  );
}
