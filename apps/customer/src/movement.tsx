import type { MessageKey } from '@zk/i18n';
import { Grow, IconTile, Row, Txt, success, type Icon, type Tone } from '@zk/mobile-ui';
import { formatRupees } from '@zk/shared';
import { Check, Gift, Package, RotateCcw, Scale, WalletMinimal, X } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import type { Movement } from './client';
import { useGo, useWords } from './ui';
import { stamp } from './words';

const KINDS: Record<string, { label: MessageKey; icon: Icon }> = {
  TOPUP: { label: 'cust.tx.topup', icon: WalletMinimal },
  DELIVERY_CHARGE: { label: 'cust.tx.delivered', icon: Check },
  ORDER_CHARGE: { label: 'cust.tx.addon', icon: Package },
  CREDIT: { label: 'cust.tx.credit', icon: X },
  REFUND: { label: 'cust.tx.refund', icon: RotateCcw },
  PROMO: { label: 'cust.tx.promo', icon: Gift },
  REFERRAL: { label: 'cust.tx.referral', icon: Gift },
  CASHBACK: { label: 'cust.tx.cashback', icon: Gift },
  LOYALTY: { label: 'cust.tx.loyalty', icon: Gift },
  DEPOSIT: { label: 'cust.tx.deposit', icon: Package },
  ADJUSTMENT: { label: 'cust.tx.adjustment', icon: Scale },
  REVERSAL: { label: 'cust.tx.reversal', icon: RotateCcw },
};

const GATEWAYS: Record<string, MessageKey> = {
  jazzcash: 'cust.topup.jazzcash',
  easypaisa: 'cust.topup.easypaisa',
  card: 'cust.topup.card',
  bank: 'cust.topup.bank',
  cash: 'cust.topup.cash',
};

export function useGateway(): (gateway: string) => string {
  const { w } = useWords();
  return (gateway) => {
    const key = GATEWAYS[gateway];
    return key ? w(key) : gateway;
  };
}

/** One line of wallet history. A top-up opens its receipt. */
export function MovementRow({ row }: { row: Movement }) {
  const { locale, w } = useWords();
  const go = useGo();
  const gateway = useGateway();
  const kind = KINDS[row.type] ?? { label: 'cust.tx.adjustment' as const, icon: Scale };
  const inward = row.amount > 0;
  const tone: Tone = inward ? 'success' : 'neutral';
  const detail = row.type === 'TOPUP' ? gateway(row.detail) : row.qty ? `${row.qty} × ${row.detail}` : row.detail;
  const title = [w(kind.label), detail].filter(Boolean).join(' · ');
  const line = (
    <Row style={{ paddingVertical: 10 }}>
      <IconTile icon={kind.icon} tone={tone} size={38} round />
      <Grow>
        <Txt v="label" lines={1}>{title}</Txt>
        <Txt v="caption">{stamp(locale, row.at)}</Txt>
      </Grow>
      <View style={{ direction: 'ltr' }}>
        <Txt v="strong" color={inward ? success : undefined}>{`${inward ? '+' : '−'} ${formatRupees(Math.abs(row.amount)).replace(/^PKR\s/, '')}`}</Txt>
      </View>
    </Row>
  );
  return row.topUpId ? (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={() => go(`/receipt/${row.topUpId}`)}>
      {line}
    </Pressable>
  ) : (
    line
  );
}
