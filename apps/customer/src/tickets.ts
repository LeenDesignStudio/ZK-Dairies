import type { MessageKey } from '@zk/i18n';
import type { Tone } from '@zk/mobile-ui';

export const ABOUT = [
  { value: 'MISSED_DELIVERY', label: 'cust.support.missed' },
  { value: 'QUALITY', label: 'cust.support.quality' },
  { value: 'BILLING', label: 'cust.support.billing' },
  { value: 'RIDER', label: 'cust.support.rider' },
  { value: 'ADDRESS', label: 'cust.support.address' },
  { value: 'OTHER', label: 'cust.support.other' },
] as const;
export type About = (typeof ABOUT)[number]['value'];

export function aboutKey(category: string): MessageKey {
  return ABOUT.find((item) => item.value === category)?.label ?? (category === 'DELIVERY' ? 'cust.topics.delivery' : 'cust.support.other');
}

export function ticketLook(status: string): { label: MessageKey; tone: Tone; open: boolean } {
  if (status === 'RESOLVED' || status === 'CLOSED') {
    return { label: 'cust.support.resolved', tone: 'success', open: false };
  }
  return status === 'WAITING' ? { label: 'cust.support.waiting', tone: 'warning', open: true } : { label: 'cust.support.open', tone: 'brand', open: true };
}

export function ticketNumber(number: number): string {
  return `T-${String(number).padStart(4, '0')}`;
}
