import { MAP_COLORS } from '@zk/shared';
import { Platform, View } from 'react-native';
import MapView from 'react-native-maps';
import { CentrePin, type PinMapProps } from './pin-map.shared';
import { designStyle } from './track-map';

/** The pin stays in the middle. The customer moves the map under it. */
export function PinMap({ at, onMove, height }: PinMapProps) {
  return (
    <View style={{ height, width: '100%', borderRadius: 16, overflow: 'hidden', backgroundColor: MAP_COLORS.land }}>
      <MapView
        style={{ flex: 1 }}
        initialRegion={{ latitude: at.lat, longitude: at.lng, latitudeDelta: 0.01, longitudeDelta: 0.01 }}
        customMapStyle={designStyle}
        mapType={Platform.OS === 'ios' ? 'mutedStandard' : 'standard'}
        showsCompass={false}
        toolbarEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        onRegionChangeComplete={(region) => onMove({ lat: region.latitude, lng: region.longitude })}
      />
      <CentrePin />
    </View>
  );
}
