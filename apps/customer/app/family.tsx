import { t } from '@zk/i18n';
import { AppBar, Btn, Card, Input, LinkText, Row, Shell, T } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { addFamily, authed, loadFamily, removeFamily } from '../src/client';
import { fault } from '../src/gate';
import { useAuthed } from '../src/load';
import { useLocale } from '../src/locale';

// Family contacts, reached from Account
export default function FamilyScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const { data, error: loadError, reload } = useAuthed(loadFamily);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = (work: (token: string) => Promise<unknown>, after?: () => void) => {
    setBusy(true);
    setError('');
    void authed(work)
      .then(() => {
        after?.();
        reload();
      })
      .catch((caught: unknown) => setError(fault(caught)))
      .finally(() => setBusy(false));
  };

  return (
    <Shell
      locale={locale}
      bar={
        <AppBar
          title={t(locale, 'cx.fam.title')}
          onBack={() => router.back()}
          backLabel={t(locale, 'app.back')}
        />
      }
    >
      <T size={14} tint="muted" lh={1.4}>
        {t(locale, 'cx.fam.lead')}
      </T>
      {data && data.length === 0 ? (
        <T size={13} tint="muted">
          {t(locale, 'cx.fam.none')}
        </T>
      ) : null}
      {data?.map((person) => (
        <Card key={person.id}>
          <Row>
            <View style={{ flex: 1, gap: 2 }}>
              <T f="semibold" size={15}>
                {person.name}
              </T>
              <T size={13} tint="muted">
                {person.phone}
              </T>
            </View>
            <LinkText
              label={t(locale, 'cx.fam.remove')}
              onPress={() => run((token) => removeFamily(token, person.id))}
            />
          </Row>
        </Card>
      ))}
      <Card>
        <Input label={t(locale, 'app.familyName')} value={name} onChangeText={setName} />
        <Input
          label={t(locale, 'app.familyPhone')}
          value={phone}
          onChangeText={setPhone}
          keyboard="phone-pad"
        />
        <Btn
          label={t(locale, 'cx.fam.add')}
          icon="plus"
          disabled={busy || name.trim().length === 0 || phone.trim().length < 10}
          onPress={() =>
            run(
              (token) => addFamily(token, name.trim(), phone.trim()),
              () => {
                setName('');
                setPhone('');
              },
            )
          }
        />
      </Card>
      {error.length > 0 || loadError.length > 0 ? (
        <T size={13} tint="danger">
          {error || loadError}
        </T>
      ) : null}
    </Shell>
  );
}
