import { Avatar, Btn, Input, Link } from '@zk/mobile-ui';
import { useState } from 'react';
import { View } from 'react-native';
import { loadProfile, savePhoto, saveProfile, type Profile } from '../src/client';
import { pickPhoto } from '../src/files';
import { LanguageChoice } from '../src/language';
import { useLocale } from '../src/locale';
import { nicePhone } from '../src/phone';
import { Fault, Screen, useAct, useBack, useLoad, useWords } from '../src/ui';

export default function ProfileScreen() {
  const { w } = useWords();
  const { data, error, offline, reload } = useLoad('profile', loadProfile);
  return data ? <Form profile={data} offline={offline} reload={reload} /> : <Screen tab="account" title={w('cust.profile.title')} error={error} loading>{null}</Screen>;
}

function Form({ profile, offline, reload }: { profile: Profile; offline: string | null; reload: () => void }) {
  const { w } = useWords();
  const back = useBack('/account');
  const { locale } = useLocale();
  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);
  const { busy, error, act } = useAct();
  const badEmail = email.trim().length > 0 && !/^\S+@\S+\.\S+$/.test(email.trim());
  const off = busy || offline !== null;
  return (
    <Screen
      tab="account"
      title={w('cust.profile.title')}
      offline={offline}
      footer={
        <Btn
          label={w('cust.common.saveChanges')}
          disabled={off || name.trim().length < 2 || badEmail}
          onPress={() =>
            act(async () => {
              await saveProfile({ name: name.trim(), email: email.trim(), language: locale === 'ur' ? 'UR' : 'EN' });
              back();
            })
          }
        />
      }
    >
      <View style={{ alignItems: 'center', gap: 10, paddingVertical: 8 }}>
        <Avatar name={profile.name} size={84} uri={profile.photoUrl} />
        <Link
          label={w('cust.profile.photo')}
          onPress={() =>
            off
              ? undefined
              : act(async () => {
                  const photo = await pickPhoto(true);
                  if (photo) {
                    await savePhoto(photo.base64, photo.contentType);
                    reload();
                  }
                })
          }
        />
      </View>
      <Input label={w('cust.join.name')} value={name} onChangeText={setName} maxLength={80} />
      <Input label={w('cust.login.phone')} value={nicePhone(profile.phone)} onChangeText={() => undefined} disabled hint={w('cust.profile.phoneHint')} />
      <Input label={w('cust.profile.email')} value={email} onChangeText={setEmail} keyboard="email-address" maxLength={120} />
      <LanguageChoice label={w('cust.account.language')} />
      <Fault text={error} />
    </Screen>
  );
}
