import { brand, white } from '@zk/mobile-ui';
import { MapPin } from 'lucide-react-native';
import { View } from 'react-native';
import type { TrackPoint } from './track-map.shared';

export type PinMapProps = { at: TrackPoint; onMove: (at: TrackPoint) => void; height: number };

/** The tip of the pin sits on the centre of the map. */
export function CentrePin() {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ marginBottom: 34 }}>
        <MapPin size={38} color={white} fill={brand} strokeWidth={1.5} />
      </View>
    </View>
  );
}
