import type { Plan, Stop } from './client';

/** Add-ons travel with milk, so they can go only to an address and day that already has a delivery. */
export function orderDays(stops: readonly Stop[], plans: readonly Plan[], addressId: string, from: string): string[] {
  const here = new Set(plans.filter((plan) => plan.addressId === addressId).map((plan) => plan.id));
  const days = stops.filter((stop) => stop.status === 'SCHEDULED' && stop.date >= from && here.has(stop.subscriptionId)).map((stop) => stop.date);
  return [...new Set(days)].sort();
}
