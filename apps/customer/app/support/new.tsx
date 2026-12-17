import { Btn, Chips, Input, Txt } from '@zk/mobile-ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { openTicket } from '../../src/client';
import { ABOUT, type About } from '../../src/tickets';
import { Fault, Screen, useAct, useWords } from '../../src/ui';

export default function NewTicketScreen() {
  const { w } = useWords();
  const router = useRouter();
  const params = useLocalSearchParams<{ about?: string; delivery?: string }>();
  const [about, setAbout] = useState<About | null>(ABOUT.find((item) => item.value === params.about)?.value ?? null);
  const [text, setText] = useState('');
  const { busy, error, act } = useAct();
  return (
    <Screen
      title={w('cust.support.new')}
      footer={
        <Btn
          label={w('cust.common.send')}
          disabled={busy || !about || text.trim().length < 3}
          onPress={() =>
            act(async () => {
              const saved = await openTicket({ body: text.trim(), category: about ?? 'OTHER', ...(params.delivery ? { deliveryId: params.delivery } : {}) });
              router.replace(`/support/${saved.id}`);
            })
          }
        />
      }
    >
      <Txt v="label">{w('cust.support.about')}</Txt>
      <Chips options={ABOUT.map((item) => ({ value: item.value, label: w(item.label) }))} selected={about ? [about] : []} onToggle={setAbout} />
      <Input label={w('cust.support.message')} value={text} onChangeText={setText} multiline maxLength={1000} />
      <Fault text={error} />
    </Screen>
  );
}
