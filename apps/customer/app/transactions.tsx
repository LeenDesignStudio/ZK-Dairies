import { Btn, Empty, Rule, Segmented, Txt } from '@zk/mobile-ui';
import { WalletMinimal } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { loadMovements, type Movement } from '../src/client';
import { MovementRow } from '../src/movement';
import { Fault, Screen, useAct, useLoad, useWords } from '../src/ui';
import { relativeDay } from '../src/words';

type Kind = 'all' | 'credit' | 'debit';

export default function TransactionsScreen() {
  const { w } = useWords();
  const [kind, setKind] = useState<Kind>('all');
  return (
    <History
      key={kind}
      kind={kind}
      choice={
        <Segmented
          options={[
            { value: 'all', label: w('cust.common.all') },
            { value: 'credit', label: w('cust.tx.credits') },
            { value: 'debit', label: w('cust.tx.debits') },
          ]}
          value={kind}
          onChange={setKind}
        />
      }
    />
  );
}

function History({ kind, choice }: { kind: Kind; choice: React.ReactNode }) {
  const { locale, w } = useWords();
  const { data, error, offline, put } = useLoad(`tx-${kind}`, () => loadMovements(kind));
  const { busy, error: failed, act } = useAct();
  const days: { day: string; rows: Movement[] }[] = [];
  for (const row of data?.items ?? []) {
    const day = relativeDay(locale, row.at);
    const last = days.at(-1);
    if (last?.day === day) {
      last.rows.push(row);
    } else {
      days.push({ day, rows: [row] });
    }
  }
  const next = data?.next ?? null;
  return (
    <Screen tab="wallet" title={w('cust.tx.title')} error={error} offline={offline}>
      {choice}
      {data?.items.length === 0 ? <Empty icon={WalletMinimal} title={w('cust.wallet.empty')} /> : null}
      {days.map((group) => (
        <View key={group.day}>
          <Txt v="eyebrow">{group.day}</Txt>
          {group.rows.map((row, index) => (
            <View key={row.id}>
              {index > 0 ? <Rule /> : null}
              <MovementRow row={row} />
            </View>
          ))}
        </View>
      ))}
      <Fault text={failed} />
      {next && data && !offline ? (
        <Btn
          kind="secondary"
          label={w('cust.common.showMore')}
          disabled={busy}
          onPress={() =>
            act(async () => {
              const more = await loadMovements(kind, next);
              put({ items: [...data.items, ...more.items], next: more.next });
            })
          }
        />
      ) : null}
    </Screen>
  );
}
