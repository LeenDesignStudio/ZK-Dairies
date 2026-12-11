import { t, type Locale } from '@zk/i18n';
import { Btn, color, Icon, Notice, Row, Sheet, Shell, Spacer, T } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, TextInput, View } from 'react-native';
import { useLocale } from '../src/locale';
import { act, errorText, fill, RiderTabs, slotText, useRun, type Route } from '../src/rider';

type Line = { productId: string; name: string; unit: string; qty: number };

/** What the manifest says to take for a run: total quantity per product. */
function manifest(route: Route): Line[] {
  const lines = new Map<string, Line>();
  for (const stop of route.stops) {
    const line = lines.get(stop.productId) ?? {
      productId: stop.productId,
      name: stop.product,
      unit: stop.unit,
      qty: 0,
    };
    line.qty += stop.qty;
    lines.set(stop.productId, line);
  }
  return [...lines.values()];
}

function ShortageSheet({
  locale,
  missing,
  onClose,
}: {
  locale: Locale;
  missing: string;
  onClose: (sent: boolean) => void;
}) {
  const [body, setBody] = useState(missing);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const send = () => {
    setBusy(true);
    setError('');
    void act('/run/report', {
      kind: 'ISSUE',
      body: `${t(locale, 'rd.load.short')} ${body.trim()}`.slice(0, 500),
    })
      .then(() => onClose(true))
      .catch((caught: unknown) => setError(errorText(locale, caught)))
      .finally(() => setBusy(false));
  };
  return (
    <Modal transparent animationType="fade" onRequestClose={() => onClose(false)}>
      <Sheet onClose={() => onClose(false)}>
        <T f="heading" size={20}>
          {t(locale, 'rd.load.reportLead')}
        </T>
        <TextInput
          value={body}
          onChangeText={setBody}
          multiline
          maxLength={450}
          style={{
            height: 96,
            borderWidth: 1,
            borderColor: color.border,
            borderRadius: 10,
            padding: 12,
            fontFamily: 'Inter_400Regular',
            fontSize: 15,
            color: color.ink,
            textAlignVertical: 'top',
          }}
        />
        {error.length > 0 ? (
          <T size={13} tint="danger">
            {error}
          </T>
        ) : null}
        <Btn
          label={t(locale, 'rd.load.send')}
          disabled={busy || body.trim().length === 0}
          onPress={send}
        />
      </Sheet>
    </Modal>
  );
}

// Rider 03 · Load-out checklist
export default function LoadScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const { data, error: loadError, reload } = useRun();
  const [ticked, setTicked] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reporting, setReporting] = useState(false);

  // Count the first run that is not loaded yet; once all are loaded, show the last one.
  const routes = data?.routes ?? [];
  const route = routes.find((item) => !item.loaded) ?? routes[routes.length - 1];
  const lines = route ? manifest(route) : [];
  const key = (line: Line) => `${route?.id ?? ''}:${line.productId}`;
  const allTicked = lines.length > 0 && lines.every((line) => ticked[key(line)]);
  const missing = lines
    .filter((line) => !ticked[key(line)])
    .map((line) => `${line.name} ${line.unit}`.trim())
    .join(', ');

  const confirm = () => {
    if (!route) {
      return;
    }
    setBusy(true);
    setError('');
    void act('/run/load', {
      routeId: route.id,
      lines: lines.map((line) => ({ productId: line.productId, qty: line.qty })),
    })
      .then((result) => {
        if (result === 'queued') {
          setNotice(t(locale, 'rd.queued'));
          return;
        }
        reload();
        router.replace('/route');
      })
      .catch((caught: unknown) => setError(errorText(locale, caught)))
      .finally(() => setBusy(false));
  };

  return (
    <Shell
      locale={locale}
      gap={12}
      bar={
        <View style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12, gap: 2 }}>
          <T size={12} tint="muted">
            {route ? fill(locale, 'rd.load.sub', { slot: slotText(locale, route.slot) }) : ' '}
          </T>
          <T f="heading" size={24}>
            {t(locale, 'rd.load.title')}
          </T>
        </View>
      }
      footer={<RiderTabs locale={locale} active="load" />}
    >
      {data && !route ? (
        <T size={14} tint="muted">
          {t(locale, 'rider.noRoute')}
        </T>
      ) : null}
      {route ? (
        <>
          <T size={14} tint="muted" lh={1.4}>
            {route.loaded ? t(locale, 'rd.load.done') : t(locale, 'rd.load.lead')}
          </T>
          {lines.map((line) => {
            const on = route.loaded || ticked[key(line)] === true;
            return (
              <Pressable
                key={line.productId}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on, disabled: route.loaded }}
                disabled={route.loaded}
                onPress={() => setTicked({ ...ticked, [key(line)]: !on })}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  backgroundColor: color.white,
                  borderWidth: 1,
                  borderColor: on ? '#BBF7D0' : color.line,
                  borderRadius: 12,
                  padding: 14,
                }}
              >
                <View
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 6,
                    borderWidth: on ? 0 : 1,
                    borderColor: color.faint,
                    backgroundColor: on ? color.success : color.white,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {on ? <Icon name="check" size={14} tint="white" /> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <T size={14}>{`${line.name} ${line.unit}`.trim()}</T>
                </View>
                <T f="bold" size={15}>
                  {String(line.qty)}
                </T>
              </Pressable>
            );
          })}
          {!route.loaded ? (
            <View
              style={{
                backgroundColor: '#FFF7ED',
                borderWidth: 1,
                borderColor: '#FED7AA',
                borderRadius: 14,
                padding: 14,
                gap: 8,
              }}
            >
              <Row gap={8}>
                <Icon name="box" size={18} tint="warning" />
                <T f="bold" size={14} style={{ color: '#7C2D12' }}>
                  {t(locale, 'rd.load.short')}
                </T>
              </Row>
              <T size={13} lh={1.4} style={{ color: '#7C2D12' }}>
                {t(locale, 'rd.load.shortBody')}
              </T>
              <View style={{ alignSelf: 'flex-start' }}>
                <Btn
                  label={t(locale, 'rd.load.report')}
                  kind="secondary"
                  height={40}
                  full={false}
                  onPress={() => setReporting(true)}
                />
              </View>
            </View>
          ) : null}
        </>
      ) : null}
      {notice.length > 0 ? (
        <Notice>
          <T size={13} tint="dark">
            {notice}
          </T>
        </Notice>
      ) : null}
      {error.length > 0 || loadError.length > 0 ? (
        <T size={13} tint="danger">
          {error || loadError}
        </T>
      ) : null}
      <Spacer />
      {route && !route.loaded ? (
        <>
          {!allTicked ? (
            <T size={12} tint="muted" center>
              {t(locale, 'rd.load.tickAll')}
            </T>
          ) : null}
          <Btn
            label={t(locale, 'rd.load.confirm')}
            height={52}
            disabled={busy || !allTicked}
            onPress={confirm}
          />
        </>
      ) : null}
      {route?.loaded ? (
        <Btn
          label={t(locale, 'rd.goRoute')}
          icon="route"
          height={52}
          onPress={() => router.replace('/route')}
        />
      ) : null}
      {reporting ? (
        <ShortageSheet
          locale={locale}
          missing={missing}
          onClose={(sent) => {
            setReporting(false);
            if (sent) {
              setNotice(t(locale, 'rd.load.reportSent'));
            }
          }}
        />
      ) : null}
    </Shell>
  );
}
