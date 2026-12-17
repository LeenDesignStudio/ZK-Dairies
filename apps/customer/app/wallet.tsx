import { Badge, Banner, Btn, Card, Grow, IconTile, Link, Row, Rule, Txt, dark, font, muted, white } from '@zk/mobile-ui';
import { formatRupees } from '@zk/shared';
import { ChevronRight, RefreshCw, TriangleAlert, WalletMinimal } from 'lucide-react-native';
import { Text, View } from 'react-native';
import { loadHome, loadMovements, loadPlans, loadWallet } from '../src/client';
import { MovementRow } from '../src/movement';
import { Screen, Section, useGo, useLoad, useWords } from '../src/ui';
import { cutoffText, slotText } from '../src/words';

async function loadAll() {
  const [wallet, history, home, plans] = await Promise.all([loadWallet(), loadMovements('all'), loadHome(), loadPlans()]);
  return { wallet, recent: history.items.slice(0, 4), cutoff: home.cutoff, held: plans.filter((plan) => plan.onHold) };
}

export default function WalletScreen() {
  const { locale, w } = useWords();
  const go = useGo();
  const { data, error, offline } = useLoad('wallet', loadAll);
  if (!data) {
    return <Screen tab="wallet" top title={w('cust.wallet.title')} error={error} loading>{null}</Screen>;
  }
  const { wallet } = data;
  const off = offline !== null;
  const alert = formatRupees(wallet.alertBelow);

  if (wallet.onHold) {
    return (
      <Screen tab="wallet" top title={w('cust.wallet.title')} offline={offline}>
        <Banner icon={TriangleAlert} tone="danger" title={w('cust.low.title')} text={w('cust.low.body', { balance: formatRupees(wallet.balance) })} />
        <Btn label={w('cust.low.action')} disabled={off} onPress={() => go('/top-up')} />
        {data.held.map((plan) => (
          <Card key={plan.id}>
            <Row>
              <Grow>
                <Section>{`${w('cust.home.tomorrow')} · ${slotText(locale, plan.slot)}`}</Section>
              </Grow>
              <Badge tone="warning" label={w('cust.plan.onHold')} />
            </Row>
            <Txt v="h3">{`${plan.qty} × ${plan.unit} ${plan.product}`}</Txt>
            <Txt v="small">{w('cust.low.hold', { time: cutoffText(locale, data.cutoff.time) })}</Txt>
          </Card>
        ))}
        <Card>
          <Txt v="strong">{w('cust.low.how')}</Txt>
          <Txt v="small">{w('cust.low.step1', { alert })}</Txt>
          <Txt v="small">{w('cust.low.step2')}</Txt>
          <Txt v="small">{w('cust.low.step3')}</Txt>
        </Card>
        <Btn kind="secondary" label={w('cust.tx.title')} onPress={() => go('/transactions')} />
      </Screen>
    );
  }

  return (
    <Screen tab="wallet" top title={w('cust.wallet.title')} offline={offline}>
      <View style={{ borderRadius: 18, padding: 18, gap: 8, backgroundColor: dark }}>
        <Txt v="small" color="#C5DDCF">{w('cust.wallet.available')}</Txt>
        <Text style={{ fontFamily: font.display, fontSize: 32, color: white, textAlign: locale === 'ur' ? 'right' : 'left' }}>{formatRupees(wallet.balance)}</Text>
        <Txt v="small" color="#C5DDCF">{wallet.minBalance > 0 ? w('cust.wallet.limits', { minimum: formatRupees(wallet.minBalance), alert }) : w('cust.wallet.alertOnly', { alert })}</Txt>
        <Row>
          <Btn grow kind="secondary" label={w('cust.wallet.topUp')} disabled={off} onPress={() => go('/top-up')} />
          <Btn grow kind="soft" label={w('cust.wallet.statement')} onPress={() => go('/bills')} />
        </Row>
      </View>
      <Card label={w('cust.wallet.auto')} onPress={() => go('/auto-top-up')}>
        <Row>
          <IconTile icon={RefreshCw} tone="brand" />
          <Grow>
            <Txt v="strong">{w('cust.wallet.auto')}</Txt>
            <Txt v="small">
              {wallet.autoTopUp && wallet.autoTopUpAmount
                ? w('cust.wallet.autoOn', { amount: formatRupees(wallet.autoTopUpAmount), below: formatRupees(wallet.autoTopUpBelow ?? wallet.alertBelow) })
                : w('cust.wallet.autoOff')}
            </Txt>
          </Grow>
          <View style={{ transform: [{ scaleX: locale === 'ur' ? -1 : 1 }] }}>
            <ChevronRight size={18} color={muted} />
          </View>
        </Row>
      </Card>
      <Row style={{ alignItems: 'stretch' }}>
        <Card style={{ flex: 1 }} label={w('cust.wallet.rewards')} onPress={() => go('/refer')}>
          <Txt v="small">{w('cust.wallet.rewards')}</Txt>
          <Txt v="h3">{formatRupees(wallet.rewards)}</Txt>
          <Txt v="caption">{w('cust.wallet.referrals', { count: wallet.friends })}</Txt>
        </Card>
        <Card style={{ flex: 1 }}>
          <Txt v="small">{w('cust.wallet.deposit')}</Txt>
          <Txt v="h3">{formatRupees(wallet.deposit)}</Txt>
          <Txt v="caption">{w(wallet.deposit > 0 ? 'cust.wallet.held' : 'cust.wallet.notHeld')}</Txt>
        </Card>
      </Row>
      <Card style={{ gap: 0 }}>
        <Row>
          <Grow>
            <Txt v="strong">{w('cust.wallet.activity')}</Txt>
          </Grow>
          {data.recent.length > 0 ? <Link label={w('cust.wallet.seeAll')} onPress={() => go('/transactions')} /> : null}
        </Row>
        {data.recent.length === 0 ? (
          <Row style={{ paddingVertical: 16 }}>
            <WalletMinimal size={18} color={muted} />
            <Txt v="small">{w('cust.wallet.empty')}</Txt>
          </Row>
        ) : null}
        {data.recent.map((row, index) => (
          <View key={row.id}>
            {index > 0 ? <Rule /> : null}
            <MovementRow row={row} />
          </View>
        ))}
      </Card>
    </Screen>
  );
}
