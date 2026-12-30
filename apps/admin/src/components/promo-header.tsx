'use client';

import type { ReactNode } from 'react';
import { LinkTabs } from '@/components/kit';
import { PageHeader } from '@/components/screen';
import { useWords } from '@/lib/page';

export type PromoTab = '/promotions' | '/promotions/referrals' | '/promotions/signup-referrals' | '/promotions/loyalty' | '/promotions/review' | '/promotions/new';

export function PromoHeader({ active, children }: { active: PromoTab; children?: ReactNode }) {
  const { w } = useWords();
  return (
    <>
      <PageHeader title={w('ops.promo.title')} lead={w('ops.promo.lead')}>{children}</PageHeader>
      <LinkTabs
        active={active}
        items={[
          { href: '/promotions', label: w('ops.promo.tab.codes') },
          { href: '/promotions/signup-referrals', label: w('ops.promo.tab.signupReferrals') },
          { href: '/promotions/referrals', label: w('ops.promo.tab.referrals') },
          { href: '/promotions/loyalty', label: w('ops.promo.tab.loyalty') },
          { href: '/promotions/review', label: w('ops.promo.tab.review') },
          { href: '/promotions/new', label: w('ops.promo.tab.new') },
        ]}
      />
    </>
  );
}
