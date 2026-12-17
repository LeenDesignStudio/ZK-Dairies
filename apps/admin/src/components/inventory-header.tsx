'use client';

import type { ReactNode } from 'react';
import { LinkTabs } from '@/components/kit';
import { PageHeader } from '@/components/screen';
import { useWords } from '@/lib/page';

export function InventoryHeader({ active, children }: { active: '/inventory' | '/inventory/products'; children?: ReactNode }) {
  const { w } = useWords();
  return (
    <>
      <PageHeader title={w('ops.inv.title')} lead={w('ops.inv.lead')}>{children}</PageHeader>
      <LinkTabs active={active} items={[{ href: '/inventory', label: w('ops.inv.cold') }, { href: '/inventory/products', label: w('ops.inv.addons') }]} />
    </>
  );
}
