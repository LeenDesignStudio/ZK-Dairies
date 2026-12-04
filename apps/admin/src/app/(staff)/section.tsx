'use client';

import type { MessageKey } from '@zk/i18n';
import { Stack } from '@zk/ui';
import { useLocale } from '@/lib/locale';

export function SectionScreen({ title }: { title: MessageKey }) {
  const { t } = useLocale();
  return (
    <Stack>
      <h1 className="text-2xl font-semibold">{t(title)}</h1>
      <p className="text-muted-foreground">{t('admin.section.pending')}</p>
    </Stack>
  );
}
