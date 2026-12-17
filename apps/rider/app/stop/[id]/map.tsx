import { t } from '@zk/i18n';
import { Badge, Banner, Btn, Card, Empty, Grow, IconTile, Row, Txt, brand } from '@zk/mobile-ui';
import { useRouter, type Href } from 'expo-router';
import { MapPin, Phone, Route as RouteIcon } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Image, Linking, View } from 'react-native';
import { ApiError, read, send } from '../../../src/api';
import { Page, SyncPill, Waiting } from '../../../src/frame';
import { useLocale } from '../../../src/locale';
import { amountOf, distance, say } from '../../../src/text';
import { useStop } from '../../../src/useStop';

type StopMap = {
  attribution: string;
  size: number;
  x: number;
  y: number;
  tiles: { x: number; y: number; uri: string }[];
  meters: number | null;
  seconds: number | null;
};

const HEIGHT = 300;

export default function StopMapScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const { id, route, stop, ready } = useStop();
  const [map, setMap] = useState<StopMap | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    void read(`/run/stops/${id}/map`)
      .then((value) => {
        if (live) {
          setMap(value as StopMap);
        }
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [id]);

  const fail = (caught: unknown) => setError(caught instanceof ApiError ? caught.message || t(locale, 'run.error') : t(locale, 'run.needsSignal'));

  const call = () => {
    setError('');
    void send(`/run/stops/${id}/call`, {})
      .then(async (value) => {
        if (typeof value === 'object' && value !== null && 'number' in value && typeof value.number === 'string') {
          await Linking.openURL(`tel:${value.number}`);
        }
      })
      .catch(fail);
  };

  if (!stop || !route) {
    return (
      <Page tab="route" back title={t(locale, 'run.tab.route')}>
        {ready ? <Empty icon={RouteIcon} title={t(locale, 'run.stopMissing')} /> : <Waiting />}
      </Page>
    );
  }
  return (
    <Page tab="route" back title={say(locale, 'run.stop', { number: stop.index })} right={<SyncPill />}>
      <TileMap map={map} />
      <Card label={t(locale, 'run.atDoor')} onPress={() => router.push(`/stop/${stop.id}` as Href)}>
        <Row>
          <Grow>
            <Txt v="caption">{say(locale, 'run.stopOf', { number: stop.index, total: route.stops.length })}</Txt>
          </Grow>
          <Badge label={amountOf(stop.qty, stop.unit)} />
          {stop.extras.map((extra) => (
            <Badge key={`${extra.name}${extra.unit}`} tone="warning" label={`+ ${amountOf(extra.qty, `${extra.name} ${extra.unit}`)}`} />
          ))}
        </Row>
        <Txt v="h3">{stop.name}</Txt>
        <Txt v="small">{stop.address}</Txt>
        {stop.instructions.length > 0 ? <Txt v="small">{stop.instructions}</Txt> : null}
      </Card>
      <Btn
        label={t(locale, 'run.map.open')}
        onPress={() => void Linking.openURL(`https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${stop.lat},${stop.lng}`).catch(fail)}
      />
      <Btn kind="secondary" icon={Phone} label={t(locale, 'run.call')} onPress={call} />
      <Txt v="caption" center>{t(locale, 'run.callLead')}</Txt>
      {error.length > 0 ? <Banner tone="danger" text={error} /> : null}
    </Page>
  );
}

/** Street tiles placed so the customer's door is in the middle. */
function TileMap({ map }: { map: StopMap | null }) {
  const { locale } = useLocale();
  const [width, setWidth] = useState(350);
  const away =
    map && map.meters !== null && map.seconds !== null
      ? say(locale, 'run.map.away', { distance: distance(locale, map.meters), minutes: Math.max(1, Math.round(map.seconds / 60)) })
      : null;
  const drawn = map !== null && map.tiles.length > 0;
  return (
    <View
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{ height: HEIGHT, borderRadius: 16, overflow: 'hidden', backgroundColor: '#E3EFE8', alignItems: 'center', justifyContent: 'center', gap: 8, direction: 'ltr' }}
    >
      {map?.tiles.map((tile) => (
        <Image
          key={`${tile.x}-${tile.y}`}
          source={{ uri: tile.uri }}
          style={{ position: 'absolute', width: map.size, height: map.size, left: width / 2 - map.x + tile.x, top: HEIGHT / 2 - map.y + tile.y }}
        />
      ))}
      <IconTile icon={MapPin} tone="brand" solid round size={40} />
      {drawn ? null : <Txt v="caption" center>{t(locale, 'run.map.none')}</Txt>}
      {away ? (
        <View style={{ position: 'absolute', bottom: 10, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 5, backgroundColor: '#FFFFFF' }}>
          <Txt v="label" color={brand}>{away}</Txt>
        </View>
      ) : null}
      {drawn && map.attribution.length > 0 ? (
        <View style={{ position: 'absolute', top: 6, right: 6, borderRadius: 4, paddingHorizontal: 4, backgroundColor: 'rgba(255,255,255,0.85)' }}>
          <Txt v="caption" style={{ fontSize: 10, lineHeight: 14 }}>{map.attribution}</Txt>
        </View>
      ) : null}
    </View>
  );
}
