import { MAP_COLORS } from '@zk/shared';
import { useEffect, useRef } from 'react';
import { Platform, View } from 'react-native';
import MapView, { Marker, type MapStyleElement } from 'react-native-maps';
import { HomePin, RiderPin, type TrackPoint } from './track-map.shared';

export type { TrackPoint } from './track-map.shared';

/** Google Maps colours from the design: mint land, white roads, soft parks. Apple Maps on iOS ignores custom colours. */
export const designStyle: MapStyleElement[] = [
  { elementType: 'geometry', stylers: [{ color: MAP_COLORS.land }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: MAP_COLORS.label }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: MAP_COLORS.road }] },
  { featureType: 'administrative', elementType: 'geometry', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ visibility: 'on' }, { color: MAP_COLORS.park }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: MAP_COLORS.road }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: MAP_COLORS.water }] },
];

/** The live map on the tracking screen: the rider's last position and the customer's home. */
export function TrackMap({ rider, home, initials, height }: { rider: TrackPoint | null; home: TrackPoint | null; initials: string; height: number }) {
  const map = useRef<MapView>(null);
  const points = [rider, home].filter((point): point is TrackPoint => point !== null);
  const key = points.map((point) => `${point.lat},${point.lng}`).join('|');

  const fit = () => {
    if (points.length === 0) {
      return;
    }
    map.current?.fitToCoordinates(
      points.map((point) => ({ latitude: point.lat, longitude: point.lng })),
      { edgePadding: { top: 90, right: 60, bottom: 60, left: 60 }, animated: true },
    );
  };

  useEffect(fit, [key]);

  const start = points[0] ?? { lat: 31.5204, lng: 74.3587 };
  return (
    <View style={{ height, width: '100%', backgroundColor: MAP_COLORS.land }}>
      <MapView
        ref={map}
        style={{ flex: 1 }}
        initialRegion={{ latitude: start.lat, longitude: start.lng, latitudeDelta: 0.02, longitudeDelta: 0.02 }}
        customMapStyle={designStyle}
        mapType={Platform.OS === 'ios' ? 'mutedStandard' : 'standard'}
        showsPointsOfInterests={false}
        showsBuildings={false}
        showsTraffic={false}
        showsCompass={false}
        toolbarEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        onMapReady={fit}
      >
        {home ? (
          <Marker coordinate={{ latitude: home.lat, longitude: home.lng }} anchor={{ x: 0.5, y: 0.5 }}>
            <HomePin />
          </Marker>
        ) : null}
        {rider ? (
          <Marker coordinate={{ latitude: rider.lat, longitude: rider.lng }} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
            <RiderPin initials={initials} />
          </Marker>
        ) : null}
      </MapView>
    </View>
  );
}
