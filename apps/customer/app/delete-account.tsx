import { Banner, Btn, IconTile, Input, Txt } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { CircleCheck, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { askDeletion } from '../src/client';
import { Fault, Screen, useAct, useWords } from '../src/ui';

export default function DeleteAccountScreen() {
  const { w } = useWords();
  const router = useRouter();
  const [word, setWord] = useState('');
  const [sent, setSent] = useState(false);
  const { busy, error, act } = useAct();
  const keep = <Btn kind="secondary" label={w(sent ? 'cust.common.done' : 'cust.delete.keep')} onPress={() => router.replace('/account')} />;
  return (
    <Screen
      plain
      title={w('cust.account.title')}
      footer={
        <>
          {sent ? null : (
            <Btn
              kind="danger"
              label={w('cust.account.delete')}
              disabled={busy || word.trim().toUpperCase() !== 'DELETE'}
              onPress={() =>
                act(async () => {
                  await askDeletion();
                  setSent(true);
                })
              }
            />
          )}
          {keep}
        </>
      }
    >
      <View style={{ alignItems: 'center', gap: 12, paddingVertical: 24 }}>
        <IconTile icon={Trash2} tone="danger" size={72} round />
        <Txt v="h1" center>{w('cust.delete.title')}</Txt>
        <Txt v="lead" center>{w('cust.delete.lead')}</Txt>
      </View>
      {sent ? <Banner icon={CircleCheck} tone="success" text={w('cust.delete.sent')} /> : <Input label={w('cust.delete.type')} value={word} onChangeText={setWord} maxLength={10} />}
      <Fault text={error} />
    </Screen>
  );
}
