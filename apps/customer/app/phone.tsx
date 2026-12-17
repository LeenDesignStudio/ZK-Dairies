import { Btn, Input, Txt } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { requestCode } from '../src/api';
import { fullPhone } from '../src/phone';
import { Fault, Screen, useAct, useWords } from '../src/ui';

export default function PhoneScreen() {
  const { w } = useWords();
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const { busy, error, act } = useAct();
  const full = fullPhone(phone);
  return (
    <Screen
      plain
      title={w('cust.login.title')}
      onBack={() => router.replace('/')}
      footer={
        <>
          <Txt v="caption" center>{w('cust.login.terms')}</Txt>
          <Btn
            label={w('cust.login.send')}
            disabled={busy || !full}
            onPress={() =>
              act(async () => {
                await requestCode(full ?? '');
                router.push({ pathname: '/code', params: { phone: full } });
              })
            }
          />
        </>
      }
    >
      <Txt v="h1">{w('cust.login.heading')}</Txt>
      <Txt v="lead">{w('cust.login.lead')}</Txt>
      <Input label={w('cust.login.phone')} prefix="+92" value={phone} onChangeText={setPhone} placeholder="300 123 4567" keyboard="phone-pad" maxLength={16} />
      <Fault text={error} />
    </Screen>
  );
}
