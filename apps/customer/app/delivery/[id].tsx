import { useLocalSearchParams } from 'expo-router';
import { Tracking } from '../../src/tracking';

export default function DeliveryScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  return <Tracking id={params.id ?? ''} />;
}
