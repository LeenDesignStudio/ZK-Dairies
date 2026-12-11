import { t } from '@zk/i18n';
import { Btn, Dots, Placeholder, Row, Shell, Spacer, T } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Image, Pressable, View } from 'react-native';
import logo from '../assets/logo.png';
import { useLocale } from '../src/locale';
import { readSession } from '../src/session';
import { deviceStore } from '../src/store';

// App 01 · Welcome
export default function WelcomeScreen() {
  const router = useRouter();
  const { locale, toggle } = useLocale();

  useEffect(() => {
    void readSession(deviceStore()).then((session) => {
      if (session) {
        router.replace('/home');
      }
    });
  }, [router]);

  const pick = (next: 'en' | 'ur') => {
    if (next !== locale) {
      toggle();
    }
  };

  return (
    <Shell locale={locale} tone="white" gap={20} padX={24}>
      <View style={{ alignItems: 'center', paddingTop: 52 }}>
        <Image
          source={logo}
          accessibilityLabel={t(locale, 'cx.logo')}
          style={{ width: 82, height: 96 }}
          resizeMode="contain"
        />
      </View>
      <Placeholder label={t(locale, 'cx.welcome.art')} height={300} tone="tint" />
      <View style={{ gap: 10 }}>
        <T f="heading" size={28} lh={1.15} center>
          {t(locale, 'cx.welcome.title')}
        </T>
        <T size={15} tint="muted" center>
          {t(locale, 'cx.welcome.lead')}
        </T>
      </View>
      <Dots count={3} index={0} />
      <Spacer />
      <Btn label={t(locale, 'cx.welcome.start')} onPress={() => router.push('/onboard')} />
      <Btn label={t(locale, 'cx.welcome.whatsapp')} kind="ghost" height={44} onPress={() => router.push('/login')} />
      <Row gap={8} style={{ justifyContent: 'center', paddingBottom: 12 }}>
        <Pressable accessibilityRole="button" onPress={() => pick('en')}>
          <T f="semibold" size={13} tint={locale === 'en' ? 'brand' : 'muted'}>
            English
          </T>
        </Pressable>
        <T size={13} tint="muted">
          ·
        </T>
        <Pressable accessibilityRole="button" onPress={() => pick('ur')}>
          <T f="semibold" size={13} tint={locale === 'ur' ? 'brand' : 'muted'}>
            اردو
          </T>
        </Pressable>
      </Row>
    </Shell>
  );
}
