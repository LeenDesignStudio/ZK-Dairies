import { Btn, Scaffold, Txt, fill, muted, white } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { Milk } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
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
      {/* The finished illustration replaces this tile. */}
      <View accessibilityLabel={w('cust.welcome.picture')} style={{ flexGrow: 1, minHeight: 300, borderRadius: 22, backgroundColor: fill, alignItems: 'center', justifyContent: 'center' }}>
        <Milk size={72} color={muted} strokeWidth={1.25} />
      </View>
      <Txt v="display" center>{w('cust.welcome.title')}</Txt>
      <Txt v="lead" center>{w('cust.welcome.lead')}</Txt>
    </Scaffold>
  );
}
