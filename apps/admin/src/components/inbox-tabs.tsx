'use client';

import { LinkTabs } from '@/components/kit';
import { useWords } from '@/lib/page';

/** Conversations | Tickets, under the inbox pages' header. */
export function InboxTabs({ active }: { active: string }) {
  const { w } = useWords();
  return (
    <LinkTabs
      active={active}
      items={[
        { href: '/support', label: w('desk.inbox.tab.chats') },
        { href: '/support/tickets', label: w('desk.inbox.tab.tickets') },
      ]}
    />
  );
}
