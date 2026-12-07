import { t } from '@zk/i18n';
import { Body, Button, Title } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { Page } from '../src/frame';
import { useLocale } from '../src/locale';

export default function PendingScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  return (
    <Page locale={locale}>
      <Title>{t(locale, 'rider.pending')}</Title>
      <Body>{t(locale, 'rider.pendingLead')}</Body>
      <Button label={t(locale, 'rider.back')} onPress={() => router.replace('/')} />
    </Page>
  );
}
