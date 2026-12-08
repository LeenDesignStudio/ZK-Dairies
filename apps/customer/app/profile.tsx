import { t } from '@zk/i18n';
import { Body, Button, Field, Title } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { requestDeletion } from '../src/api';
import { addFamily, authed, loadFamily, loadHome, removeFamily, setLanguage, setNotify, setPin, type Family, type Home } from '../src/client';
import { Page } from '../src/frame';
import { Back, fault, useToken } from '../src/gate';
import { useLocale } from '../src/locale';
import { saveDevicePin } from '../src/pin';
import { clearSession } from '../src/session';
import { deviceStore } from '../src/store';

export default function ProfileScreen() {
  const router = useRouter();
  const { locale, toggle } = useLocale();
  const token = useToken();
  const [home, setHome] = useState<Home | null>(null);
  const [family, setFamily] = useState<Family[]>([]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [pin, setPinValue] = useState('');
  const [current, setCurrent] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const reload = () => {
    void Promise.all([authed(loadHome), authed(loadFamily)]).then(([next, people]) => {
      setHome(next);
      setFamily(people);
    });
  };

  useEffect(() => {
    if (!token) {
      return;
    }
    let active = true;
    void Promise.all([authed(loadHome), authed(loadFamily)])
      .then(([next, people]) => {
        if (!active) {
          return;
        }
        setHome(next);
        setFamily(people);
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(fault(caught));
        }
      });
    return () => {
      active = false;
    };
  }, [token]);

  const savePin = () => {
    if (!token) {
      return;
    }
    setError('');
    void authed((access) => setPin(access, pin, home?.pinSet ? current : undefined))
      .then(() => saveDevicePin(pin))
      .then(() => {
        setNotice(t(locale, 'app.pinSaved'));
        setPinValue('');
        setCurrent('');
        reload();
      })
      .catch((caught: unknown) => setError(fault(caught)));
  };

  const saveFamily = () => {
    if (!token) {
      return;
    }
    setError('');
    void authed((access) => addFamily(access, name, phone))
      .then(() => {
        setName('');
        setPhone('');
        reload();
      })
      .catch((caught: unknown) => setError(fault(caught)));
  };

  const flip = (key: 'push' | 'sms' | 'whatsapp') => {
    if (!token || !home) {
      return;
    }
    const notify = { ...home.notify, [key]: !home.notify[key] };
    setError('');
    void authed((access) => setNotify(access, notify))
      .then(() => setHome({ ...home, notify }))
      .catch((caught: unknown) => setError(fault(caught)));
  };

  const language = () => {
    const next = locale === 'en' ? 'UR' : 'EN';
    toggle();
    if (!token) {
      return;
    }
    void authed((access) => setLanguage(access, next)).catch((caught: unknown) => setError(fault(caught)));
  };

  const remove = () => {
    if (!token) {
      return;
    }
    setError('');
    void authed((access) => requestDeletion(access))
      .then(() => setNotice(t(locale, 'app.deleted')))
      .catch((caught: unknown) => setError(fault(caught)));
  };

  const signOut = () => {
    void clearSession(deviceStore()).then(() => router.replace('/'));
  };

  return (
    <Page locale={locale}>
      <Title>{home ? home.name : t(locale, 'app.nav.profile')}</Title>
      <Body>{home ? home.phone : t(locale, 'app.loading')}</Body>
      <Body>{t(locale, 'app.pinLead')}</Body>
      {home?.pinSet ? <Field label={t(locale, 'app.pin')} value={current} onChangeText={setCurrent} keyboard="number-pad" secure /> : null}
      <Field label={t(locale, 'app.pin')} value={pin} onChangeText={setPinValue} keyboard="number-pad" secure />
      <Button label={t(locale, 'app.save')} onPress={savePin} />
      <Title>{t(locale, 'app.family')}</Title>
      {family.map((person) => (
        <Text key={person.id} style={{ fontSize: 18, color: '#0E2218', marginBottom: 8 }}>
          {`${person.name} · ${person.phone}`}
        </Text>
      ))}
      {token
        ? family.map((person) => (
            <Button key={`rm-${person.id}`} label={`${t(locale, 'app.remove')} ${person.name}`} tone="danger" onPress={() => void authed((access) => removeFamily(access, person.id)).then(reload).catch((caught: unknown) => setError(fault(caught)))} />
          ))
        : null}
      <Field label={t(locale, 'app.familyName')} value={name} onChangeText={setName} />
      <Field label={t(locale, 'app.familyPhone')} value={phone} onChangeText={setPhone} keyboard="phone-pad" />
      <Button label={t(locale, 'app.save')} onPress={saveFamily} />
      <Body>{`${t(locale, 'app.notifyPush')} · ${home?.notify.push ? t(locale, 'app.active') : t(locale, 'app.paused')}`}</Body>
      <Button label={t(locale, 'app.notifyPush')} onPress={() => flip('push')} />
      <Body>{`${t(locale, 'app.notifySms')} · ${home?.notify.sms ? t(locale, 'app.active') : t(locale, 'app.paused')}`}</Body>
      <Button label={t(locale, 'app.notifySms')} onPress={() => flip('sms')} />
      <Body>{`${t(locale, 'app.notifyWhatsapp')} · ${home?.notify.whatsapp ? t(locale, 'app.active') : t(locale, 'app.paused')}`}</Body>
      <Button label={t(locale, 'app.notifyWhatsapp')} onPress={() => flip('whatsapp')} />
      <Button label={locale === 'en' ? t(locale, 'app.language') : t(locale, 'app.languageEn')} onPress={language} />
      {notice.length > 0 ? <Body>{notice}</Body> : null}
      {error.length > 0 ? <Body>{error}</Body> : null}
      <Body>{t(locale, 'app.deleteNote')}</Body>
      <Button label={t(locale, 'app.delete')} onPress={remove} tone="danger" />
      <Button label={t(locale, 'app.signOut')} onPress={signOut} />
      <Back locale={locale} />
    </Page>
  );
}
