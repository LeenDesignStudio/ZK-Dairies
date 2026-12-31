import { MAP_COLORS } from '@zk/shared';
import { useEffect, useRef } from 'react';
import { Platform, View } from 'react-native';
import MapView from 'react-native-maps';
import { CentrePin, type PinMapProps } from './pin-map.shared';
import { designStyle } from './track-map';

/** The pin stays in the middle. The customer moves the map under it. */
export function PinMap({ at, onMove, height }: PinMapProps) {
  const mapRef = useRef<MapView>(null);
  const shown = useRef(at);
  // Follow a point set from outside, such as a searched address. Dragging reports the same centre back, so it does not jump.
  useEffect(() => {
    if (Math.abs(shown.current.lat - at.lat) > 0.00002 || Math.abs(shown.current.lng - at.lng) > 0.00002) {
      shown.current = at;
      mapRef.current?.animateToRegion({ latitude: at.lat, longitude: at.lng, latitudeDelta: 0.006, longitudeDelta: 0.006 }, 500);
    }
  }, [at]);
  return (
    <View style={{ height, width: '100%', borderRadius: 16, overflow: 'hidden', backgroundColor: MAP_COLORS.land }}>
      <MapView
        ref={mapRef}
        style={{ flex: 1 }}
        initialRegion={{ latitude: at.lat, longitude: at.lng, latitudeDelta: 0.01, longitudeDelta: 0.01 }}
        customMapStyle={designStyle}
        mapType={Platform.OS === 'ios' ? 'mutedStandard' : 'standard'}
        showsCompass={false}
        toolbarEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        onRegionChangeComplete={(region) => {
          shown.current = { lat: region.latitude, lng: region.longitude };
          onMove(shown.current);
        }}
      />
      <CentrePin />
    </View>
  );
}
