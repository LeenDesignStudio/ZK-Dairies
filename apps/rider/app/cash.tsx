import { t } from '@zk/i18n';
import { Badge, Banner, Btn, Card, Empty, Grow, Input, Picker, RadioCard, Row, Segmented, Sheet, Txt, ink, line, white } from '@zk/mobile-ui';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Banknote, ChevronDown } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { ApiError } from '../src/api';
import { cashKey, recordCash } from '../src/cash';
import { currentRoute, type CashLine, type Day } from '../src/day';
import { Page, SyncPill, Waiting } from '../src/frame';
import { useLocale } from '../src/locale';
import { useRun } from '../src/run';
import { clock, dayLabel, money, paisaOf, say, slotName } from '../src/text';

export default function CashScreen() {
  const { locale } = useLocale();
  const { day } = useRun();
  const params = useLocalSearchParams<{ customer?: string; amount?: string; kind?: string }>();
  const asked = typeof params.customer === 'string' && params.customer.length > 0;
  const [open, setOpen] = useState(asked);
  const route = day ? currentRoute(day.routes) : null;
  return (
    <Page
      tab="cash"
      eyebrow={[dayLabel(locale, new Date()), route ? slotName(locale, route.slot) : ''].filter((text) => text.length > 0).join(' · ')}
      title={t(locale, 'run.cash.title')}
      right={<SyncPill />}
      footer={day && day.routes.length > 0 ? <Btn icon={Banknote} label={t(locale, 'run.cash.record')} onPress={() => setOpen(true)} /> : undefined}
    >
      {day ? <CashBody day={day} /> : <Waiting />}
      {day && open ? (
        <RecordSheet day={day} start={asked ? { customer: params.customer ?? '', amount: params.amount ?? '', kind: params.kind === 'INVOICE' ? 'INVOICE' : 'WALLET' } : null} onClose={() => setOpen(false)} />
      ) : null}
    </Page>
  );
}

function CashBody({ day }: { day: Day }) {
  const { locale } = useLocale();
  const { home, cash } = day;
  const people = new Set(cash.map((row) => row.name)).size;
  return (
    <>
      <View style={{ gap: 6, padding: 18, borderRadius: 16, backgroundColor: ink }}>
        <Txt v="small" color="#B8D4C4">{t(locale, 'run.cash.onHand')}</Txt>
        <Txt v="display" color={white}>{money(locale, home.collected - home.handed)}</Txt>
        <Txt v="caption" color="#B8D4C4">{say(locale, 'run.cash.from', { count: people, amount: money(locale, Math.max(home.collected, home.walletCash + home.cashExpected)) })}</Txt>
      </View>
      <Row gap={10}>
        <Split label={t(locale, 'run.cash.invoice')} value={money(locale, home.invoiceCash)} />
        <Split label={t(locale, 'run.cash.wallet')} value={money(locale, home.walletCash)} />
      </Row>
      <Txt v="eyebrow">{t(locale, 'run.cash.list')}</Txt>
      {cash.length === 0 ? (
        <Empty icon={Banknote} title={t(locale, 'run.cash.empty')} />
      ) : (
        <Card style={{ padding: 0, gap: 0 }}>
          {cash.map((row, index) => (
            <CashRow key={row.id} row={row} first={index === 0} />
          ))}
        </Card>
      )}
      <Txt v="caption" center>{t(locale, 'run.cash.lead')}</Txt>
    </>
  );
}

function Split({ label, value }: { label: string; value: string }) {
  return (
    <Card style={{ flex: 1, padding: 14, gap: 4 }}>
      <Txt v="caption">{label}</Txt>
      <Txt v="h3">{value}</Txt>
    </Card>
  );
}

function CashRow({ row, first }: { row: CashLine; first: boolean }) {
  const { locale } = useLocale();
  const wallet = row.kind === 'WALLET';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 60, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: first ? 0 : 1, borderColor: line }}>
      <Grow>
        <Txt v="strong" style={{ fontSize: 14 }}>{row.name}</Txt>
        <Txt v="caption">{[row.stop === null ? '' : say(locale, 'run.stop', { number: row.stop }), clock(locale, row.at)].filter((text) => text.length > 0).join(' · ')}</Txt>
      </Grow>
      <Txt v="strong" style={{ fontSize: 14 }}>{money(locale, row.amount)}</Txt>
      <Badge tone={wallet ? 'brand' : 'neutral'} label={t(locale, wallet ? 'run.cash.tagWallet' : 'run.cash.tagInvoice')} />
    </View>
  );
}

type Start = { customer: string; amount: string; kind: 'INVOICE' | 'WALLET' };

function RecordSheet({ day, start, onClose }: { day: Day; start: Start | null; onClose: () => void }) {
  const router = useRouter();
  const { locale } = useLocale();
  const { act } = useRun();
  const customers = customersOf(day);
  const [customerId, setCustomerId] = useState(start?.customer ?? '');
  const [choosing, setChoosing] = useState(false);
  const [kind, setKind] = useState<Start['kind']>(start?.kind ?? 'WALLET');
  const [amount, setAmount] = useState(start?.amount ?? '');
  // One key for this sheet, so pressing save twice cannot count the cash twice.
  const [key] = useState(cashKey);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const customer = customers.find((row) => row.id === customerId);

  const save = () => {
    const paisa = paisaOf(amount);
    if (!customer || paisa === null || paisa === 0) {
      setError(t(locale, 'run.cash.bad'));
      return;
    }
    setBusy(true);
    setError('');
    void recordCash(act, { customerId: customer.id, name: customer.name, amount: paisa, kind, key })
      .then(() => {
        onClose();
        router.push('/received' as Href);
      })
      .catch((caught: unknown) => setError(caught instanceof ApiError && caught.message ? caught.message : t(locale, 'run.error')))
      .finally(() => setBusy(false));
  };

  const choose = (id: string) => {
    setCustomerId(id);
    setKind(customers.find((row) => row.id === id)?.wallet ? 'WALLET' : 'INVOICE');
    setChoosing(false);
  };

  return (
    <Sheet open onClose={onClose} title={t(locale, choosing ? 'run.cash.who' : 'run.cash.record')} locale={locale} closeLabel={t(locale, 'run.close')}>
      {choosing ? (
        customers.map((row) => <RadioCard key={row.id} selected={row.id === customerId} onPress={() => choose(row.id)} title={row.name} detail={say(locale, 'run.stop', { number: row.index })} />)
      ) : (
        <>
          <Picker label={t(locale, 'run.cash.who')} value={customer?.name ?? t(locale, 'run.end.choose')} icon={ChevronDown} onPress={() => setChoosing(true)} />
          <Segmented<Start['kind']>
            label={t(locale, 'run.cash.kind')}
            options={[
              { value: 'WALLET', label: t(locale, 'run.cash.wallet') },
              { value: 'INVOICE', label: t(locale, 'run.cash.invoice') },
            ]}
            value={kind}
            onChange={setKind}
          />
          <Input label={t(locale, 'run.cash.amount')} value={amount} onChangeText={setAmount} placeholder="0" keyboard="decimal-pad" maxLength={10} />
          {error.length > 0 ? <Banner tone="danger" text={error} /> : null}
          <Btn label={t(locale, 'run.cash.save')} onPress={save} disabled={busy || !customer || amount.trim().length === 0} />
        </>
      )}
    </Sheet>
  );
}

function customersOf(day: Day): { id: string; name: string; index: number; wallet: boolean }[] {
  const rows = new Map<string, { id: string; name: string; index: number; wallet: boolean }>();
  for (const stop of day.routes.flatMap((route) => route.stops)) {
    if (!rows.has(stop.customerId)) {
      rows.set(stop.customerId, { id: stop.customerId, name: stop.name, index: stop.index, wallet: stop.wallet !== null });
    }
  }
  return [...rows.values()];
}
