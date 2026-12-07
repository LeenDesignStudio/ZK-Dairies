import { t } from '@zk/i18n';
import { Body, Button, Screen, Title } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { ApiError, loadProfile, refreshSession, requestDeletion, type CustomerProfile } from '../src/api';
import { useLocale } from '../src/locale';
import { clearSession, readSession, saveSession } from '../src/session';
import { deviceStore } from '../src/store';

export default function HomeScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    void loadOwnProfile()
      .then((next) => {
        if (active) {
          setProfile(next);
        }
      })
      .catch((caught: unknown) => {
        if (!active) {
          return;
        }
        if (caught instanceof ApiError && caught.status === 401) {
          router.replace('/');
          return;
        }
        setError(caught instanceof Error ? caught.message : t(locale, 'app.error'));
      });
    return () => {
      active = false;
    };
  }, [locale, router]);

  const signOut = () => {
    void clearSession(deviceStore()).then(() => {
      router.replace('/');
    });
  };

  const remove = () => {
    setError('');
    void readSession(deviceStore())
      .then(async (session) => {
        if (!session) {
          router.replace('/');
          return;
        }
        await requestDeletion(session.accessToken);
        setNotice(t(locale, 'app.deleted'));
      })
      .catch((caught: unknown) => {
        setError(caught instanceof Error ? caught.message : t(locale, 'app.error'));
      });
  };

  return (
    <Screen locale={locale}>
      <Title>{profile ? profile.name : t(locale, 'app.loading')}</Title>
      <Body>{profile ? profile.phone : t(locale, 'app.home')}</Body>
      {profile && profile.subscriptions.length === 0 ? <Body>{t(locale, 'app.empty')}</Body> : null}
      {profile?.subscriptions.map((line) => (
        <Text key={line.id} style={{ fontSize: 20, color: '#0F1B2D', marginBottom: 12 }}>
          {`${line.product} ${line.unit} · ${line.qtyPerDay} ${t(locale, 'app.qty')} · ${line.slot}`}
        </Text>
      ))}
      {notice.length > 0 ? <Body>{notice}</Body> : null}
      {error.length > 0 ? <Body>{error}</Body> : null}
      <Body>{t(locale, 'app.deleteNote')}</Body>
      <Button label={t(locale, 'app.delete')} onPress={remove} tone="danger" />
      <Button label={t(locale, 'app.signOut')} onPress={signOut} />
    </Screen>
  );
}

async function loadOwnProfile(): Promise<CustomerProfile> {
  const store = deviceStore();
  const session = await readSession(store);
  if (!session) {
    throw new ApiError('Sign in required', 401);
  }
  try {
    return await loadProfile(session.accessToken);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) {
      throw error;
    }
    const next = await refreshSession(session.refreshToken);
    await saveSession(store, next);
    return loadProfile(next.accessToken);
  }
}
