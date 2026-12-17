import type { Locale, MessageKey } from '@zk/i18n';
import { Banner, Btn, Link, PinPad, Scaffold, Header, Sheet, Txt, Input, page, white, danger, muted, type Icon, type TabItem } from '@zk/mobile-ui';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { CalendarDays, Home as HomeIcon, MapPin, User, WalletMinimal, WifiOff } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { deviceConfirmed } from './biometric';
import { remember } from './cache';
import { useLocale } from './locale';
import { readDevicePin } from './pin';
import { clearSession } from './session';
import { deviceStore } from './store';
import { clock, fault, say } from './words';

export function useWords(): { locale: Locale; w: (key: MessageKey, blanks?: Record<string, string | number>) => string } {
  const { locale } = useLocale();
  return { locale, w: (key, blanks) => say(locale, key, blanks) };
}

export function useGo(): (href: string) => void {
  const router = useRouter();
  return (href) => router.push(href as Href);
}

export type Loaded<T> = { data: T | null; error: string; offline: string | null; reload: () => void; put: (value: T) => void };

/** Reads when the screen comes into view. Without a connection the last copy on the phone is shown. */
export function useLoad<T>(key: string, load: () => Promise<T>, every?: number): Loaded<T> {
  const { locale } = useLocale();
  const router = useRouter();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [offline, setOffline] = useState<string | null>(null);
  const latest = useRef(load);
  latest.current = load;

  const read = useCallback(
    async (alive: () => boolean) => {
      try {
        const next = await remember(deviceStore(), key, () => latest.current());
        if (alive()) {
          setData(next.value);
          setOffline(next.cached ? next.at : null);
          setError('');
        }
      } catch (caught) {
        if (!alive()) {
          return;
        }
        if (caught instanceof Error && 'status' in caught && caught.status === 401) {
          await clearSession(deviceStore());
          router.replace('/');
          return;
        }
        setError(fault(locale, caught));
      }
    },
    [key, locale, router],
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const alive = () => active;
      void read(alive);
      const timer = every ? setInterval(() => void read(alive), every) : null;
      return () => {
        active = false;
        if (timer) {
          clearInterval(timer);
        }
      };
    }, [read, every]),
  );
  return { data, error, offline, reload: () => void read(() => true), put: setData };
}

/** Runs one action at a time and keeps its error. */
export function useAct(): { busy: boolean; error: string; setError: (text: string) => void; act: (work: () => Promise<unknown>) => void } {
  const { locale } = useLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const running = useRef(false);
  const act = (work: () => Promise<unknown>) => {
    if (running.current) {
      return;
    }
    running.current = true;
    setBusy(true);
    setError('');
    work()
      .catch((caught: unknown) => setError(fault(locale, caught)))
      .finally(() => {
        running.current = false;
        setBusy(false);
      });
  };
  return { busy, error, setError, act };
}

export type TabKey = 'home' | 'plans' | 'wallet' | 'track' | 'account';
const TABS: readonly { key: TabKey; label: MessageKey; icon: Icon }[] = [
  { key: 'home', label: 'cust.tab.home', icon: HomeIcon },
  { key: 'plans', label: 'cust.tab.plans', icon: CalendarDays },
  { key: 'wallet', label: 'cust.tab.wallet', icon: WalletMinimal },
  { key: 'track', label: 'cust.tab.track', icon: MapPin },
  { key: 'account', label: 'cust.tab.account', icon: User },
];

export function useTabs(): TabItem[] {
  const { w } = useWords();
  const router = useRouter();
  return TABS.map((tab) => ({ key: tab.key, label: w(tab.label), icon: tab.icon, onPress: () => router.navigate(`/${tab.key}` as Href) }));
}

export function useBack(fallback = '/home'): () => void {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace(fallback as Href));
}

/** A signed-in screen. Without `tab` it has no tab bar, as on the payment and ordering steps. */
export function Screen({
  title,
  eyebrow,
  tab,
  top,
  right,
  footer,
  error,
  loading,
  offline,
  plain,
  onBack,
  children,
}: {
  title: string;
  eyebrow?: string;
  tab?: TabKey;
  /** A tab's first screen, which has no back button. */
  top?: boolean;
  right?: ReactNode;
  footer?: ReactNode;
  error?: string;
  loading?: boolean;
  offline?: string | null;
  plain?: boolean;
  onBack?: () => void;
  children: ReactNode;
}) {
  const { locale, w } = useWords();
  const tabs = useTabs();
  const back = useBack(tab ? `/${tab}` : '/home');
  return (
    <Scaffold
      locale={locale}
      surface={plain ? white : page}
      header={<Header title={title} eyebrow={eyebrow} back={top ? undefined : (onBack ?? back)} backLabel={w('cust.common.back')} right={right} />}
      tabs={tab ? tabs : undefined}
      active={tab}
      footer={footer}
    >
      {offline ? <Banner icon={WifiOff} tone="warning" title={w('cust.offline.title')} text={w('cust.offline.body', { time: clock(locale, new Date(offline)) })} /> : null}
      {error ? <Fault text={error} /> : null}
      {loading && !error ? <Wait /> : children}
    </Scaffold>
  );
}

export function Fault({ text }: { text: string }) {
  return text ? <Banner tone="danger" text={text} /> : null;
}

export function Wait() {
  const { w } = useWords();
  return (
    <View accessibilityLabel={w('cust.common.loading')} style={{ paddingVertical: 48 }}>
      <ActivityIndicator color={muted} />
    </View>
  );
}

export function Section({ children }: { children: string }) {
  return <Txt v="eyebrow">{children}</Txt>;
}

/** Fingerprint or face first, when this phone holds the PIN. Otherwise the PIN pad. */
export function Approve({ open, onClose, pinSet, busy, error, onPin }: { open: boolean; onClose: () => void; pinSet: boolean; busy: boolean; error: string; onPin: (pin: string) => void }) {
  const { locale, w } = useWords();
  const go = useGo();
  const [pin, setPin] = useState('');
  const [long, setLong] = useState(false);
  const send = useRef(onPin);
  send.current = onPin;

  useEffect(() => {
    if (!open || !pinSet) {
      return;
    }
    let active = true;
    setPin('');
    void readDevicePin().then(async (saved) => {
      if (saved && (await deviceConfirmed(say(locale, 'cust.pin.prompt'))) && active) {
        send.current(saved);
      }
    });
    return () => {
      active = false;
    };
  }, [open, pinSet, locale]);

  useEffect(() => {
    if (error) {
      setPin('');
    }
  }, [error]);

  const type = (next: string) => {
    setPin(next);
    if (next.length === 4 && !busy) {
      onPin(next);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title={w(pinSet ? 'cust.pin.enter' : 'cust.pin.needed')} locale={locale} closeLabel={w('cust.common.close')}>
      {!pinSet ? (
        <>
          <Txt v="lead">{w('cust.pin.lead')}</Txt>
          <Btn
            label={w('cust.pin.create')}
            onPress={() => {
              onClose();
              go('/pin');
            }}
          />
        </>
      ) : long ? (
        <>
          <Input label={w('cust.pin.row')} value={pin} onChangeText={(text) => setPin(text.replace(/\D/g, '').slice(0, 6))} keyboard="number-pad" secure />
          <Btn label={w('cust.common.confirm')} onPress={() => onPin(pin)} disabled={busy || pin.length < 4} />
        </>
      ) : (
        <>
          <PinPad value={pin} onChange={type} eraseLabel={w('cust.pin.erase')} />
          <View style={{ alignItems: 'center' }}>
            <Link label={w('cust.pin.longer')} onPress={() => setLong(true)} />
          </View>
        </>
      )}
      {error ? <Txt v="small" center color={danger}>{error}</Txt> : null}
    </Sheet>
  );
}

