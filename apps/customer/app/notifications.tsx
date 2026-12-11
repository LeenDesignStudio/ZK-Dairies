import { t, type Locale } from '@zk/i18n';
import { AppBar, Card, color, Icon, LinkText, Row, Shell, T, type ColorName, type IconName } from '@zk/mobile-ui';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { loadHome, loadPlans, loadProducts, loadStops, type Home, type Plan, type Product, type Stop } from '../src/client';
import { useAuthed } from '../src/load';
import { useLocale } from '../src/locale';
import { deviceStore } from '../src/store';
import { CustomerTabs, dailyCost, daysOfMilk, fill, qtyText, rupees } from '../src/ui';

const READ_KEY = 'zk.customer.notes.read';
const LOW_DAYS = 3;

type Note = { id: string; icon: IconName; tint: ColorName; title: string; body: string; when: string; href: string };

async function loadAll(token: string) {
  const [home, plans, stops, products] = await Promise.all([loadHome(token), loadPlans(token), loadStops(token), loadProducts()]);
  return { home, plans, stops, products };
}

function dayText(locale: Locale, iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  return new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-PK', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(date);
}

/** The API has no notification feed yet, so the list is built from what the customer's account shows now. */
function notesFrom(locale: Locale, home: Home, plans: Plan[], stops: Stop[], products: Product[]): Note[] {
  const notes: Note[] = [];
  const days = daysOfMilk(home.balance, dailyCost(plans, products));
  if (days !== null && days <= LOW_DAYS) {
    notes.push({
      id: `low-${home.balance}`,
      icon: 'wallet',
      tint: 'warning',
      title: t(locale, 'cx.notes.lowBalance'),
      body: fill(locale, 'cx.notes.lowBalanceBody', { amount: rupees(home.balance, locale), n: days }),
      when: t(locale, 'cx.home.today'),
      href: '/topup',
    });
  }
  const recent = [...stops].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  for (const stop of recent) {
    if (stop.status === 'DELIVERED') {
      notes.push({
        id: `stop-${stop.id}-delivered`,
        icon: 'check',
        tint: 'success',
        title: t(locale, 'cx.notes.delivered'),
        body: fill(locale, 'cx.notes.deliveredBody', { qty: `${stop.qty} × ${stop.product}` }),
        when: dayText(locale, stop.date),
        href: `/delivery/${stop.id}`,
      });
    } else if (stop.status === 'FAILED' || stop.status === 'MISSED') {
      notes.push({
        id: `stop-${stop.id}-missed`,
        icon: 'chat',
        tint: 'danger',
        title: t(locale, 'cx.notes.missed'),
        body: fill(locale, 'cx.notes.missedBody', { qty: `${stop.qty} × ${stop.product}` }),
        when: dayText(locale, stop.date),
        href: '/support',
      });
    }
  }
  for (const plan of plans.filter((item) => item.status === 'PAUSED')) {
    notes.push({
      id: `plan-${plan.id}-paused`,
      icon: 'pause',
      tint: 'muted',
      title: t(locale, 'cx.notes.paused'),
      body: fill(locale, 'cx.notes.pausedBody', { plan: qtyText(plan.qty, plan.unit, plan.product) }),
      when: '',
      href: '/subscriptions',
    });
  }
  return notes;
}

// App 05 · Notifications
export default function NotificationsScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const { data, error } = useAuthed(loadAll);
  const [read, setRead] = useState<string[]>([]);

  useEffect(() => {
    void deviceStore()
      .get(READ_KEY)
      .then((saved) => {
        if (saved) {
          setRead(saved.split('|'));
        }
      });
  }, []);

  const notes = data ? notesFrom(locale, data.home, data.plans, data.stops, data.products) : [];

  const markAll = () => {
    const ids = notes.map((note) => note.id);
    setRead(ids);
    void deviceStore().set(READ_KEY, ids.join('|'));
  };

  return (
    <Shell
      locale={locale}
      gap={10}
      bar={
        <AppBar
          title={t(locale, 'cx.notes.title')}
          onBack={() => router.back()}
          backLabel={t(locale, 'app.back')}
          right={notes.length > 0 ? <LinkText label={t(locale, 'cx.notes.markRead')} onPress={markAll} /> : undefined}
        />
      }
      footer={<CustomerTabs locale={locale} active="home" />}
    >
      {notes.map((note) => {
        const unread = !read.includes(note.id);
        return (
          <Card key={note.id} tone={unread ? 'white' : 'dim'} pad={14} radius={14} onPress={() => router.push(note.href as Href)}>
            <Row gap={12} align="flex-start">
              <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: color.subtle, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={note.icon} size={18} tint={note.tint} />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <T f="bold" size={14}>
                  {note.title}
                </T>
                <T size={13} tint="muted" lh={1.35}>
                  {note.body}
                </T>
                {note.when.length > 0 ? (
                  <T size={12} tint="faint">
                    {note.when}
                  </T>
                ) : null}
              </View>
              {unread ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color.brand }} /> : null}
            </Row>
          </Card>
        );
      })}
      {data && notes.length === 0 ? (
        <T size={14} tint="muted" center style={{ marginTop: 40 }}>
          {t(locale, 'cx.notes.empty')}
        </T>
      ) : null}
      {error.length > 0 ? (
        <T size={13} tint="danger">
          {error}
        </T>
      ) : null}
    </Shell>
  );
}
