import { t } from '@zk/i18n';
import { Banner, Btn, Card, Empty, KeyValue, Row, Txt, ink, line, white } from '@zk/mobile-ui';
import { Route as RouteIcon } from 'lucide-react-native';
import { useMemo, useRef, useState, type ComponentRef, type Ref } from 'react';
import { PanResponder, View, type GestureResponderEvent } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import type { Stop } from '../../../src/day';
import { useDeliver } from '../../../src/deliver';
import { bareBase64, changeDraft, draftOf } from '../../../src/draft';
import { Page, Waiting } from '../../../src/frame';
import { useLocale } from '../../../src/locale';
import { amountOf, clock, say } from '../../../src/text';
import { useStop } from '../../../src/useStop';

const HEIGHT = 300;
/** A tap is not a signature. */
const MIN_POINTS = 6;

export default function SignatureScreen() {
  const { locale } = useLocale();
  const { stop, ready } = useStop();
  if (!stop) {
    return (
      <Page tab="route" back title={t(locale, 'run.signature')}>
        {ready ? <Empty icon={RouteIcon} title={t(locale, 'run.stopMissing')} /> : <Waiting />}
      </Page>
    );
  }
  return <SignatureForm stop={stop} />;
}

function SignatureForm({ stop }: { stop: Stop }) {
  const { locale } = useLocale();
  const drawing = useRef<ComponentRef<typeof Svg>>(null);
  const [strokes, setStrokes] = useState<readonly string[]>([]);
  const { deliver, busy, error, setError } = useDeliver(stop);
  const signed = strokes.reduce((sum, stroke) => sum + stroke.split('L').length, 0) >= MIN_POINTS;
  const qty = draftOf(stop.id).qty ?? stop.qty;

  const confirm = () => {
    if (!drawing.current) {
      return;
    }
    drawing.current.toDataURL((image) => {
      const base64 = bareBase64(image);
      if (base64.length === 0) {
        setError(t(locale, 'run.error'));
        return;
      }
      changeDraft(stop.id, { kind: 'SIGNATURE', signature: { kind: 'SIGNATURE', base64, contentType: 'image/png', at: new Date().toISOString() } });
      deliver();
    });
  };

  return (
    <Page
      tab="route"
      back
      title={t(locale, 'run.signature')}
      footer={
        <Row gap={10}>
          <Btn grow kind="secondary" label={t(locale, 'run.sign.clear')} onPress={() => setStrokes([])} disabled={strokes.length === 0} />
          <Btn grow label={t(locale, 'run.sign.confirm')} onPress={confirm} disabled={!signed || busy} />
        </Row>
      }
    >
      <Txt v="strong">{say(locale, 'run.sign.ask', { name: stop.name })}</Txt>
      <SignaturePad ref={drawing} label={t(locale, 'run.signature')} strokes={strokes} onChange={setStrokes} />
      <Txt v="caption" center>{t(locale, 'run.sign.line')}</Txt>
      <Card>
        <KeyValue label={t(locale, 'run.delivered')} value={`${amountOf(qty, stop.unit)} ${stop.product}`} />
        {stop.extras.map((extra) => (
          <KeyValue key={`${extra.name}${extra.unit}`} label={t(locale, 'run.extra')} value={`${amountOf(extra.qty, extra.unit)} ${extra.name}`} />
        ))}
        <KeyValue label={t(locale, 'run.time')} value={clock(locale, new Date())} />
      </Card>
      {error.length > 0 ? <Banner tone="danger" text={error} /> : null}
    </Page>
  );
}

function SignaturePad({
  ref,
  label,
  strokes,
  onChange,
}: {
  ref: Ref<ComponentRef<typeof Svg>>;
  label: string;
  strokes: readonly string[];
  onChange: (update: (current: readonly string[]) => readonly string[]) => void;
}) {
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        // The page must not scroll while the customer is signing.
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (event) => onChange((current) => [...current, `M${point(event)}`]),
        onPanResponderMove: (event) => onChange((current) => [...current.slice(0, -1), `${current[current.length - 1] ?? 'M0 0'}L${point(event)}`]),
      }),
    [onChange],
  );
  return (
    <View
      {...pan.panHandlers}
      testID="signature-pad"
      accessibilityLabel={label}
      style={{ height: HEIGHT, borderRadius: 16, borderWidth: 1, borderColor: line, backgroundColor: white, overflow: 'hidden', direction: 'ltr' }}
    >
      <View pointerEvents="none" style={{ flex: 1 }}>
        <Svg ref={ref} width="100%" height={HEIGHT}>
          <Rect x="0" y="0" width="100%" height="100%" fill={white} />
          {strokes.map((stroke, index) => (
            <Path key={index} d={stroke} stroke={ink} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          ))}
        </Svg>
        <View style={{ position: 'absolute', bottom: 50, left: 24, right: 24, height: 1, backgroundColor: '#B8C7BE' }} />
      </View>
    </View>
  );
}

function point(event: GestureResponderEvent): string {
  const { locationX, locationY } = event.nativeEvent;
  return `${locationX.toFixed(1)} ${locationY.toFixed(1)}`;
}
