import { t, type MessageKey } from '@zk/i18n';
import { Banner, Btn, Input, RadioCard } from '@zk/mobile-ui';
import { Phone } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { ApiError } from '../src/api';
import { Page, SyncPill } from '../src/frame';
import { useLocale } from '../src/locale';
import { useRun } from '../src/run';

const CATEGORIES = ['VEHICLE', 'ACCIDENT', 'SHORT_STOCK', 'UNSAFE_AREA', 'OTHER'] as const;
type Category = (typeof CATEGORIES)[number];

type Note = { tone: 'success' | 'warning' | 'danger'; key: MessageKey } | { tone: 'danger'; text: string };

export default function ReportScreen() {
  const { locale } = useLocale();
  const { act } = useRun();
  const [category, setCategory] = useState<Category>('VEHICLE');
  const [details, setDetails] = useState('');
  const [note, setNote] = useState<Note | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (kind: 'ISSUE' | 'EMERGENCY') => {
    const title = t(locale, `run.report.${category}`);
    const body = details.trim().length > 0 ? details.trim() : title;
    const result = await act('/run/report', { kind, category, body }, { action: 'REPORT', name: title });
    if (result.queued) {
      setNote({ tone: 'warning', key: 'run.report.queued' });
      return;
    }
    const value = result.value;
    const phone = typeof value === 'object' && value !== null && 'phone' in value && typeof value.phone === 'string' ? value.phone : null;
    setDetails('');
    setNote({ tone: 'success', key: kind === 'EMERGENCY' && !phone ? 'run.report.alerted' : 'run.report.sent' });
    if (phone) {
      await Linking.openURL(`tel:${phone}`);
    }
  };

  const send = (kind: 'ISSUE' | 'EMERGENCY') => {
    setBusy(true);
    setNote(null);
    void submit(kind)
      .catch((caught: unknown) => setNote({ tone: 'danger', text: caught instanceof ApiError && caught.message ? caught.message : t(locale, 'run.error') }))
      .finally(() => setBusy(false));
  };

  return (
    <Page
      tab="shift"
      back
      title={t(locale, 'run.report.title')}
      right={<SyncPill />}
      footer={
        <>
          <Btn label={t(locale, 'run.report.send')} onPress={() => send('ISSUE')} disabled={busy} />
          <Btn kind="danger" icon={Phone} label={t(locale, 'run.report.call')} onPress={() => send('EMERGENCY')} disabled={busy} />
        </>
      }
    >
      {note ? <Banner tone={note.tone} text={'key' in note ? t(locale, note.key) : note.text} /> : null}
      <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
        {CATEGORIES.map((value) => (
          <RadioCard
            key={value}
            selected={category === value}
            onPress={() => setCategory(value)}
            title={t(locale, `run.report.${value}`)}
            detail={value === 'SHORT_STOCK' ? t(locale, 'run.report.shortLead') : undefined}
          />
        ))}
      </View>
      <Input label={t(locale, 'run.report.details')} value={details} onChangeText={setDetails} multiline maxLength={500} />
    </Page>
  );
}
