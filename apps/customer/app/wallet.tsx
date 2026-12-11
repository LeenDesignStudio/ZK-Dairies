import { t, type Locale, type MessageKey } from '@zk/i18n';
import {
  Badge,
  Btn,
  Card,
  color,
  Icon,
  Label,
  LinkText,
  Row,
  Shell,
  Spacer,
  T,
  Toggle,
  type IconName,
} from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import {
  authed,
  loadHome,
  loadPlans,
  loadProducts,
  parseStatement,
  setAutoTopUp,
  statementText,
  type LedgerRow,
} from '../src/client';
import { fault } from '../src/gate';
import { useAuthed } from '../src/load';
import { useLocale } from '../src/locale';
import { saveText } from '../src/save';
import { CustomerTabs, dailyCost, daysOfMilk, fill, qtyText, rupees, slotLabel } from '../src/ui';

const REWARD_TYPES = ['REFERRAL', 'PROMO', 'CASHBACK', 'LOYALTY'];
const DEFAULT_REMINDER = 300_000;

async function loadAll(token: string) {
  const [home, plans, products, csv] = await Promise.all([
    loadHome(token),
    loadPlans(token),
    loadProducts(),
    statementText(token),
  ]);
  return { home, plans, products, ledger: parseStatement(csv) };
}

function whenText(locale: Locale, iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Karachi',
  }).format(date);
}

function iconFor(type: string): IconName {
  if (type === 'DELIVERY_CHARGE') {
    return 'truck';
  }
  if (type === 'ORDER_CHARGE') {
    return 'plus';
  }
  return 'plus';
}

function signed(amount: number, locale: Locale): string {
  const whole = rupees(Math.abs(amount), locale).replace(/^PKR\s?/, '');
  return `${amount < 0 ? '−' : '+'} ${whole}`;
}

function ActivityRow({ locale, row, last }: { locale: Locale; row: LedgerRow; last: boolean }) {
  const credit = row.amount >= 0;
  const key = `cx.ledger.${row.type}` as MessageKey;
  const label = t(locale, key) ?? row.type;
  return (
    <Row
      gap={12}
      style={{
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: color.subtle,
      }}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 10,
          backgroundColor: credit ? color.successSoft : color.subtle,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon
          name={credit ? 'plus' : iconFor(row.type)}
          size={16}
          tint={credit ? 'success' : 'ink'}
        />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T f="semibold" size={14}>
          {label}
        </T>
        <T size={12} tint="muted">
          {whenText(locale, row.at)}
        </T>
      </View>
      <T f="bold" size={14} tint={credit ? 'success' : 'ink'}>
        {signed(row.amount, locale)}
      </T>
    </Row>
  );
}

// App 11 · Wallet, switching to App 16 · Low balance when less than a day of milk is left
export default function WalletScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const { data, error: loadError, reload } = useAuthed(loadAll);
  const [all, setAll] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const perDay = data ? dailyCost(data.plans, data.products) : 0;
  const days = data ? daysOfMilk(data.home.balance, perDay) : null;
  const low = data !== null && perDay > 0 && data.home.balance < perDay;
  const rewards = data
    ? data.ledger.filter((row) => REWARD_TYPES.includes(row.type) && row.amount > 0)
    : [];
  const deposit = data
    ? data.ledger.filter((row) => row.type === 'DEPOSIT').reduce((sum, row) => sum + row.amount, 0)
    : 0;
  const rows = data ? (all ? data.ledger : data.ledger.slice(0, 4)) : [];
  const active = data ? data.plans.filter((plan) => plan.status === 'ACTIVE') : [];

  const toggleReminder = (on: boolean) => {
    if (!data) {
      return;
    }
    setBusy(true);
    setError('');
    const amount = on ? (data.home.autoTopUpAmount ?? DEFAULT_REMINDER) : null;
    void authed((token) => setAutoTopUp(token, on, amount))
      .then(reload)
      .catch((caught: unknown) => setError(fault(caught)))
      .finally(() => setBusy(false));
  };

  const download = () => {
    setError('');
    void authed(statementText)
      .then((csv) => saveText(csv, 'statement.csv', 'text/csv'))
      .catch((caught: unknown) => setError(fault(caught)));
  };

  return (
    <Shell
      locale={locale}
      bar={
        <View style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12 }}>
          <T f="heading" size={24}>
            {t(locale, 'cx.wallet.title')}
          </T>
        </View>
      }
      footer={<CustomerTabs locale={locale} active="wallet" />}
    >
      {low && data ? (
        <>
          <View
            style={{
              backgroundColor: '#FFF7ED',
              borderWidth: 1,
              borderColor: '#FED7AA',
              borderRadius: 16,
              padding: 16,
              gap: 10,
            }}
          >
            <Row gap={10}>
              <Icon name="wallet" size={22} tint="warning" />
              <T f="bold" size={16} style={{ color: '#7C2D12' }}>
                {t(locale, 'cx.low.title')}
              </T>
            </Row>
            <T size={14} lh={1.4} style={{ color: '#7C2D12' }}>
              {fill(locale, 'cx.low.body', { amount: rupees(data.home.balance, locale) })}
            </T>
            <Btn
              label={t(locale, 'cx.low.cta')}
              height={44}
              onPress={() => router.push('/topup')}
            />
          </View>
          {active.map((plan) => (
            <Card key={plan.id}>
              <Row>
                <Label>{`${t(locale, 'cx.home.tomorrow')} · ${slotLabel(locale, plan.slot)}`}</Label>
                <Spacer />
                <Badge label={t(locale, 'cx.low.hold')} tone="warning" />
              </Row>
              <T f="bold" size={18}>
                {qtyText(plan.qty, plan.unit, plan.product)}
              </T>
              <T size={13} tint="muted">
                {t(locale, 'cx.low.holdNote')}
              </T>
            </Card>
          ))}
          <Card gap={8}>
            <T f="bold" size={15}>
              {t(locale, 'cx.low.how')}
            </T>
            <T size={13}>{t(locale, 'cx.low.how1')}</T>
            <T size={13}>{t(locale, 'cx.low.how2')}</T>
            <T size={13}>{t(locale, 'cx.low.how3')}</T>
            <T size={12} tint="muted">
              {t(locale, 'cx.low.how4')}
            </T>
          </Card>
        </>
      ) : (
        <View style={{ backgroundColor: color.ink, borderRadius: 20, padding: 20, gap: 6 }}>
          <T size={13} tint="border">
            {t(locale, 'cx.wallet.available')}
          </T>
          <T f="display" size={34} tint="white">
            {data ? rupees(data.home.balance, locale) : '—'}
          </T>
          {days !== null ? (
            <T size={12} tint="border">
              {fill(locale, 'cx.home.daysOfMilk', { n: days })}
            </T>
          ) : null}
          <Row gap={10} style={{ marginTop: 6 }}>
            <Btn
              label={t(locale, 'app.topUp')}
              icon="plus"
              kind="white"
              height={44}
              full={false}
              style={{ flex: 1 }}
              onPress={() => router.push('/topup')}
            />
            <Btn
              label={t(locale, 'cx.wallet.statement')}
              icon="doc"
              kind="dark"
              height={44}
              full={false}
              style={{ flex: 1 }}
              onPress={download}
            />
          </Row>
        </View>
      )}

      {!low && data ? (
        <>
          <Card>
            <Row>
              <View style={{ flex: 1, gap: 2 }}>
                <T f="bold" size={15}>
                  {t(locale, 'cx.wallet.auto')}
                </T>
                <T size={12} tint="muted">
                  {data.home.autoTopUp
                    ? fill(locale, 'cx.wallet.autoOn', {
                        amount: rupees(data.home.autoTopUpAmount ?? DEFAULT_REMINDER, locale),
                      })
                    : t(locale, 'cx.wallet.autoOff')}
                </T>
              </View>
              <Toggle
                on={data.home.autoTopUp}
                onChange={(on) => (busy ? undefined : toggleReminder(on))}
                label={t(locale, 'cx.wallet.auto')}
              />
            </Row>
          </Card>
          <Row gap={10} align="stretch">
            <Card pad={14} gap={2} radius={14} style={{ flex: 1 }}>
              <T f="semibold" size={12} tint="muted">
                {t(locale, 'cx.wallet.rewards')}
              </T>
              <T f="bold" size={18} tint="purple">
                {rupees(
                  rewards.reduce((sum, row) => sum + row.amount, 0),
                  locale,
                )}
              </T>
              <T size={12} tint="muted">
                {fill(locale, 'cx.wallet.rewardsCount', { n: rewards.length })}
              </T>
            </Card>
            <Card pad={14} gap={2} radius={14} style={{ flex: 1 }}>
              <T f="semibold" size={12} tint="muted">
                {t(locale, 'cx.wallet.deposit')}
              </T>
              <T f="bold" size={18}>
                {rupees(deposit, locale)}
              </T>
              <T size={12} tint="muted">
                {deposit > 0 ? t(locale, 'cx.wallet.held') : t(locale, 'cx.wallet.noDeposit')}
              </T>
            </Card>
          </Row>
          <Row>
            <T f="bold" size={16}>
              {t(locale, 'cx.wallet.activity')}
            </T>
            <Spacer />
            {data.ledger.length > 4 ? (
              <LinkText
                label={all ? t(locale, 'cx.wallet.seeLess') : t(locale, 'cx.wallet.seeAll')}
                onPress={() => setAll(!all)}
              />
            ) : null}
          </Row>
          {rows.length > 0 ? (
            <View
              style={{
                backgroundColor: color.white,
                borderWidth: 1,
                borderColor: color.line,
                borderRadius: 14,
                overflow: 'hidden',
              }}
            >
              {rows.map((row, index) => (
                <ActivityRow
                  key={`${row.at}-${index}`}
                  locale={locale}
                  row={row}
                  last={index === rows.length - 1}
                />
              ))}
            </View>
          ) : (
            <T size={13} tint="muted">
              {t(locale, 'cx.wallet.noActivity')}
            </T>
          )}
        </>
      ) : null}

      {error.length > 0 || loadError.length > 0 ? (
        <T size={13} tint="danger">
          {error || loadError}
        </T>
      ) : null}
    </Shell>
  );
}
