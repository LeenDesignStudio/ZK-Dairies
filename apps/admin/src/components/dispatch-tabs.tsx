'use client';

import { LinkTabs } from '@/components/kit';
import { useWords } from '@/lib/page';

/** Dispatch board | Manifests | Riders, under the dispatch pages' header. */
export function DispatchTabs({ active }: { active: string }) {
  const { w } = useWords();
  return (
    <LinkTabs
      active={active}
      items={[
        { href: '/dispatch', label: w('desk.disp.tab.board') },
        { href: '/dispatch/manifests', label: w('desk.disp.tab.manifests') },
        { href: '/riders', label: w('desk.disp.tab.riders') },
      ]}
    />
  );
}
