import { t } from '@zk/i18n';
import { Btn, Card, color, Input, Notice, Row, Segmented, Shell, T } from '@zk/mobile-ui';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocale } from '../src/locale';
import { act, errorText, fill, RiderTabs, rupees, today, toPaisa, useRun } from '../src/rider';

type Kind = 'invoice' | 'wallet';

// Rider 08 · Cash
export default function CashScreen() {
  const { locale } = useLocale();
  const { data, error: loadError, reload } = useRun();
  const [customerId, setCustomerId] = useState('');
  const [kind, setKind] = useState<Kind>('invoice');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const customers = new Map<string, { name: string; position: number }>();
  for (const stop of data?.routes.flatMap((route) => route.stops) ?? []) {
    if (!customers.has(stop.customerId)) {
      customers.set(stop.customerId, { name: stop.name, position: stop.position });
    }
  }
  const onHand = data ? Math.max(0, data.home.collected - data.home.handed) : 0;
  const paisa = toPaisa(amount);
  const ready = customerId.length > 0 && paisa !== null && paisa > 0;

  const record = () => {
    if (!ready || paisa === null) {
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    const path = kind === 'invoice' ? '/run/cash' : '/run/topup';
    void act(path, {
      customerId,
      amount: paisa,
      key: `cash-${customerId}-${Date.now().toString(36)}`,
    })
      .then((result) => {
        setNotice(result === 'queued' ? t(locale, 'rd.queued') : t(locale, 'rd.cash.saved'));
        setAmount('');
        setCustomerId('');
        reload();
      })
      .catch((caught: unknown) => setError(errorText(locale, caught)))
      .finally(() => setBusy(false));
  };

  return (
    <Shell
      locale={locale}
      gap={12}
      bar={
        <View style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12, gap: 2 }}>
          <T size={12} tint="muted">
            {today(locale)}
          </T>
          <T f="heading" size={24}>
            {t(locale, 'rd.cash.title')}
          </T>
        </View>
      }
      footer={<RiderTabs locale={locale} active="cash" />}
    >
      <View style={{ backgroundColor: color.ink, borderRadius: 18, padding: 18, gap: 4 }}>
        <T size={13} tint="border">
          {t(locale, 'rd.cash.onHand')}
        </T>
        <T f="display" size={32} tint="white">
          {rupees(onHand, locale)}
        </T>
        <T size={12} tint="border">
          {fill(locale, 'rd.cash.collected', {
            amount: rupees(data?.home.collected ?? 0, locale),
            handed: rupees(data?.home.handed ?? 0, locale),
          })}
        </T>
      </View>

      <Card>
        <T f="bold" size={15}>
          {t(locale, 'rd.cash.record')}
        </T>
        <T f="semibold" size={12} tint="label">
          {t(locale, 'rd.cash.customer')}
        </T>
        {customers.size === 0 ? (
          <T size={13} tint="muted">
            {t(locale, 'rider.noRoute')}
          </T>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {[...customers.entries()].map(([id, customer]) => {
              const on = id === customerId;
              return (
                <Pressable
                  key={id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  onPress={() => setCustomerId(on ? '' : id)}
                  style={{
                    borderRadius: 99,
                    borderWidth: 1,
                    borderColor: on ? color.brand : color.border,
                    backgroundColor: on ? color.soft : color.white,
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                  }}
                >
                  <T f={on ? 'semibold' : 'regular'} size={13} tint={on ? 'dark' : 'ink'}>
                    {`${customer.position} · ${customer.name}`}
                  </T>
                </Pressable>
              );
            })}
          </View>
        )}
        <T f="semibold" size={12} tint="label">
          {t(locale, 'rd.cash.kind')}
        </T>
        <Segmented
          value={kind}
          onChange={setKind}
          options={[
            { value: 'invoice', label: t(locale, 'rd.cash.invoice') },
            { value: 'wallet', label: t(locale, 'rd.cash.wallet') },
          ]}
        />
        <Input
          label={t(locale, 'rd.cash.amount')}
          value={amount}
          onChangeText={setAmount}
          keyboard="decimal-pad"
        />
        <Btn
          label={
            ready && paisa !== null
              ? fill(locale, 'rd.cash.save', { amount: rupees(paisa, locale) })
              : t(locale, 'rd.cash.record')
          }
          kind={kind === 'wallet' ? 'success' : 'primary'}
          disabled={busy || !ready}
          onPress={record}
        />
      </Card>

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
      <Row>
        <T size={12} tint="muted">
          {t(locale, 'rd.cash.receiptNote')}
        </T>
      </Row>
    </Shell>
  );
}
