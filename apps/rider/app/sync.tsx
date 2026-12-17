import { t, type MessageKey } from '@zk/i18n';
import { Badge, Btn, Card, Grow, Row, Txt, danger, type Tone } from '@zk/mobile-ui';
import { Wifi, WifiOff } from 'lucide-react-native';
import { useState } from 'react';
import { IconLine, Page } from '../src/frame';
import { useLocale } from '../src/locale';
import type { ItemState, OutboxItem } from '../src/queue';
import { useRun } from '../src/run';
import { clock, reasonName, say } from '../src/text';

const STATES: Record<ItemState, { tone: Tone; key: MessageKey }> = {
  WAITING: { tone: 'warning', key: 'run.sync.waiting' },
  SENT: { tone: 'success', key: 'run.sync.sent' },
  REJECTED: { tone: 'danger', key: 'run.sync.rejected' },
};

const PROOFS: Record<string, MessageKey> = { PHOTO: 'run.sync.photo', SIGNATURE: 'run.sync.signature', OTP: 'run.sync.code' };

const ORDER: Record<ItemState, number> = { REJECTED: 0, WAITING: 1, SENT: 2 };

export default function SyncScreen() {
  const { locale } = useLocale();
  const { items, waiting, offline, refresh } = useRun();
  const [busy, setBusy] = useState(false);
  const shown = items
    .filter((item) => item.meta.action !== 'LOCATION')
    .map((item, index) => ({ item, index }))
    // Waiting actions are listed in the order they will be sent. Finished ones are newest first.
    .sort((a, b) => ORDER[a.item.state] - ORDER[b.item.state] || (a.item.state === 'WAITING' ? a.index - b.index : b.index - a.index))
    .map((row) => row.item);

  const now = () => {
    setBusy(true);
    void refresh().finally(() => setBusy(false));
  };

  return (
    <Page tab="shift" back title={t(locale, 'run.sync.title')} footer={<Btn label={t(locale, 'run.sync.now')} onPress={now} disabled={busy} />}>
      <Card>
        <IconLine
          icon={offline ? WifiOff : Wifi}
          tone={offline ? 'warning' : 'success'}
          title={t(locale, offline ? 'run.sync.offline' : 'run.sync.online')}
          detail={waiting > 0 ? say(locale, 'run.sync.lead', { count: waiting }) : t(locale, 'run.sync.clear')}
        />
      </Card>
      {shown.map((item) => (
        <ItemCard key={item.id} item={item} />
      ))}
    </Page>
  );
}

function ItemCard({ item }: { item: OutboxItem }) {
  const { locale } = useLocale();
  const { action, name, extra } = item.meta;
  const title = [t(locale, `run.action.${action as Exclude<typeof action, 'LOCATION'>}`), name ?? ''].filter((text) => text.length > 0).join(' · ');
  const detail = action === 'DELIVER' ? (PROOFS[extra ?? ''] ? t(locale, PROOFS[extra ?? ''] as MessageKey) : '') : action === 'FAIL' || action === 'LATER' ? reasonName(locale, extra ?? null) : (extra ?? '');
  const state = STATES[item.state];
  return (
    <Card style={{ padding: 14, gap: 4, borderRadius: 12 }}>
      <Row gap={8}>
        <Grow>
          <Txt v="strong" style={{ fontSize: 14 }}>{title}</Txt>
        </Grow>
        <Badge tone={state.tone} label={t(locale, state.key)} />
      </Row>
      <Txt v="caption">{[clock(locale, item.at), detail].filter((text) => text.length > 0).join(' · ')}</Txt>
      {item.state === 'REJECTED' && item.note.length > 0 ? <Txt v="caption" color={danger}>{item.note}</Txt> : null}
    </Card>
  );
}
