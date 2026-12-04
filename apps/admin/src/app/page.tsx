import { t } from '@zk/i18n';
import { Stack } from '@zk/ui';
import { Button } from '@/components/ui/button';

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center p-8">
      <Stack>
        <p className="text-sm font-medium text-muted-foreground">{t('en', 'admin.eyebrow')}</p>
        <h1 className="text-3xl font-semibold tracking-tight">{t('en', 'admin.title')}</h1>
        <p className="text-muted-foreground">{t('en', 'admin.subtitle')}</p>
        <div>
          <Button asChild>
            <a href={`${apiUrl}/health`}>{t('en', 'admin.openHealth')}</a>
          </Button>
        </div>
      </Stack>
    </main>
  );
}
