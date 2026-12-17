'use client';

import { LinkTabs } from '@/components/kit';
import { useWords } from '@/lib/page';

/** Schedule | Run results | Holidays, under the deliveries pages' header. */
export function DeliveriesTabs({ active }: { active: string }) {
  const { w } = useWords();
  return (
    <LinkTabs
      active={active}
      items={[
        { href: '/deliveries', label: w('desk.del.tab.schedule') },
        { href: '/deliveries/results', label: w('desk.del.tab.results') },
        { href: '/holidays', label: w('desk.del.tab.holidays') },
      ]}
    />
  );
}
