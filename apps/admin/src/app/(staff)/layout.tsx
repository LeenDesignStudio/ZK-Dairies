'use client';

import { messages, type MessageKey } from '@zk/i18n';
import { navFor } from '@zk/shared';
import {
  BarChart3,
  ChartLine,
  ClipboardList,
  House,
  Inbox,
  Map as MapIcon,
  Megaphone,
  Package,
  Receipt,
  Scale,
  Settings,
  Tag,
  Truck,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import mark from '@/assets/mark.png';
import { InboxButton, ProfileMenu } from '@/components/top-bar';
import { useLocale } from '@/lib/locale';
import { useSession } from '@/lib/session';

const mainOrder = ['/', '/dispatch', '/deliveries', '/customers', '/support', '/billing', '/reconciliation', '/inventory', '/reports'] as const;
const phaseOrder = ['/wallet', '/map', '/promotions', '/campaigns', '/analytics'] as const;
const settingsOrder = ['/zones', '/products', '/users', '/templates', '/holidays', '/audit', '/business', '/security'] as const;
/** Pages that open from another page, so its line in the menu stays marked. */
const parents: Record<string, string> = { '/segments': '/campaigns', '/riders/devices': '/map', '/riders/payouts': '/map', '/riders': '/dispatch', '/roles': '/users' };

const settingsLabels: Record<string, MessageKey> = {
  '/zones': 'admin.settings.tab.zones',
  '/products': 'admin.settings.tab.products',
  '/templates': 'admin.settings.tab.templates',
  '/users': 'admin.settings.tab.users',
};

const icons: Record<string, LucideIcon> = {
  '/': House,
  '/dispatch': Truck,
  '/deliveries': ClipboardList,
  '/map': MapIcon,
  '/customers': Users,
  '/campaigns': Megaphone,
  '/support': Inbox,
  '/billing': Receipt,
  '/wallet': Wallet,
  '/promotions': Tag,
  '/reconciliation': Scale,
  '/inventory': Package,
  '/reports': BarChart3,
  '/analytics': ChartLine,
};

function selected(pathname: string, href: string): boolean {
  if (href === '/') {
    return pathname === '/';
  }
  const parent = Object.entries(parents).find(([path]) => pathname === path || pathname.startsWith(`${path}/`))?.[1];
  const open = parent ?? pathname;
  return open === href || open.startsWith(`${href}/`);
}

function roleLabel(code: string): string {
  return code
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export default function StaffLayout({ children }: { children: ReactNode }) {
  const { session, setSession } = useSession();
  const { locale, setLocale, t } = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  if (!session) {
    return null;
  }
  const allowed = new Map(navFor(session.user.roles).map((item) => [item.href, item]));
  const main = mainOrder.flatMap((href) => {
    const item = allowed.get(href);
    return item ? [item] : [];
  });
  const phase = phaseOrder.flatMap((href) => {
    const item = allowed.get(href);
    return item ? [item] : [];
  });
  const settings = settingsOrder.flatMap((href) => {
    const item = allowed.get(href);
    return item ? [item] : [];
  });
  const settingsActive = settingsOrder.some((href) => selected(pathname, href));
  const current = [...main, ...phase].find((item) => selected(pathname, item.href));
  const CurrentIcon = settingsActive ? Settings : current ? (icons[current.href] ?? House) : null;
  const currentLabel = settingsActive ? t('admin.nav.settings') : current ? (current.key in messages.en ? t(current.key as MessageKey) : current.key) : '';
  const canInbox = allowed.has('/support');
  const today = new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());

  async function logout(): Promise<void> {
    await fetch('/backend/auth/logout', { method: 'POST', credentials: 'include' });
    setSession(null);
    router.replace('/login');
  }

  return (
    <div className="flex min-h-screen bg-[#F6F8F7] print:bg-white">
      <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col overflow-hidden bg-[#0E2218] text-white print:hidden">
        <div className="flex items-center gap-2 px-5 py-5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-white">
            <Image src={mark} alt="" className="size-7 object-contain" priority />
          </span>
          <span className="text-sm font-semibold tracking-tight">ZK Premier</span>
        </div>
        <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3">
          {main.map((item) => {
            const Icon = icons[item.href] ?? House;
            const on = selected(pathname, item.href);
            const label = item.key in messages.en ? t(item.key as MessageKey) : item.key;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${on ? 'bg-[#0A3B22] font-semibold text-white' : 'text-white/75 hover:bg-white/10'}`}
              >
                <Icon className="size-4" />
                {label}
              </Link>
            );
          })}
          {settings.length > 0 ? (
            <Link
              href={settings[0]?.href ?? '/zones'}
              className={`mt-1 flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${settingsActive ? 'bg-[#0A3B22] font-semibold text-white' : 'text-white/75 hover:bg-white/10'}`}
            >
              <Settings className="size-4" />
              {t('admin.nav.settings')}
            </Link>
          ) : null}
          {phase.length > 0 ? (
            <p className="px-3 pb-1 pt-5 text-[11px] font-semibold tracking-wide text-white/40 uppercase">{t('admin.nav.phase2')}</p>
          ) : null}
          {phase.map((item) => {
            const Icon = icons[item.href] ?? House;
            const on = selected(pathname, item.href);
            const label = item.key in messages.en ? t(item.key as MessageKey) : item.key;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${on ? 'bg-[#0A3B22] font-semibold text-white' : 'text-white/75 hover:bg-white/10'}`}
              >
                <Icon className="size-4" />
                {label}
              </Link>
            );
          })}
        </nav>
      </aside>
      <div className="relative min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex h-19 items-center gap-6 border-b border-[#E2E9E5] bg-white/85 px-8 backdrop-blur-md print:hidden">
          <div className="hidden min-w-0 shrink-0 items-center gap-3 lg:flex">
            {CurrentIcon ? (
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#E6F2EA] text-[#00803A]">
                <CurrentIcon className="size-[18px]" />
              </span>
            ) : null}
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-[15px] font-semibold text-[#0E2218]">{currentLabel}</span>
              <span className="block truncate text-xs text-[#6B7A72]">{today}</span>
            </span>
          </div>
          <div className="flex-1" />
          <div className="flex shrink-0 items-center gap-3">
            {canInbox ? <InboxButton /> : null}
            <div role="group" aria-label={t('admin.language')} className="flex rounded-full bg-[#EEF3F0] p-1 text-xs">
              {(['en', 'ur'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  aria-pressed={locale === code}
                  onClick={() => setLocale(code)}
                  className={`rounded-full px-3 py-1 transition-colors ${locale === code ? 'bg-white font-semibold text-[#0E2218] shadow-sm' : 'text-[#6B7A72] hover:text-[#0E2218]'}`}
                >
                  {code === 'en' ? 'EN' : 'اردو'}
                </button>
              ))}
            </div>
            <span className="h-8 w-px bg-[#E2E9E5]" />
            <ProfileMenu name={session.user.name} email={session.user.email} role={roleLabel(session.user.roles[0] ?? '')} signOutLabel={t('admin.logout')} onSignOut={() => void logout()} />
          </div>
        </header>
        <div className="relative p-8 print:p-0">
        {settingsActive ? (
          <div className="mb-6">
            <h1 className="text-3xl font-semibold tracking-tight text-[#0E2218]">{t('admin.nav.settings')}</h1>
            <p className="mt-1 text-sm text-[#4A5A52]">{t('admin.settings.lead')}</p>
            <div className="mt-4 flex gap-6 overflow-x-auto border-b border-[#E2E9E5]">
              {settings.map((item) => {
                const on = selected(pathname, item.href);
                const label = settingsLabels[item.href] ?? (item.key as MessageKey);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`-mb-px shrink-0 border-b-2 pb-3 text-sm ${on ? 'border-[#00803A] font-semibold text-[#00803A]' : 'border-transparent text-[#4A5A52]'}`}
                  >
                    {t(label)}
                  </Link>
                );
              })}
            </div>
          </div>
        ) : null}
        {children}
        </div>
      </div>
    </div>
  );
}
