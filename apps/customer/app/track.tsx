import { t } from '@zk/i18n';
import { AppBar, Btn, Card, Shell, T } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { loadHome } from '../src/client';
import { useAuthed } from '../src/load';
import { useLocale } from '../src/locale';
import { CustomerTabs } from '../src/ui';

// Track tab: opens today's delivery (App 17 · Live tracking) when there is one.
export default function TrackScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const { data, error } = useAuthed(loadHome);
  const stop = data?.today[0];

  useEffect(() => {
    if (stop) {
      router.replace(`/delivery/${stop.id}`);
    }
  }, [router, stop]);

  return (
    <Shell locale={locale} bar={<AppBar title={t(locale, 'cx.tab.track')} />} footer={<CustomerTabs locale={locale} active="track" />}>
      {data && !stop ? (
        <Card>
          <T size={14} tint="muted">
            {t(locale, 'app.noDelivery')}
          </T>
          <Btn label={t(locale, 'app.nav.calendar')} kind="soft" height={44} onPress={() => router.push('/calendar')} />
        </Card>
      ) : null}
      {error.length > 0 ? (
        <T size={13} tint="danger">
          {error}
        </T>
      ) : null}
    </Shell>
  );
}
