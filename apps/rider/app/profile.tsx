import { t } from '@zk/i18n';
import { Avatar, Banner, Btn, Card, Grow, KeyValue, Row, Segmented, Txt, brand } from '@zk/mobile-ui';
import Constants from 'expo-constants';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { read } from '../src/api';
import { Page, SyncPill } from '../src/frame';
import { useLocale } from '../src/locale';
import { useRun } from '../src/run';
import { deviceId } from '../src/session';
import { deviceStore } from '../src/store';
import { money, monthLabel, say, weekdayLetter } from '../src/text';
import { stopTracking } from '../src/track';

type Profile = {
  name: string;
  phone: string;
  since: string;
  zones: string[];
  rating: number | null;
  week: { date: string; rate: number | null }[];
  delivered: number;
  missed: number;
  handed: number;
  device: { model: string | null; approved: boolean } | null;
};

const BAR = 72;

export default function ProfileScreen() {
  const { locale, toggle } = useLocale();
  const { waiting, signOut } = useRun();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    void deviceId(deviceStore())
      .then((id) => read(`/run/profile?device=${encodeURIComponent(id)}`))
      .then((value) => setProfile(value as Profile))
      .catch(() => setError(true));
  }, []);

  const leave = () => void stopTracking().then(signOut);
  const device = profile?.device;
  return (
    <Page
      tab="shift"
      back
      title={t(locale, 'run.profile.title')}
      right={<SyncPill />}
      footer={<Btn kind="dangerOutline" label={t(locale, 'run.profile.signOut')} onPress={leave} disabled={waiting > 0} />}
    >
      {profile ? (
        <>
          <Row>
            <Avatar name={profile.name} size={56} />
            <Grow>
              <Row gap={8}>
                <Txt v="h3">{profile.name}</Txt>
                {profile.rating === null ? null : <Txt v="strong">{`${profile.rating.toFixed(1)} ★`}</Txt>}
              </Row>
              <Txt v="small">{[say(locale, 'run.profile.since', { date: monthLabel(locale, profile.since) }), ...profile.zones].join(' · ')}</Txt>
            </Grow>
          </Row>
          <Card style={{ gap: 12 }}>
            <Txt v="strong">{t(locale, 'run.profile.week')}</Txt>
            <Week week={profile.week} />
            <Txt v="caption">{t(locale, 'run.profile.byDay')}</Txt>
          </Card>
          <Card style={{ gap: 12 }}>
            <KeyValue label={t(locale, 'run.profile.weekDone')} value={String(profile.delivered)} />
            <KeyValue label={t(locale, 'run.missed')} value={String(profile.missed)} />
            <KeyValue label={t(locale, 'run.profile.handed')} value={money(locale, profile.handed)} />
          </Card>
        </>
      ) : null}
      {error ? <Banner tone="warning" text={t(locale, 'run.needsSignal')} /> : null}
      <Card style={{ gap: 12 }}>
        <Segmented<'en' | 'ur'>
          label={t(locale, 'run.profile.language')}
          options={[
            { value: 'en', label: 'English' },
            { value: 'ur', label: 'اردو' },
          ]}
          value={locale}
          onChange={(next) => (next === locale ? undefined : toggle())}
        />
        {device ? (
          <KeyValue label={t(locale, 'run.profile.device')} value={`${device.model ?? t(locale, 'run.profile.unknown')} · ${t(locale, device.approved ? 'run.profile.approved' : 'run.profile.notApproved')}`} />
        ) : null}
        <KeyValue label={t(locale, 'run.profile.version')} value={Constants.expoConfig?.version ?? ''} />
      </Card>
      {waiting > 0 ? <Banner tone="warning" text={say(locale, 'run.profile.waiting', { count: waiting })} /> : null}
    </Page>
  );
}

function Week({ week }: { week: Profile['week'] }) {
  const { locale } = useLocale();
  return (
    <Row gap={8} style={{ alignItems: 'flex-end' }}>
      {week.map((day) => (
        <View key={day.date} accessible accessibilityLabel={`${day.date} ${day.rate === null ? '' : `${day.rate}%`}`} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
          <Txt v="caption" style={{ fontSize: 10, lineHeight: 14 }}>{day.rate === null ? ' ' : String(day.rate)}</Txt>
          <View style={{ height: BAR, width: '100%', maxWidth: 28, justifyContent: 'flex-end' }}>
            <View style={{ height: Math.max(4, ((day.rate ?? 0) / 100) * BAR), borderRadius: 6, backgroundColor: day.rate === null ? '#E2E9E5' : brand }} />
          </View>
          <Txt v="caption">{weekdayLetter(locale, day.date)}</Txt>
        </View>
      ))}
    </Row>
  );
}
