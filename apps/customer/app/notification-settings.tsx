import { Banner, Card, Row, Rule, Toggle, Txt } from '@zk/mobile-ui';
import { Moon } from 'lucide-react-native';
import { View } from 'react-native';
import { loadTopics, saveTopic, type Channels, type Topic } from '../src/client';
import { Fault, Screen, useAct, useLoad, useWords } from '../src/ui';

const ROWS = [
  { topic: 'DELIVERY', label: 'cust.topics.delivery' },
  { topic: 'WALLET', label: 'cust.topics.wallet' },
  { topic: 'LOW_BALANCE', label: 'cust.topics.low' },
  { topic: 'BILLS', label: 'cust.topics.bills' },
  { topic: 'OFFERS', label: 'cust.topics.offers' },
] as const satisfies readonly { topic: Topic; label: string }[];
const CHANNELS = [
  { channel: 'push', label: 'cust.topics.push' },
  { channel: 'sms', label: 'cust.topics.sms' },
  { channel: 'whatsapp', label: 'cust.topics.whatsapp' },
] as const satisfies readonly { channel: keyof Channels; label: string }[];

export default function NotificationSettingsScreen() {
  const { w } = useWords();
  const { data, error, offline, put } = useLoad('topics', loadTopics);
  const { busy, error: failed, act } = useAct();
  const cell = { width: 64, alignItems: 'center' } as const;
  return (
    <Screen tab="account" title={w('cust.account.notes')} error={error} loading={!data} offline={offline}>
      {data ? (
        <Card style={{ gap: 0, paddingVertical: 8 }}>
          <Row gap={0} style={{ minHeight: 36 }}>
            <View style={{ flex: 1 }} />
            {CHANNELS.map((item) => (
              <View key={item.channel} style={cell}>
                <Txt v="caption" center>{w(item.label)}</Txt>
              </View>
            ))}
          </Row>
          {ROWS.map((row) => (
            <View key={row.topic}>
              <Rule />
              <Row gap={0} style={{ minHeight: 56 }}>
                <View style={{ flex: 1 }}>
                  <Txt v="label">{w(row.label)}</Txt>
                </View>
                {CHANNELS.map((item) => (
                  <View key={item.channel} style={cell}>
                    <Toggle
                      label={`${w(row.label)}, ${w(item.label)}`}
                      value={data[row.topic][item.channel]}
                      disabled={busy || offline !== null}
                      onChange={(value) => act(async () => put(await saveTopic(row.topic, { ...data[row.topic], [item.channel]: value })))}
                    />
                  </View>
                ))}
              </Row>
            </View>
          ))}
        </Card>
      ) : null}
      <Fault text={failed} />
      <Banner icon={Moon} text={w('cust.topics.quiet')} />
    </Screen>
  );
}
