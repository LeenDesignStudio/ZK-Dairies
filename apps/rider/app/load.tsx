import { t } from '@zk/i18n';
import { Badge, Banner, Btn, Card, Empty, Grow, Row, Segmented, Stepper, Txt, brand, edge, warning, white } from '@zk/mobile-ui';
import { useRouter, type Href } from 'expo-router';
import { Check, Package, TriangleAlert } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { ApiError } from '../src/api';
import { currentRoute, type LoadLine, type Route } from '../src/day';
import { Page, SyncPill, Waiting } from '../src/frame';
import { useLocale } from '../src/locale';
import { useRun } from '../src/run';
import { say, slotName } from '../src/text';

export default function LoadScreen() {
  const { locale } = useLocale();
  const { day } = useRun();
  const [chosen, setChosen] = useState<string | null>(null);
  const routes = day?.routes ?? [];
  const route = routes.find((row) => row.id === chosen) ?? currentRoute(routes);
  if (!route) {
    return (
      <Page tab="load" title={t(locale, 'run.load.title')} right={<SyncPill />}>
        {day ? <Empty icon={Package} title={t(locale, 'run.noRoute')} detail={t(locale, 'run.noRouteLead')} /> : <Waiting />}
      </Page>
    );
  }
  const tabs =
    routes.length > 1 ? (
      <Segmented options={routes.map((row) => ({ value: row.id, label: slotName(locale, row.slot) }))} value={route.id} onChange={setChosen} />
    ) : null;
  return <LoadForm key={`${route.id}:${route.loaded}`} route={route} tabs={tabs} />;
}

function LoadForm({ route, tabs }: { route: Route; tabs: ReactNode }) {
  const router = useRouter();
  const { locale } = useLocale();
  const { act } = useRun();
  const [checked, setChecked] = useState<readonly string[]>([]);
  const [short, setShort] = useState(false);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const taken = (line: LoadLine) => (short ? (counts[line.productId] ?? line.qty) : line.qty);
  const toggle = (id: string) => setChecked((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));

  const confirm = () => {
    setBusy(true);
    setError('');
    void act(
      '/run/load',
      { routeId: route.id, shortage: short, lines: route.load.map((line) => ({ productId: line.productId, qty: taken(line) })) },
      { action: 'LOAD', name: slotName(locale, route.slot) },
    )
      .then(() => router.navigate('/route' as Href))
      .catch((caught: unknown) => setError(caught instanceof ApiError && caught.message ? caught.message : t(locale, 'run.error')))
      .finally(() => setBusy(false));
  };

  const ready = route.load.length > 0 && route.load.every((line) => checked.includes(line.productId));
  return (
    <Page
      tab="load"
      eyebrow={[t(locale, 'run.manifest'), route.zones.join(', '), slotName(locale, route.slot)].filter((text) => text.length > 0).join(' · ')}
      title={t(locale, 'run.load.title')}
      right={<SyncPill />}
      footer={
        route.loaded ? (
          <Btn label={t(locale, 'run.load.go')} onPress={() => router.navigate('/route' as Href)} />
        ) : (
          <Btn label={t(locale, 'run.load.confirm')} onPress={confirm} disabled={!ready || busy} />
        )
      }
    >
      {tabs}
      {route.loaded ? <Banner tone="success" icon={Check} text={t(locale, 'run.load.done')} /> : <Txt v="lead" style={{ fontSize: 14, lineHeight: 20 }}>{t(locale, 'run.load.lead')}</Txt>}
      {route.load.map((line) => (
        <LoadRow
          key={line.productId}
          line={line}
          qty={route.loaded ? line.taken : taken(line)}
          done={route.loaded}
          checked={route.loaded || checked.includes(line.productId)}
          editing={short && !route.loaded}
          onToggle={() => toggle(line.productId)}
          onChange={(qty) => setCounts((current) => ({ ...current, [line.productId]: qty }))}
        />
      ))}
      {route.loaded ? null : (
        <Card style={{ gap: 10 }}>
          <Row gap={8}>
            <TriangleAlert size={18} color={warning} strokeWidth={2} />
            <Txt v="strong">{t(locale, 'run.load.short')}</Txt>
          </Row>
          <Txt v="small">{t(locale, short ? 'run.load.shortOn' : 'run.load.shortLead')}</Txt>
          <View style={{ alignItems: 'flex-start' }}>
            <Btn
              small
              kind="secondary"
              label={t(locale, short ? 'run.load.cancelShort' : 'run.load.report')}
              onPress={() => {
                setShort(!short);
                setCounts({});
              }}
            />
          </View>
        </Card>
      )}
      {error.length > 0 ? <Banner tone="danger" text={error} /> : null}
    </Page>
  );
}

function LoadRow({ line, qty, checked, done, editing, onToggle, onChange }: {
  line: LoadLine;
  qty: number;
  checked: boolean;
  done: boolean;
  editing: boolean;
  onToggle: () => void;
  onChange: (qty: number) => void;
}) {
  const { locale } = useLocale();
  const name = `${line.name} ${line.unit}`;
  return (
    <Card style={{ padding: 0, gap: 0, borderRadius: 12 }}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={`${name}, ${qty}`}
        accessibilityState={{ checked, disabled: done }}
        disabled={done}
        onPress={onToggle}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 15 }}
      >
        <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: checked ? 0 : 1.5, borderColor: edge, backgroundColor: checked ? brand : white, alignItems: 'center', justifyContent: 'center' }}>
          {checked ? <Check size={14} color={white} strokeWidth={3} /> : null}
        </View>
        <Grow>
          <Txt>{name}</Txt>
        </Grow>
        {qty < line.qty ? <Badge tone="warning" label={say(locale, 'run.load.of', { taken: qty, planned: line.qty })} /> : <Txt v="strong">{String(qty)}</Txt>}
      </Pressable>
      {editing ? (
        <View style={{ paddingHorizontal: 15, paddingBottom: 12 }}>
          <Stepper value={qty} min={0} max={line.qty} onChange={onChange} less={`${t(locale, 'run.less')} ${name}`} more={`${t(locale, 'run.more')} ${name}`} />
        </View>
      ) : null}
    </Card>
  );
}
