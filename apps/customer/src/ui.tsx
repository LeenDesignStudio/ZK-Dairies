import { t, type Locale, type MessageKey } from '@zk/i18n';
import { TabBar, type BadgeTone, type Tab } from '@zk/mobile-ui';
import { formatPaisa } from '@zk/shared';
import { useRouter, type Href } from 'expo-router';
import type { Plan, Product } from './client';

/** Fill `{name}` slots in a catalogue string. */
export function fill(
  locale: Locale,
  key: MessageKey,
  values: Record<string, string | number>,
): string {
  return t(locale, key).replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : match,
  );
}

/** PKR without paisa when the amount is whole, as the designs show it. */
export function rupees(paisa: number, locale: Locale): string {
  const text = formatPaisa(paisa, locale);
  return text.endsWith('.00') ? text.slice(0, -3) : text;
}

/** What the active plans cost per day, in paisa. */
export function dailyCost(plans: Plan[], products: Product[]): number {
  return plans
    .filter((plan) => plan.status === 'ACTIVE')
    .reduce((sum, plan) => {
      const product = products.find(
        (item) => item.name === plan.product && item.unit === plan.unit,
      );
      return sum + (product ? product.price * plan.qty : 0);
    }, 0);
}

export function daysOfMilk(balance: number, perDay: number): number | null {
  if (perDay <= 0) {
    return null;
  }
  return Math.max(0, Math.floor(balance / perDay));
}

export function slotLabel(locale: Locale, slot: string): string {
  return slot === 'EVENING' ? t(locale, 'app.evening') : t(locale, 'app.morning');
}

export function qtyText(qty: number, unit: string, product?: string): string {
  return `${qty} × ${[unit, product].filter((part) => part && part.length > 0).join(' ')}`;
}

export type TabKey = 'home' | 'plans' | 'wallet' | 'track' | 'account';

const ROUTES: Record<TabKey, string> = {
  home: '/home',
  plans: '/subscriptions',
  wallet: '/wallet',
  track: '/track',
  account: '/profile',
};

export function CustomerTabs({ locale, active }: { locale: Locale; active: TabKey }) {
  const router = useRouter();
  const tabs: Tab[] = [
    { key: 'home', label: t(locale, 'cx.tab.home'), icon: 'home' },
    { key: 'plans', label: t(locale, 'cx.tab.plans'), icon: 'cal' },
    { key: 'wallet', label: t(locale, 'cx.tab.wallet'), icon: 'wallet' },
    { key: 'track', label: t(locale, 'cx.tab.track'), icon: 'pin' },
    { key: 'account', label: t(locale, 'cx.tab.account'), icon: 'user' },
  ];
  return (
    <TabBar
      tabs={tabs}
      active={active}
      onPress={(key) => {
        if (key !== active) {
          router.replace(ROUTES[key as TabKey] as Href);
        }
      }}
    />
  );
}

export function toneFor(status: string): BadgeTone {
  if (status === 'DELIVERED' || status === 'CONFIRMED') {
    return 'success';
  }
  if (status === 'FAILED' || status === 'MISSED') {
    return 'danger';
  }
  if (status === 'SKIPPED' || status === 'PAUSED') {
    return 'neutral';
  }
  return 'brand';
}

export function methodName(locale: Locale, method: string): string {
  if (method === 'jazzcash') {
    return t(locale, 'cx.top.jazz');
  }
  if (method === 'easypaisa') {
    return t(locale, 'cx.top.easy');
  }
  return t(locale, 'cx.top.card');
}
