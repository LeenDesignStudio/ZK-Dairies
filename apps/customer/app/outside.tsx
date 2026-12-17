import { Btn, Card, IconTile, KeyValue, Scaffold, Txt } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { MapPinOff } from 'lucide-react-native';
import { View } from 'react-native';
import { readDraft, readOutside } from '../src/draft';
import { useWords } from '../src/ui';

export default function OutsideScreen() {
  const { locale, w } = useWords();
  const router = useRouter();
  const place = readOutside();
  const joining = readDraft() !== null;
  return (
    <Scaffold
      locale={locale}
      footer={
        <>
          <Btn label={w('cust.outside.again')} onPress={() => router.back()} />
          <Btn kind="secondary" label={w('cust.outside.home')} onPress={() => router.replace(joining ? '/' : '/home')} />
        </>
      }
    >
      <View style={{ flexGrow: 1, justifyContent: 'center', gap: 14 }}>
        <View style={{ alignItems: 'center' }}>
          <IconTile icon={MapPinOff} tone="warning" size={72} round />
        </View>
        <Txt v="h1" center>{w('cust.outside.title', { area: place?.area ?? '' })}</Txt>
        <Txt v="lead" center>{w('cust.outside.lead')}</Txt>
        <Card>
          <KeyValue label={w('cust.outside.address')} value={place?.text ?? ''} />
        </Card>
      </View>
    </Scaffold>
  );
}
