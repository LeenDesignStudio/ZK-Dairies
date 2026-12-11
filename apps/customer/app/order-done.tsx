import { t } from '@zk/i18n';
import { Btn, Card, color, Icon, Row, Shell, Spacer, T } from '@zk/mobile-ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';
import { shiftIso, todayIso } from '../src/days';
import { useLocale } from '../src/locale';
import { dayLabel } from '../src/pieces';
import { fill, rupees } from '../src/ui';

function param(value: string | string[] | undefined): string {
  return typeof value === 'string' ? value : '';
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <Row>
      <T size={14} tint="muted">
        {label}
      </T>
      <Spacer />
      <T f="semibold" size={14}>
        {value}
      </T>
    </Row>
  );
}

// App 10 · Order confirmed
export default function OrderDoneScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const params = useLocalSearchParams<{ id?: string; total?: string; before?: string; date?: string; items?: string }>();
  const total = Number(param(params.total)) || 0;
  const before = Number(param(params.before)) || 0;
  const date = param(params.date) || shiftIso(todayIso(), 1);
  const id = param(params.id);
  const isTomorrow = date === shiftIso(todayIso(), 1);

  return (
    <Shell locale={locale} tone="white" padX={24} gap={18}>
      <Spacer />
      <View style={{ alignItems: 'center' }}>
        <View style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: color.success, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="check" size={40} tint="white" />
        </View>
      </View>
      <T f="heading" size={26} center>
        {fill(locale, 'cx.order.title', { day: isTomorrow ? t(locale, 'cx.order.tomorrowWord') : dayLabel(locale, date) })}
      </T>
      <T size={15} tint="muted" lh={1.4} center>
        {fill(locale, 'cx.order.lead', { items: param(params.items), date: dayLabel(locale, date), amount: rupees(total, locale) })}
      </T>
      <Card>
        <DetailRow label={t(locale, 'cx.order.order')} value={`#${id.slice(-6).toUpperCase()}`} />
        <DetailRow label={t(locale, 'cx.order.balance')} value={`${rupees(before, locale)} → ${rupees(before - total, locale)}`} />
        <DetailRow label={t(locale, 'cx.order.cancelBefore')} value={t(locale, 'cx.order.cancelTime')} />
      </Card>
      <Spacer />
      <Btn label={t(locale, 'cx.order.home')} onPress={() => router.replace('/home')} />
      <Btn label={t(locale, 'cx.order.view')} kind="ghost" height={44} onPress={() => router.replace('/wallet')} />
    </Shell>
  );
}
