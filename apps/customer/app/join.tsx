import { Banner, Btn, CheckRow, Input, Txt, brand } from '@zk/mobile-ui';
import { Redirect, useRouter } from 'expo-router';
import { CircleCheck } from 'lucide-react-native';
import { useState } from 'react';
import { readDraft, writeDraft } from '../src/draft';
import { LanguageChoice } from '../src/language';
import { nicePhone } from '../src/phone';
import { Screen, useGo, useWords } from '../src/ui';

export default function JoinScreen() {
  const { locale, w } = useWords();
  const router = useRouter();
  const go = useGo();
  const draft = readDraft();
  const [name, setName] = useState(draft?.name ?? '');
  const [email, setEmail] = useState(draft?.email ?? '');
  const [agreed, setAgreed] = useState(false);
  if (!draft) {
    return <Redirect href="/phone" />;
  }
  const emailOk = email.trim().length === 0 || /^\S+@\S+\.\S+$/.test(email.trim());
  return (
    <Screen
      plain
      title={w('cust.join.title')}
      onBack={() => router.replace('/phone')}
      footer={
        <Btn
          label={w('cust.common.continue')}
          disabled={name.trim().length < 2 || !emailOk || !agreed}
          onPress={() => {
            writeDraft({ ...draft, name: name.trim(), email: email.trim(), language: locale === 'ur' ? 'UR' : 'EN' });
            go('/address');
          }}
        />
      }
    >
      <Txt v="label" color={brand}>{w('cust.join.step1')}</Txt>
      <Input label={w('cust.join.name')} value={name} onChangeText={setName} maxLength={80} />
      <Input label={w('cust.login.phone')} value={nicePhone(draft.phone)} onChangeText={() => undefined} disabled />
      <Banner icon={CircleCheck} text={w('cust.join.verified')} />
      <Input label={w('cust.join.email')} value={email} onChangeText={setEmail} placeholder="name@email.com" keyboard="email-address" maxLength={120} />
      <LanguageChoice label={w('cust.join.language')} />
      <CheckRow value={agreed} onChange={setAgreed} label={w('cust.join.agree')} />
    </Screen>
  );
}
