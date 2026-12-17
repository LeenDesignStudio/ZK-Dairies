import { Badge, Banner, IconButton, Input, Row, Txt, brand, line, white } from '@zk/mobile-ui';
import { LIVE_REFRESH_MS } from '@zk/shared';
import { useLocalSearchParams } from 'expo-router';
import { Lock, Send } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { loadThread, replyTicket } from '../../src/client';
import { aboutKey, ticketLook, ticketNumber } from '../../src/tickets';
import { Fault, Screen, useAct, useLoad, useWords } from '../../src/ui';
import { clock, relativeDay } from '../../src/words';

export default function ThreadScreen() {
  const { locale, w } = useWords();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = params.id ?? '';
  const { data, error, offline, reload } = useLoad(`ticket-${id}`, () => loadThread(id), LIVE_REFRESH_MS);
  const [text, setText] = useState('');
  const { busy, error: failed, act } = useAct();
  if (!data) {
    return <Screen title={w('cust.support.title')} error={error} loading>{null}</Screen>;
  }
  const look = ticketLook(data.status);
  const send = () => {
    if (text.trim().length === 0 || busy) {
      return;
    }
    act(async () => {
      await replyTicket(id, text.trim());
      setText('');
      reload();
    });
  };
  let day = '';
  return (
    <Screen
      title={w('cust.support.title')}
      eyebrow={`${ticketNumber(data.number)} · ${w(aboutKey(data.category))}`}
      right={<Badge tone={look.tone} label={w(look.label)} />}
      offline={offline}
      footer={
        look.open ? (
          <>
            <Fault text={failed} />
            <Row gap={8}>
              <View style={{ flex: 1 }}>
                <Input placeholder={w('cust.support.type')} value={text} onChangeText={setText} maxLength={1000} disabled={offline !== null} />
              </View>
              <IconButton icon={Send} color={brand} label={w('cust.common.send')} onPress={send} />
            </Row>
          </>
        ) : null
      }
    >
      {data.messages.map((message) => {
        const label = relativeDay(locale, message.at);
        const first = label !== day;
        day = label;
        return (
          <View key={message.id} style={{ gap: 8 }}>
            {first ? <Txt v="caption" center>{label}</Txt> : null}
            <View
              style={{
                alignSelf: message.mine ? 'flex-end' : 'flex-start',
                maxWidth: '82%',
                gap: 4,
                paddingHorizontal: 14,
                paddingVertical: 10,
                borderRadius: 16,
                backgroundColor: message.mine ? brand : white,
                borderWidth: message.mine ? 0 : 1,
                borderColor: line,
              }}
            >
              {message.mine ? null : <Txt v="caption" color={brand}>{[message.author, w('cust.support.team')].filter(Boolean).join(' · ')}</Txt>}
              <Txt color={message.mine ? white : undefined}>{message.body}</Txt>
              <Txt v="caption" color={message.mine ? '#D3ECDC' : undefined}>{clock(locale, new Date(message.at))}</Txt>
            </View>
          </View>
        );
      })}
      {look.open ? null : <Banner icon={Lock} tone="neutral" text={w('cust.support.closed')} />}
    </Screen>
  );
}
