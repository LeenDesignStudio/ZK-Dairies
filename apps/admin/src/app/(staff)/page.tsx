'use client';

import { Stack } from '@zk/ui';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { useSession } from '@/lib/session';

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export default function HomePage() {
  const { session } = useSession();
  const { t } = useLocale();
  if (!session) {
    return null;
  }
  return (
    <Stack>
      <p className="text-sm font-medium text-muted-foreground">{t('admin.eyebrow')}</p>
      <h1 className="text-3xl font-semibold tracking-tight">{t('admin.title')}</h1>
      <p className="text-muted-foreground">{t('admin.subtitle')}</p>
      <p>
        {t('admin.home.signedIn')} {session.user.name} ({session.user.roles.join(', ')})
      </p>
      <div>
        <Button asChild>
          <a href={`${apiUrl}/health`}>{t('admin.openHealth')}</a>
        </Button>
      </div>
    </Stack>
  );
}
