import { t } from '@zk/i18n';
import {
  Btn,
  color,
  Icon,
  LinkText,
  MenuList,
  MenuRow,
  Notice,
  Row,
  Segmented,
  Shell,
  Spacer,
  T,
} from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { requestDeletion, requestExport } from '../src/api';
import { authed, loadAddresses, loadHome, setLanguage } from '../src/client';
import { fault } from '../src/gate';
import { useAuthed } from '../src/load';
import { useLocale } from '../src/locale';
import { Overlay } from '../src/pieces';
import { clearSession } from '../src/session';
import { deviceStore } from '../src/store';
import { CustomerTabs, fill, rupees } from '../src/ui';

async function loadAccount(token: string) {
  const [home, addresses] = await Promise.all([loadHome(token), loadAddresses(token)]);
  return { home, addresses };
}

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

/** +923001234567 → +92 300 123 4567 */
function phoneText(phone: string): string {
  const match = /^\+92(\d{3})(\d{3})(\d{4})$/.exec(phone);
  return match ? `+92 ${match[1]} ${match[2]} ${match[3]}` : phone;
}

function DeleteDialog({
  balance,
  onClose,
  onDone,
}: {
  balance: number;
  onClose: () => void;
  onDone: () => void;
}) {
  const { locale } = useLocale();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const confirm = () => {
    setBusy(true);
    setError('');
    void authed((token) => requestDeletion(token))
      .then(onDone)
      .catch((caught: unknown) => setError(fault(caught)))
      .finally(() => setBusy(false));
  };
  return (
    <Overlay onClose={onClose}>
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(14,34,24,0.45)',
          justifyContent: 'center',
          padding: 20,
        }}
      >
        <Pressable
          accessibilityLabel={t(locale, 'cx.del.keep')}
          onPress={onClose}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        />
        <View
          style={{
            width: '100%',
            maxWidth: 400,
            alignSelf: 'center',
            backgroundColor: color.white,
            borderRadius: 20,
            paddingHorizontal: 20,
            paddingTop: 24,
            paddingBottom: 20,
            gap: 14,
            alignItems: 'center',
          }}
        >
          <View
            style={{
              width: 56,
              height: 56,
              borderRadius: 28,
              backgroundColor: color.dangerPale,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="x" size={28} tint="dangerText" />
          </View>
          <T f="heading" size={20} center>
            {t(locale, 'cx.del.title')}
          </T>
          <T size={14} tint="muted" lh={1.4} center>
            {fill(locale, 'cx.del.body', { amount: rupees(balance, locale) })}
          </T>
          <TextInput
            value={typed}
            onChangeText={setTyped}
            placeholder={t(locale, 'cx.del.type')}
            placeholderTextColor={color.faint}
            autoCapitalize="characters"
            autoCorrect={false}
            style={{
              alignSelf: 'stretch',
              height: 48,
              borderWidth: 1,
              borderColor: color.border,
              borderRadius: 10,
              paddingHorizontal: 12,
              fontFamily: 'Inter_400Regular',
              fontSize: 14,
              color: color.ink,
            }}
          />
          {error.length > 0 ? (
            <T size={13} tint="danger" center>
              {error}
            </T>
          ) : null}
          <Btn
            label={t(locale, 'cx.del.confirm')}
            kind="dangerOutline"
            disabled={typed.trim() !== 'DELETE' || busy}
            onPress={confirm}
          />
          <Btn label={t(locale, 'cx.del.keep')} onPress={onClose} />
        </View>
      </View>
    </Overlay>
  );
}

// App 20 · Account, with App 21 · Delete account as a dialog
export default function ProfileScreen() {
  const router = useRouter();
  const { locale, toggle } = useLocale();
  const { data, error: loadError } = useAuthed(loadAccount);
  const [asking, setAsking] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const switchTo = (next: 'en' | 'ur') => {
    if (next === locale) {
      return;
    }
    toggle();
    void authed((token) => setLanguage(token, next === 'ur' ? 'UR' : 'EN')).catch(
      (caught: unknown) => setError(fault(caught)),
    );
  };

  const exportData = () => {
    setError('');
    void authed((token) => requestExport(token))
      .then(() => setNotice(t(locale, 'cx.acct.exportSent')))
      .catch((caught: unknown) => setError(fault(caught)));
  };

  const signOut = () => {
    void clearSession(deviceStore()).then(() => router.replace('/'));
  };

  const home = data?.home;
  const places =
    data?.addresses
      .map((address) => [address.label, address.zone].filter(Boolean).join(' · '))
      .join(', ') ?? '';

  return (
    <Shell
      locale={locale}
      gap={12}
      bar={
        <View style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12 }}>
          <T f="heading" size={24}>
            {t(locale, 'cx.acct.title')}
          </T>
        </View>
      }
      footer={<CustomerTabs locale={locale} active="account" />}
    >
      <Row gap={12}>
        <View
          style={{
            width: 56,
            height: 56,
            borderRadius: 28,
            backgroundColor: color.tint,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <T f="bold" size={14} tint="dark">
            {home ? initials(home.name) : ''}
          </T>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T f="bold" size={18}>
            {home?.name ?? t(locale, 'app.loading')}
          </T>
          <T size={13} tint="muted">
            {home ? phoneText(home.phone) : ''}
          </T>
        </View>
      </Row>

      <MenuList>
        <MenuRow
          icon="pin"
          title={t(locale, 'cx.acct.addresses')}
          detail={places || t(locale, 'cx.acct.noAddress')}
          onPress={() => router.push('/addresses')}
        />
        <MenuRow
          icon="users"
          title={t(locale, 'cx.acct.family')}
          detail={t(locale, 'cx.acct.familyNote')}
          onPress={() => router.push('/family')}
        />
        <MenuRow
          icon="bell"
          title={t(locale, 'cx.acct.notify')}
          detail={t(locale, 'cx.acct.notifyNote')}
          onPress={() => router.push('/settings')}
        />
        <MenuRow
          icon="doc"
          title={t(locale, 'cx.acct.invoices')}
          onPress={() => router.push('/invoices')}
        />
        <MenuRow
          icon="chat"
          title={t(locale, 'cx.acct.help')}
          onPress={() => router.push('/support')}
          last
        />
      </MenuList>

      <View
        style={{
          backgroundColor: color.white,
          borderWidth: 1,
          borderColor: color.line,
          borderRadius: 16,
          padding: 12,
        }}
      >
        <Row>
          <T f="semibold" size={14}>
            {t(locale, 'cx.acct.language')}
          </T>
          <Spacer />
          <View style={{ width: 180 }}>
            <Segmented
              value={locale}
              onChange={switchTo}
              options={[
                { value: 'en', label: 'English' },
                { value: 'ur', label: 'اردو' },
              ]}
            />
          </View>
        </Row>
      </View>

      <MenuList>
        <MenuRow
          icon="lock"
          title={t(locale, 'cx.acct.privacy')}
          detail={t(locale, 'cx.acct.privacyNote')}
          onPress={exportData}
        />
        <MenuRow
          icon="x"
          title={t(locale, 'cx.acct.delete')}
          onPress={() => setAsking(true)}
          danger
          last
        />
      </MenuList>

      {notice.length > 0 ? (
        <Notice>
          <T size={13} tint="dark">
            {notice}
          </T>
        </Notice>
      ) : null}
      {error.length > 0 || loadError.length > 0 ? (
        <T size={13} tint="danger">
          {error || loadError}
        </T>
      ) : null}
      <View style={{ alignItems: 'center' }}>
        <LinkText label={t(locale, 'cx.acct.logout')} size={14} onPress={signOut} />
      </View>

      {asking ? (
        <DeleteDialog
          balance={home?.balance ?? 0}
          onClose={() => setAsking(false)}
          onDone={() => {
            setAsking(false);
            setNotice(t(locale, 'cx.del.sent'));
          }}
        />
      ) : null}
    </Shell>
  );
}
