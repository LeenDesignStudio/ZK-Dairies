import { Avatar, Banner, Btn, Card, Grow, Link, Row, Rule, Txt, danger, ink, muted, type Icon } from '@zk/mobile-ui';
import { formatRupees } from '@zk/shared';
import { useRouter } from 'expo-router';
import { Bell, ChevronRight, CircleCheck, Download, FileText, Gift, Headphones, KeyRound, LogOut, MapPin, ShoppingBag, Trash2, Users } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { askExport, loadAddresses, loadProfile, loadReferral, saveProfile } from '../src/client';
import { LanguageChoice } from '../src/language';
import { nicePhone } from '../src/phone';
import { disablePush } from '../src/push';
import { clearSession } from '../src/session';
import { deviceStore } from '../src/store';
import { Fault, Screen, Section, useAct, useGo, useLoad, useWords } from '../src/ui';

async function loadAll() {
  const [profile, addresses, referral] = await Promise.all([loadProfile(), loadAddresses(), loadReferral().catch(() => null)]);
  return { profile, addresses, reward: referral?.reward ?? 0 };
}

export default function AccountScreen() {
  const { w } = useWords();
  const go = useGo();
  const router = useRouter();
  const { data, error, offline } = useLoad('account', loadAll);
  const { busy, error: failed, act } = useAct();
  const [asked, setAsked] = useState(false);
  const places = (data?.addresses ?? []).map((row) => `${row.label} · ${row.zone}`).join(', ');
  return (
    <Screen tab="account" top title={w('cust.account.title')} error={error} loading={!data} offline={offline}>
      {data ? (
        <>
          <Card>
            <Row>
              <Avatar name={data.profile.name} size={52} uri={data.profile.photoUrl} />
              <Grow>
                <Txt v="h3">{data.profile.name}</Txt>
                <Txt v="small">{nicePhone(data.profile.phone)}</Txt>
              </Grow>
              <Link label={w('cust.common.edit')} onPress={() => go('/profile')} />
            </Row>
          </Card>
          <Card style={{ gap: 0, paddingVertical: 4 }}>
            <Line icon={MapPin} title={w('cust.account.addresses')} detail={places} onPress={() => go('/addresses')} />
            <Line icon={Users} title={w('cust.account.family')} detail={w('cust.account.familyLead')} onPress={() => go('/family')} />
            <Line icon={Bell} title={w('cust.account.notes')} detail={w('cust.account.notesLead')} onPress={() => go('/notification-settings')} />
            <Line icon={Gift} title={w('cust.account.invite')} detail={data.reward > 0 ? w('cust.account.inviteLead', { amount: formatRupees(data.reward) }) : undefined} onPress={() => go('/refer')} />
            <Line icon={ShoppingBag} title={w('cust.order.mine')} onPress={() => go('/orders')} />
            <Line icon={FileText} title={w('cust.account.bills')} onPress={() => go('/bills')} />
            <Line icon={KeyRound} title={w('cust.pin.row')} detail={w('cust.pin.rowLead')} onPress={() => go('/pin')} />
            <Line icon={Headphones} title={w('cust.account.help')} onPress={() => go('/help')} last />
          </Card>
          <LanguageChoice label={w('cust.account.language')} onChange={(next) => act(() => saveProfile({ language: next === 'ur' ? 'UR' : 'EN' }))} />
          <Section>{w('cust.account.privacy')}</Section>
          <Card style={{ gap: 0, paddingVertical: 4 }}>
            <Line
              icon={Download}
              title={w('cust.account.export')}
              onPress={() =>
                busy
                  ? undefined
                  : act(async () => {
                      await askExport();
                      setAsked(true);
                    })
              }
            />
            <Line icon={Trash2} title={w('cust.account.delete')} color={danger} onPress={() => go('/delete-account')} last />
          </Card>
          {asked ? <Banner icon={CircleCheck} tone="success" text={w('cust.account.exportSent')} /> : null}
          <Fault text={failed} />
          <Btn
            kind="secondary"
            icon={LogOut}
            label={w('cust.account.logout')}
            onPress={() =>
              act(async () => {
                await disablePush();
                await clearSession(deviceStore());
                if (router.canDismiss()) {
                  router.dismissAll();
                }
                router.replace('/');
              })
            }
          />
        </>
      ) : null}
    </Screen>
  );
}

function Line({ icon: Glyph, title, detail, onPress, color = ink, last }: { icon: Icon; title: string; detail?: string; onPress: () => void; color?: string; last?: boolean }) {
  const { locale } = useWords();
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8 }}>
        <Glyph size={20} color={color} strokeWidth={2} />
        <Grow>
          <Txt v="label" color={color}>{title}</Txt>
          {detail ? <Txt v="caption" lines={1}>{detail}</Txt> : null}
        </Grow>
        <View style={{ transform: [{ scaleX: locale === 'ur' ? -1 : 1 }] }}>
          <ChevronRight size={18} color={muted} />
        </View>
      </Pressable>
      {last ? null : <Rule />}
    </>
  );
}
