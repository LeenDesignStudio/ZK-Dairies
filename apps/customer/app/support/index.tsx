import { Badge, Btn, Card, Empty, Grow, Link, Row, Txt } from '@zk/mobile-ui';
import { Headphones, Plus } from 'lucide-react-native';
import { loadTickets, type Ticket } from '../../src/client';
import { aboutKey, ticketLook, ticketNumber } from '../../src/tickets';
import { Screen, useGo, useLoad, useWords } from '../../src/ui';
import { clock, relativeDay } from '../../src/words';

export default function SupportScreen() {
  const { locale, w } = useWords();
  const go = useGo();
  const { data, error, offline } = useLoad('tickets', loadTickets);
  const when = (at: string) => `${relativeDay(locale, at)}, ${clock(locale, new Date(at))}`;
  const last = (row: Ticket) => {
    if (!ticketLook(row.status).open) {
      return w('cust.support.closedOn', { date: relativeDay(locale, row.updatedAt) });
    }
    return row.lastBy ? w('cust.support.replied', { name: row.lastBy, time: when(row.updatedAt) }) : w('cust.support.youWrote', { time: when(row.updatedAt) });
  };
  return (
    <Screen tab="account" title={w('cust.support.title')} right={<Link label={w('cust.help.title')} onPress={() => go('/help')} />} error={error} loading={!data} offline={offline}>
      <Btn kind="soft" icon={Plus} label={w('cust.support.new')} disabled={offline !== null} onPress={() => go('/support/new')} />
      {data?.length === 0 ? <Empty icon={Headphones} title={w('cust.support.empty')} detail={w('cust.support.emptyLead')} /> : null}
      {data?.map((row) => {
        const look = ticketLook(row.status);
        return (
          <Card key={row.id} label={ticketNumber(row.number)} onPress={() => go(`/support/${row.id}`)}>
            <Row>
              <Grow>
                <Txt v="small">{`#${ticketNumber(row.number)}`}</Txt>
              </Grow>
              <Badge tone={look.tone} label={w(look.label)} />
            </Row>
            <Txt v="strong">{`${w(aboutKey(row.category))} · ${relativeDay(locale, row.at)}`}</Txt>
            <Txt v="caption">{last(row)}</Txt>
          </Card>
        );
      })}
    </Screen>
  );
}
