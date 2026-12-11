import { Image } from 'expo-image';
import { Text, View } from 'react-native';
import homeIcon from '../assets/icons/home-marker.svg';

export type TrackPoint = { lat: number; lng: number };

export function RiderPin({ initials }: { initials: string }) {
  return (
    <View style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 3, borderColor: '#FFFFFF', backgroundColor: '#00803A', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>{initials}</Text>
    </View>
  );
}

export function HomePin() {
  return (
    <View style={{ width: 34, height: 34, borderRadius: 10, borderWidth: 3, borderColor: '#FFFFFF', backgroundColor: '#0E2218', alignItems: 'center', justifyContent: 'center' }}>
      <Image source={homeIcon} style={{ width: 16, height: 16 }} contentFit="contain" />
    </View>
  );
}
