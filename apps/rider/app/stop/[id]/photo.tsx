import { t } from '@zk/i18n';
import { Banner, Btn, Header, Row, Scaffold, Txt, white } from '@zk/mobile-ui';
import { useRouter, type Href } from 'expo-router';
import { Camera } from 'lucide-react-native';
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { takePhoto } from '../../../src/camera';
import { changeDraft, draftOf, type Proof } from '../../../src/draft';
import { useLocale } from '../../../src/locale';
import { useStop } from '../../../src/useStop';

export default function PhotoScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const { id } = useStop();
  const [photo, setPhoto] = useState<Proof | null>(() => draftOf(id).photo);
  const [error, setError] = useState('');

  const leave = () => (router.canGoBack() ? router.back() : router.replace(`/stop/${id}` as Href));

  const take = () => {
    setError('');
    void takePhoto()
      .then((shot) => {
        if (shot.state === 'ok') {
          setPhoto(shot.photo);
        } else if (shot.state !== 'cancelled') {
          setError(t(locale, shot.state === 'denied' ? 'run.photo.denied' : 'run.photo.large'));
        }
      })
      .catch(() => setError(t(locale, 'run.error')));
  };

  const use = () => {
    changeDraft(id, { kind: 'PHOTO', photo });
    leave();
  };

  return (
    <Scaffold
      locale={locale}
      header={<Header title={t(locale, 'run.photo.title')} back={leave} backLabel={t(locale, 'run.back')} />}
      footer={
        photo ? (
          <Row gap={10}>
            <Btn grow kind="secondary" label={t(locale, 'run.photo.retake')} onPress={take} />
            <Btn grow label={t(locale, 'run.photo.use')} onPress={use} />
          </Row>
        ) : (
          <Btn icon={Camera} label={t(locale, 'run.photo.take')} onPress={take} />
        )
      }
    >
      <View style={{ flex: 1, minHeight: 420, borderRadius: 16, overflow: 'hidden', backgroundColor: '#0E2218' }}>
        {photo ? (
          <Image source={{ uri: `data:${photo.contentType};base64,${photo.base64}` }} accessibilityLabel={t(locale, 'run.photo.title')} resizeMode="cover" style={{ position: 'absolute', width: '100%', height: '100%' }} />
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel={t(locale, 'run.photo.fit')} onPress={take} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 }}>
            <View style={{ width: 230, height: 280, borderRadius: 16, borderWidth: 2, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.7)', alignItems: 'center', justifyContent: 'center' }}>
              <Camera size={40} color={white} strokeWidth={1.5} />
            </View>
            <Txt color={white} center>{t(locale, 'run.photo.fit')}</Txt>
          </Pressable>
        )}
      </View>
      {error.length > 0 ? <Banner tone="danger" text={error} /> : null}
    </Scaffold>
  );
}
