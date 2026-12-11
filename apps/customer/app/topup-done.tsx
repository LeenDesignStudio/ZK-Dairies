import { t } from '@zk/i18n';
import { Btn, Card, color, Icon, Row, Spacer, T } from '@zk/mobile-ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { authed, loadPlans, loadProducts, statementText } from '../src/client';
import { useLocale } from '../src/locale';
import { saveText } from '../src/save';
import { dailyCost, daysOfMilk, fill, methodName, rupees } from '../src/ui';

// App 14 · Top-up successful
export default function TopUpDoneScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const params = useLocalSearchParams<{ amount?: string; balance?: string; method?: string }>();
  const amount = Number(params.amount ?? 0);
  const balance = Number(params.balance ?? 0);
  const method = methodName(locale, params.method ?? 'card');
  const [days, setDays] = useState<number | null>(null);
  const [at] = useState(() => new Date());

  useEffect(() => {
    let live = true;
    void authed((token) => Promise.all([loadPlans(token), loadProducts()]))
      .then(([plans, products]) => {
        if (live) {
          setDays(daysOfMilk(balance, dailyCost(plans, products)));
        }
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [balance]);

  const when = new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Karachi',
  }).format(at);

  return (
    <View style={{ flex: 1, backgroundColor: color.white }}>
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          alignItems: 'center',
          paddingHorizontal: 24,
          paddingTop: 24,
          paddingBottom: 32,
        }}
      >
        <View style={{ flex: 1, width: '100%', maxWidth: 480, gap: 18, alignItems: 'center' }}>
          <Spacer />
          <View
            style={{
              width: 88,
              height: 88,
              borderRadius: 44,
              backgroundColor: color.success,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="check" size={40} tint="white" />
          </View>
          <T f="heading" size={26} center>
            {fill(locale, 'cx.topDone.title', { amount: rupees(amount, locale) })}
          </T>
          <T size={15} tint="muted" lh={1.4} center>
            {days !== null
              ? fill(locale, 'cx.topDone.bodyDays', {
                  method,
                  balance: rupees(balance, locale),
                  n: days,
                })
              : fill(locale, 'cx.topDone.body', { method, balance: rupees(balance, locale) })}
          </T>
          <Card style={{ width: '100%' }}>
            <Row>
              <T size={14} tint="muted">
                {t(locale, 'cx.approve.method')}
              </T>
              <Spacer />
              <T f="semibold" size={14}>
                {method}
              </T>
            </Row>
            <Row>
              <T size={14} tint="muted">
                {t(locale, 'cx.topDone.date')}
              </T>
              <Spacer />
              <T f="semibold" size={14}>
                {when}
              </T>
            </Row>
            <Row>
              <T size={14} tint="muted">
                {t(locale, 'cx.topDone.newBalance')}
              </T>
              <Spacer />
              <T f="semibold" size={14} tint="success">
                {rupees(balance, locale)}
              </T>
            </Row>
          </Card>
          <Spacer />
          <Btn label={t(locale, 'cx.topDone.done')} onPress={() => router.replace('/wallet')} />
          <Btn
            label={t(locale, 'cx.topDone.receipt')}
            icon="doc"
            kind="ghost"
            height={44}
            onPress={() =>
              void authed(statementText).then((csv) => saveText(csv, 'statement.csv', 'text/csv'))
            }
          />
        </View>
      </ScrollView>
    </View>
  );
}
