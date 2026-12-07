import { t, type Locale } from '@zk/i18n';
import { Body, Screen, Title } from '@zk/mobile-ui';
import { useState } from 'react';
import { Pressable, Text } from 'react-native';

export default function RiderHome() {
  const [locale, setLocale] = useState<Locale>('en');
  const next: Locale = locale === 'en' ? 'ur' : 'en';
  return (
    <Screen locale={locale}>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          setLocale(next);
        }}
        style={{ marginBottom: 24 }}
      >
        <Text style={{ fontSize: 18, color: '#9333EA' }}>
          {locale === 'en' ? t(locale, 'app.language') : t(locale, 'app.languageEn')}
        </Text>
      </Pressable>
      <Title>{t(locale, 'rider.title')}</Title>
      <Body>{t(locale, 'rider.lead')}</Body>
    </Screen>
  );
}
