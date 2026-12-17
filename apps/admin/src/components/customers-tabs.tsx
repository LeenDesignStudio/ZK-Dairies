'use client';

import { LinkTabs } from '@/components/kit';
import { useWords } from '@/lib/page';

/** All customers | Leads | Import, under the customers pages' header. */
export function CustomersTabs({ active }: { active: string }) {
  const { w } = useWords();
  return (
    <LinkTabs
      active={active}
      items={[
        { href: '/customers', label: w('desk.cust.tab.all') },
        { href: '/customers/leads', label: w('desk.cust.tab.leads') },
        { href: '/customers/import', label: w('desk.cust.tab.import') },
      ]}
    />
  );
}
