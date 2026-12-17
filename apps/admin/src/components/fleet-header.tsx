'use client';

import type { ReactNode } from 'react';
import { LinkTabs } from '@/components/kit';
import { PageHeader } from '@/components/screen';
import { useCan, useWords } from '@/lib/page';

type Active = '/map' | '/riders' | '/riders/devices' | '/riders/payouts';

export function FleetTabs({ active }: { active: Active }) {
  const { w } = useWords();
  const canPay = useCan('billing.read');
  return (
    <LinkTabs
      active={active}
      items={[
        { href: '/map', label: w('ops.fleet.tab.map') },
        { href: '/riders', label: w('ops.fleet.tab.riders') },
        { href: '/riders/devices', label: w('ops.fleet.tab.devices') },
        ...(canPay ? [{ href: '/riders/payouts', label: w('ops.fleet.tab.payouts') }] : []),
      ]}
    />
  );
}

export function FleetHeader({ active, children }: { active: Active; children?: ReactNode }) {
  const { w } = useWords();
  return (
    <>
      <PageHeader title={w('ops.fleet.title')} lead={w('ops.fleet.lead')}>{children}</PageHeader>
      <FleetTabs active={active} />
    </>
  );
}

/** The header of the dispatch pages: the board, the manifests, and the riders. */
export function DispatchHeader({ active, children }: { active: '/dispatch' | '/dispatch/manifests' | '/riders'; children?: ReactNode }) {
  const { w } = useWords();
  return (
    <>
      <PageHeader title={w('ops.dispatch.title')} lead={w('ops.dispatch.lead')}>{children}</PageHeader>
      <LinkTabs
        active={active}
        items={[
          { href: '/dispatch', label: w('ops.dispatch.board') },
          { href: '/dispatch/manifests', label: w('ops.dispatch.manifests') },
          { href: '/riders', label: w('ops.dispatch.riders') },
        ]}
      />
    </>
  );
}
