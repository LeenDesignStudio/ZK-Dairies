import { Badge, Btn, Card, Grow, Link, Row, Txt } from '@zk/mobile-ui';
import { Plus } from 'lucide-react-native';
import { loadAddresses, type Address } from '../src/client';
import { Screen, useGo, useLoad, useWords } from '../src/ui';

export default function AddressesScreen() {
  const { w } = useWords();
  const go = useGo();
  const { data, error, offline } = useLoad('addresses', loadAddresses);
  const plans = (row: Address) => (row.plans === 0 ? w('cust.address.noPlans') : row.plans === 1 ? w('cust.address.plan') : w('cust.address.plans', { count: row.plans }));
  return (
    <Screen tab="account" title={w('cust.address.listTitle')} error={error} loading={!data} offline={offline}>
      {data?.map((row) => (
        <Card key={row.id}>
          <Row gap={8}>
            <Grow>
              <Row gap={8}>
                <Txt v="strong">{row.label}</Txt>
                {row.isDefault ? <Badge tone="success" label={w('cust.address.default')} /> : null}
                {row.paused ? <Badge tone="warning" label={w('cust.status.paused')} /> : null}
              </Row>
            </Grow>
            {offline ? null : <Link label={w('cust.common.edit')} onPress={() => go(`/address?id=${row.id}`)} />}
          </Row>
          <Txt v="body">{row.text}</Txt>
          <Txt v="small">{[row.instructions, plans(row)].filter(Boolean).join(' · ')}</Txt>
        </Card>
      ))}
      <Btn kind="soft" icon={Plus} label={w('cust.address.add')} disabled={offline !== null} onPress={() => go('/address')} />
    </Screen>
  );
}
