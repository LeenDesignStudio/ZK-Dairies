import { t } from '@zk/i18n';
import { Badge, Banner, Card, Empty, Header, IconTile, Row, Scaffold, Txt, brand, type Icon, type TabItem, type Tone } from '@zk/mobile-ui';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Banknote, Clock, Package, RefreshCw, Route as RouteIcon, WifiOff } from 'lucide-react-native';
import { useCallback, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useLocale } from './locale';
import { useRun } from './run';
import { say } from './text';

export type Tab = 'route' | 'load' | 'cash' | 'shift';

export function useTabs(): TabItem[] {
  const router = useRouter();
  const { locale } = useLocale();
  const tab = (key: Tab, icon: Icon): TabItem => ({
    key,
    icon,
    label: t(locale, `run.tab.${key}`),
    onPress: () => router.navigate(`/${key}` as Href),
  });
  return [tab('route', RouteIcon), tab('load', Package), tab('cash', Banknote), tab('shift', Clock)];
}

/** The usual signed-in screen. It reads the day again each time it comes to the front. */
export function Page({
  tab,
  title,
  eyebrow,
  back,
  right,
  footer,
  bare,
  children,
}: {
  tab: Tab;
  title: string;
  eyebrow?: string;
  back?: boolean;
  right?: ReactNode;
  footer?: ReactNode;
  bare?: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const { locale } = useLocale();
  const tabs = useTabs();
  const { refresh, error } = useRun();
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );
  const goBack = () => (router.canGoBack() ? router.back() : router.replace(`/${tab}` as Href));
  return (
    <Scaffold
      locale={locale}
      tabs={bare ? undefined : tabs}
      active={tab}
      header={<Header title={title} eyebrow={eyebrow} right={right} back={back ? goBack : undefined} backLabel={t(locale, 'run.back')} />}
      footer={footer}
    >
      {error.length > 0 ? <Banner tone="danger" text={error} /> : null}
      {children}
    </Scaffold>
  );
}

/** Shown in a header while something is still on the phone. */
export function SyncPill() {
  const router = useRouter();
  const { locale } = useLocale();
  const { offline, waiting } = useRun();
  if (!offline && waiting === 0) {
    return null;
  }
  const key = waiting === 0 ? 'run.offlineOnly' : offline ? 'run.offline' : 'run.waitingCount';
  const label = say(locale, key, { count: waiting });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => router.push('/sync' as Href)}
      hitSlop={12}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 99, backgroundColor: '#FEF3C7', paddingStart: 8 }}
    >
      {offline ? <WifiOff size={14} color="#7C3A06" strokeWidth={2} /> : <RefreshCw size={14} color="#7C3A06" strokeWidth={2} />}
      <Badge tone="warning" label={label} />
    </Pressable>
  );
}

export function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <Card style={{ flex: 1, padding: 12, gap: 2, borderRadius: 12 }}>
      <Txt v="caption">{label}</Txt>
      <Txt v="h3" color={tone}>{value}</Txt>
    </Card>
  );
}

export function Progress({ share, label }: { share: number; label: string }) {
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} style={{ height: 8, borderRadius: 4, backgroundColor: '#E2E9E5', overflow: 'hidden' }}>
      <View style={{ height: 8, borderRadius: 4, width: `${Math.round(Math.min(1, Math.max(0, share)) * 100)}%`, backgroundColor: brand }} />
    </View>
  );
}

export function IconLine({ icon: Glyph, title, detail, tone = 'neutral' }: { icon: Icon; title: string; detail?: string; tone?: Tone }) {
  return (
    <Row>
      <IconTile icon={Glyph} tone={tone} size={36} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="strong">{title}</Txt>
        {detail ? <Txt v="small">{detail}</Txt> : null}
      </View>
    </Row>
  );
}

/** First load, or a screen opened without a saved copy of the day. */
export function Waiting() {
  const { locale } = useLocale();
  const { offline } = useRun();
  return <Empty icon={offline ? WifiOff : RefreshCw} title={t(locale, offline ? 'run.needsSignal' : 'run.loading')} />;
}

