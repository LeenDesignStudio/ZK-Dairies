'use client';

import { messages, type MessageKey } from '@zk/i18n';
import { navFor } from '@zk/shared';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { LanguageSwitch, useLocale } from '@/lib/locale';
import { useSession } from '@/lib/session';

export default function StaffLayout({ children }: { children: ReactNode }) {
  const { session, setSession } = useSession();
  const { t } = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  if (!session) {
    return null;
  }
  const items = navFor(session.user.roles);

  async function logout(): Promise<void> {
    await fetch('/backend/auth/logout', { method: 'POST', credentials: 'include' });
    setSession(null);
    router.replace('/login');
  }

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="flex w-full flex-col gap-1 border-b p-4 md:w-56 md:border-e md:border-b-0">
        <p className="px-3 pb-2 text-sm font-medium">{t('admin.eyebrow')}</p>
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`rounded-md px-3 py-2 text-sm ${pathname === item.href ? 'bg-accent' : 'hover:bg-accent'}`}
          >
            {item.key in messages.en ? t(item.key as MessageKey) : item.key}
          </Link>
        ))}
        <LanguageSwitch />
        <Button className="mt-4" variant="outline" onClick={() => void logout()}>
          {t('admin.logout')}
        </Button>
      </aside>
      <div className="flex-1 p-6">{children}</div>
    </div>
  );
}
