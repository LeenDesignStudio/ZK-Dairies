import { Card, Empty, Grow, IconTile, Link, Row, Txt, brand, type Icon, type Tone } from '@zk/mobile-ui';
import { Bell, CirclePause, FileText, Gift, PackageCheck, ShoppingBag, TriangleAlert, WalletMinimal } from 'lucide-react-native';
import { View } from 'react-native';
import { loadNotes, readNotes, type Note } from '../src/client';
import { Screen, useAct, useGo, useLoad, useWords } from '../src/ui';
import { clock, relativeDay } from '../src/words';

const LOOKS: Record<string, { icon: Icon; tone: Tone; href: string }> = {
  DELIVERY: { icon: PackageCheck, tone: 'success', href: '/track' },
  ORDER: { icon: ShoppingBag, tone: 'brand', href: '/orders' },
  WALLET: { icon: WalletMinimal, tone: 'brand', href: '/transactions' },
  PAYMENT: { icon: FileText, tone: 'neutral', href: '/bills' },
  LOW_BALANCE: { icon: TriangleAlert, tone: 'warning', href: '/top-up' },
  REMINDER: { icon: CirclePause, tone: 'neutral', href: '/plans' },
  REFERRAL: { icon: Gift, tone: 'brand', href: '/refer' },
};

export default function NotificationsScreen() {
  const { locale, w } = useWords();
  const go = useGo();
  const { data, error, offline, put } = useLoad('notes', loadNotes);
  const { act } = useAct();
  const read = (id?: string) =>
    act(async () => {
      await readNotes(id);
      put((data ?? []).map((note) => (!id || note.id === id ? { ...note, read: true } : note)));
    });
  const look = (note: Note) => LOOKS[note.event] ?? { icon: Bell, tone: 'neutral' as Tone, href: '' };
  return (
    <Screen
      tab="home"
      title={w('cust.notes.title')}
      right={data?.some((note) => !note.read) ? <Link label={w('cust.notes.readAll')} onPress={() => read()} /> : null}
      error={error}
      loading={!data}
      offline={offline}
    >
      {data?.length === 0 ? <Empty icon={Bell} title={w('cust.notes.empty')} detail={w('cust.notes.emptyLead')} /> : null}
      {data?.map((note) => (
        <Card
          key={note.id}
          label={note.title}
          onPress={() => {
            if (!note.read) {
              read(note.id);
            }
            if (look(note).href) {
              go(look(note).href);
            }
          }}
        >
          <Row style={{ alignItems: 'flex-start' }}>
            <IconTile icon={look(note).icon} tone={look(note).tone} />
            <Grow>
              <Row>
                <Grow>
                  <Txt v="strong">{note.title}</Txt>
                </Grow>
                {note.read ? null : <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: brand }} />}
              </Row>
              <Txt v="small">{note.body}</Txt>
              <Txt v="caption">{`${relativeDay(locale, note.at)}, ${clock(locale, new Date(note.at))}`}</Txt>
            </Grow>
          </Row>
        </Card>
      ))}
    </Screen>
  );
}
