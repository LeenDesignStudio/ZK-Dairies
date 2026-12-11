'use client';

import { messages, type MessageKey } from '@zk/i18n';
import { navFor } from '@zk/shared';
import {
  BarChart3,
  ClipboardList,
  House,
  Inbox,
  Map as MapIcon,
  Megaphone,
  MapPinned,
  Package,
  Receipt,
  Scale,
  Settings,
  Shield,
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
import { useLocale } from '@/lib/locale';
import { useSession } from '@/lib/session';

const mainOrder = [
  '/',
  '/dispatch',
  '/deliveries',
  '/customers',
  '/support',
  '/billing',
  '/reconciliation',
  '/inventory',
  '/reports',
] as const;
const phaseOrder = ['/wallet', '/map', '/promotions', '/campaigns'] as const;
const settingsOrder = [
  '/zones',
  '/products',
  '/templates',
  '/users',
  '/roles',
  '/security',
  '/audit',
  '/design',
] as const;

function settingsLabel(href: string, fallback: MessageKey): MessageKey {
  if (href === '/zones') {
    return 'admin.settings.tab.zones';
  }
  if (href === '/products') {
    return 'admin.settings.tab.products';
  }
  if (href === '/templates') {
    return 'admin.settings.tab.templates';
  }
  if (href === '/users') {
    return 'admin.settings.tab.users';
  }
  return fallback;
}

const icons: Record<string, LucideIcon> = {
  '/': House,
  '/dispatch': Truck,
  '/deliveries': ClipboardList,
  '/map': MapIcon,
  '/riders': Truck,
  '/zones': MapPinned,
  '/customers': Users,
  '/segments': Users,
  '/campaigns': Megaphone,
  '/support': Inbox,
  '/billing': Receipt,
  '/wallet': Wallet,
  '/promotions': Tag,
  '/reconciliation': Scale,
  '/inventory': Package,
  '/products': Package,
  '/reports': BarChart3,
  '/users': Settings,
  '/security': Shield,
  '/roles': Settings,
  '/templates': Settings,
  '/audit': Settings,
  '/design': Settings,
};

function selected(pathname: string, href: string): boolean {
  if (href === '/') {
    return pathname === '/';
  }
  return pathname === href || pathname.startsWith(`${href}/`);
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
  const initials = session.user.name
    .split(' ')
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');

  async function logout(): Promise<void> {
    await fetch('/backend/auth/logout', { method: 'POST', credentials: 'include' });
    setSession(null);
    router.replace('/login');
  }

  return (
    <div className="flex min-h-screen bg-[#F6F8F7]">
      <aside className="sticky top-0 flex h-screen w-64 shrink-0 flex-col overflow-hidden bg-[#0A4026] text-white">
        <div className="flex items-center gap-2 px-5 py-5">
          <span className="flex size-8 items-center justify-center rounded-lg bg-white">
            <Image src={mark} alt="" className="size-6 object-contain" />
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
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${on ? 'bg-[#00803A] font-medium text-white' : 'text-white/75 hover:bg-white/10'}`}
              >
                <Icon className="size-4" />
                {label}
              </Link>
            );
          })}
          {settings.length > 0 ? (
            <Link
              href={settings[0]?.href ?? '/zones'}
              className={`mt-1 flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${settingsActive ? 'bg-[#00803A] font-medium text-white' : 'text-white/75 hover:bg-white/10'}`}
            >
              <Settings className="size-4" />
              {t('admin.nav.settings')}
            </Link>
          ) : null}
          {phase.length > 0 ? (
            <p className="px-3 pb-1 pt-5 text-[11px] font-semibold tracking-wide text-white/40 uppercase">
              {t('admin.nav.phase2')}
            </p>
          ) : null}
          {phase.map((item) => {
            const Icon = icons[item.href] ?? House;
            const on = selected(pathname, item.href);
            const label = item.key in messages.en ? t(item.key as MessageKey) : item.key;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${on ? 'bg-[#00803A] font-medium text-white' : 'text-white/75 hover:bg-white/10'}`}
              >
                <Icon className="size-4" />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="relative z-10 shrink-0 border-t border-white/10 bg-[#0A4026] p-4">
          <div className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-full bg-white/15 text-xs font-semibold">
              {initials}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{session.user.name}</span>
              <span className="block truncate text-xs text-white/50">
                {roleLabel(session.user.roles[0] ?? '')}
              </span>
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <div className="flex gap-2 text-xs" aria-label={t('admin.language')}>
              <button
                type="button"
                className={locale === 'en' ? 'font-semibold text-white' : 'text-white/50'}
                onClick={() => setLocale('en')}
              >
                EN
              </button>
              <button
                type="button"
                className={locale === 'ur' ? 'font-semibold text-white' : 'text-white/50'}
                onClick={() => setLocale('ur')}
              >
                UR
              </button>
            </div>
            <button
              type="button"
              className="text-xs text-white/70 hover:text-white"
              onClick={() => void logout()}
            >
              {t('admin.logout')}
            </button>
          </div>
        </div>
      </aside>
      <div className="relative min-w-0 flex-1 p-8">
        {settingsActive ? (
          <div className="mb-6">
            <h1 className="text-3xl font-semibold tracking-tight text-[#0E2218]">
              {t('admin.nav.settings')}
            </h1>
            <p className="mt-1 text-sm text-[#4A5A52]">{t('admin.settings.lead')}</p>
            <div className="mt-4 flex gap-6 overflow-x-auto border-b border-[#E2E9E5]">
              {settings.map((item) => {
                const on = selected(pathname, item.href);
                const label = settingsLabel(item.href, item.key as MessageKey);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`-mb-px shrink-0 border-b-2 pb-3 text-sm ${on ? 'border-[#00803A] font-medium text-[#0E2218]' : 'border-transparent text-[#4A5A52]'}`}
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
  );
}
