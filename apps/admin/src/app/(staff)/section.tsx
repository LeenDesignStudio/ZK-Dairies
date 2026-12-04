'use client';

import { t, type MessageKey } from '@zk/i18n';
import { Stack } from '@zk/ui';

export function SectionScreen({ title }: { title: MessageKey }) {
  return (
    <Stack>
      <h1 className="text-2xl font-semibold">{t('en', title)}</h1>
      <p className="text-muted-foreground">{t('en', 'admin.section.pending')}</p>
    </Stack>
  );
}
