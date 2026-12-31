import { Btn, Scaffold, Txt, white } from '@zk/mobile-ui';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import logo from '../assets/logo.png';
import { LanguageLine } from '../src/language';
import { readSession } from '../src/session';
import { deviceStore } from '../src/store';
import { useGo, useWords } from '../src/ui';

export default function WelcomeScreen() {
  const { locale, w } = useWords();
  const router = useRouter();
  const go = useGo();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void readSession(deviceStore()).then((session) => {
      if (session) {
        router.replace('/home');
      } else {
        setReady(true);
      }
    });
  }, [router]);

  if (!ready) {
    return null;
  }
  return (
    <Scaffold
      locale={locale}
      surface={white}
      footer={
        <>
          <Btn label={w('cust.welcome.start')} onPress={() => go('/phone')} />
          <Btn kind="secondary" label={w('cust.welcome.whatsapp')} onPress={() => go('/phone')} />
          <LanguageLine />
        </>
      }
    >
      <View accessibilityLabel={w('cust.welcome.picture')} style={{ flexGrow: 1, minHeight: 300, alignItems: 'center', justifyContent: 'center' }}>
        <Image source={logo} style={{ width: 220, height: 275 }} contentFit="contain" />
      </View>
      <Txt v="display" center>{w('cust.welcome.title')}</Txt>
      <Txt v="lead" center>{w('cust.welcome.lead')}</Txt>
    </Scaffold>
  );
}
