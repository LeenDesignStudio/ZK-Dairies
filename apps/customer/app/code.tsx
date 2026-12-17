import { Btn, CodeBoxes, Link, Row, Txt, muted } from '@zk/mobile-ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { isSignUp, requestCode, verifyCode } from '../src/api';
import { writeDraft } from '../src/draft';
import { nicePhone } from '../src/phone';
import { saveSession } from '../src/session';
import { deviceStore } from '../src/store';
import { Fault, Screen, useAct, useWords } from '../src/ui';

const RESEND_SECONDS = 60;

export default function CodeScreen() {
  const { locale, w } = useWords();
  const router = useRouter();
  const params = useLocalSearchParams<{ phone?: string }>();
  const phone = typeof params.phone === 'string' ? params.phone : '';
  const [code, setCode] = useState('');
  const [wait, setWait] = useState(RESEND_SECONDS);
  const { busy, error, act } = useAct();

  useEffect(() => {
    const timer = setInterval(() => setWait((left) => Math.max(0, left - 1)), 1000);
    return () => clearInterval(timer);
  }, []);

  const verify = () =>
    act(async () => {
      const result = await verifyCode(phone, code).catch((caught: unknown) => {
        setCode('');
        throw caught;
      });
      if (isSignUp(result)) {
        writeDraft({ signUpToken: result.signUpToken, phone, name: '', email: '', language: locale === 'ur' ? 'UR' : 'EN' });
        router.replace('/join');
        return;
      }
      await saveSession(deviceStore(), result);
      router.dismissAll();
      router.replace('/home');
    });

  return (
    <Screen
      plain
      title={w('cust.verify.title')}
      footer={
        <>
          <Txt v="caption" center>{w('cust.verify.lock')}</Txt>
          <Btn label={w('cust.verify.submit')} onPress={verify} disabled={busy || code.length !== 6} />
        </>
      }
    >
      <Txt v="h1">{w('cust.verify.heading')}</Txt>
      <Txt v="lead">{w('cust.verify.lead', { phone: nicePhone(phone) })}</Txt>
      <CodeBoxes length={6} value={code} onChange={setCode} label={w('cust.verify.code')} />
      <Fault text={error} />
      <Row style={{ justifyContent: 'space-between' }}>
        {wait > 0 ? (
          <Txt v="small" color={muted}>{w('cust.verify.wait', { time: `${Math.floor(wait / 60)}:${String(wait % 60).padStart(2, '0')}` })}</Txt>
        ) : (
          <Link
            label={w('cust.verify.resend')}
            onPress={() =>
              act(async () => {
                await requestCode(phone);
                setWait(RESEND_SECONDS);
              })
            }
          />
        )}
        <View>
          <Link label={w('cust.verify.change')} onPress={() => router.back()} />
        </View>
      </Row>
    </Screen>
  );
}
