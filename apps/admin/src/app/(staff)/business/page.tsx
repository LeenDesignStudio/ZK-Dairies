'use client';

import { Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Notice, SelectField, TextField, Toggle, buttons } from '@/components/kit';
import { panel } from '@/components/screen';
import { useAct, useCan, useLoad, useWords } from '@/lib/page';

type Settings = {
  cutoffMorning: string;
  cutoffEvening: string;
  cutoffChanges: string;
  windowDays: number;
  billingWeekday: number;
  billingHour: number;
  reminderDays: number[];
  reminderHour: number;
  statementWeekday: number;
  quietStart: string;
  quietEnd: string;
  bankName: string;
  bankTitle: string;
  bankIban: string;
  invoiceFooter: string;
  supportPhone: string;
  supportWhatsapp: string;
};

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0] as const;
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const WINDOW_CHOICES = [3, 5, 7, 10, 14] as const;

/** "2, 5 and 7" or "2,5,7" into [2, 5, 7]; null when any part is not a day count. */
function parseDays(text: string): number[] | null {
  const parts = text.split(/[\s,،]+|\band\b|اور/).map((part) => part.trim()).filter(Boolean);
  const days = parts.map(Number);
  if (days.length < 1 || days.length > 6 || days.some((value) => !Number.isInteger(value) || value < 1 || value > 60)) {
    return null;
  }
  return [...new Set(days)].sort((a, b) => a - b);
}

/** The same IBAN check the API runs: PK, two check digits, four letters, sixteen letters or digits, mod 97. */
function ibanOk(value: string): boolean {
  const iban = value.replace(/\s/g, '').toUpperCase();
  if (!/^PK\d{2}[A-Z]{4}[A-Z0-9]{16}$/.test(iban)) {
    return false;
  }
  const digits = `${iban.slice(4)}${iban.slice(0, 4)}`.replace(/[A-Z]/g, (letter) => String(letter.charCodeAt(0) - 55));
  return [...digits].reduce((rest, digit) => (rest * 10 + Number(digit)) % 97, 0) === 1;
}

const hourText = (hour: number) => `${String(hour).padStart(2, '0')}:00`;

export default function BusinessPage() {
  const { w } = useWords();
  const canWrite = useCan('users.write');
  const { data, error, reload } = useLoad<Settings>('/settings/business');
  const { busy, error: failed, act } = useAct();
  const [form, setForm] = useState<Settings | null>(null);
  const [daysText, setDaysText] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => {
    setForm(data);
    setDaysText(data ? data.reminderDays.join(', ') : '');
  }, [data]);

  if (!form) {
    return error ? <Notice tone="danger">{error}</Notice> : null;
  }
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setNote('');
    setForm({ ...form, [key]: value });
  };
  const days = parseDays(daysText);
  const ibanBad = form.bankIban.trim() !== '' && !ibanOk(form.bankIban);
  const changed = JSON.stringify({ ...form, reminderDays: days }) !== JSON.stringify(data);
  const save = async () => {
    if (!days) {
      return;
    }
    if (await act('PUT', '/settings/business', { ...form, reminderDays: days, bankIban: form.bankIban.replace(/\s+/g, ' ').trim() })) {
      setNote(w('desk.biz.saved'));
      await reload();
    }
  };
  const disabled = !canWrite;

  return (
    <div className="space-y-4">
      {canWrite ? (
        <button type="button" className={`${buttons.primary} absolute end-8 top-8`} disabled={busy || !changed || !days || ibanBad} onClick={() => void save()}>
          <Check className="size-4" aria-hidden="true" />
          {w('desk.biz.save')}
        </button>
      ) : null}
      {error || failed ? <Notice tone="danger">{error || failed}</Notice> : null}
      {note ? <Notice tone="success">{note}</Notice> : null}
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <section className={`${panel} space-y-4`}>
          <h2 className="text-base font-semibold text-[#0E2218]">{w('desk.biz.orders')}</h2>
          <TextField label={w('desk.biz.cutoffMorning')} hint={w('desk.biz.cutoffHint')} type="time" disabled={disabled} value={form.cutoffMorning} onChange={(event) => set('cutoffMorning', event.target.value)} />
          <TextField label={w('desk.biz.cutoffEvening')} hint={w('desk.biz.cutoffHint')} type="time" disabled={disabled} value={form.cutoffEvening} onChange={(event) => set('cutoffEvening', event.target.value)} />
          <TextField label={w('desk.biz.cutoffChanges')} type="time" disabled={disabled} value={form.cutoffChanges} onChange={(event) => set('cutoffChanges', event.target.value)} />
          <SelectField
            label={w('desk.biz.windowDays')}
            disabled={disabled}
            value={String(form.windowDays)}
            onChange={(event) => set('windowDays', Number(event.target.value))}
            options={[...new Set([...WINDOW_CHOICES, form.windowDays])].sort((a, b) => a - b).map((count) => ({ value: String(count), label: w('desk.biz.days', { count }) }))}
          />
        </section>
        <section className={`${panel} space-y-4`}>
          <h2 className="text-base font-semibold text-[#0E2218]">{w('desk.biz.billing')}</h2>
          <div className="grid grid-cols-2 gap-3">
            <SelectField label={w('desk.biz.cycleDay')} disabled={disabled} value={String(form.billingWeekday)} onChange={(event) => set('billingWeekday', Number(event.target.value))} options={WEEKDAYS.map((day) => ({ value: String(day), label: w(`desk.day.${day}`) }))} />
            <SelectField label={w('desk.biz.cycleHour')} disabled={disabled} value={String(form.billingHour)} onChange={(event) => set('billingHour', Number(event.target.value))} options={HOURS.map((hour) => ({ value: String(hour), label: hourText(hour) }))} />
          </div>
          <TextField label={w('desk.biz.reminderDays')} hint={days ? w('desk.biz.reminderHint') : w('desk.biz.reminderBad')} disabled={disabled} value={daysText} aria-invalid={!days} onChange={(event) => { setNote(''); setDaysText(event.target.value); }} />
          <SelectField label={w('desk.biz.reminderHour')} disabled={disabled} value={String(form.reminderHour)} onChange={(event) => set('reminderHour', Number(event.target.value))} options={HOURS.map((hour) => ({ value: String(hour), label: hourText(hour) }))} />
          <div className="flex items-center justify-between gap-3 text-sm text-[#0E2218]">
            <span>{w('desk.biz.statement')}</span>
            <Toggle label={w('desk.biz.statement')} disabled={disabled} checked={form.statementWeekday >= 0} onChange={(on) => set('statementWeekday', on ? 1 : -1)} />
          </div>
          <div>
            <p className="mb-1.5 text-sm text-[#0E2218]">{w('desk.biz.quiet', { from: form.quietStart, to: form.quietEnd })}</p>
            <div className="grid grid-cols-2 gap-3">
              <TextField label={w('desk.biz.quietStart')} type="time" disabled={disabled} value={form.quietStart} onChange={(event) => set('quietStart', event.target.value)} />
              <TextField label={w('desk.biz.quietEnd')} type="time" disabled={disabled} value={form.quietEnd} onChange={(event) => set('quietEnd', event.target.value)} />
            </div>
            <p className="mt-1 text-xs text-[#4A5A52]">{w('desk.biz.quietHint')}</p>
          </div>
        </section>
        <section className={`${panel} space-y-4`}>
          <div>
            <h2 className="text-base font-semibold text-[#0E2218]">{w('desk.biz.payment')}</h2>
            <p className="mt-1 text-xs text-[#4A5A52]">{w('desk.biz.paymentHint')}</p>
          </div>
          <TextField label={w('desk.biz.bank')} placeholder={w('desk.biz.bankPlaceholder')} maxLength={80} disabled={disabled} value={form.bankName} onChange={(event) => set('bankName', event.target.value)} />
          <TextField label={w('desk.biz.title')} maxLength={120} disabled={disabled} value={form.bankTitle} onChange={(event) => set('bankTitle', event.target.value)} />
          <TextField label={w('desk.biz.iban')} placeholder="PK36 MEZN 0001 2345 6789 0123" maxLength={40} disabled={disabled} value={form.bankIban} aria-invalid={ibanBad} hint={ibanBad ? w('desk.biz.ibanBad') : undefined} onChange={(event) => set('bankIban', event.target.value.toUpperCase())} />
          <TextField label={w('desk.biz.footer')} maxLength={200} disabled={disabled} value={form.invoiceFooter} onChange={(event) => set('invoiceFooter', event.target.value)} />
          <h3 className="pt-1 text-sm font-semibold text-[#0E2218]">{w('desk.biz.support')}</h3>
          <TextField label={w('desk.biz.supportPhone')} type="tel" maxLength={20} disabled={disabled} value={form.supportPhone} onChange={(event) => set('supportPhone', event.target.value)} />
          <TextField label={w('desk.biz.supportWhatsapp')} type="tel" maxLength={20} disabled={disabled} value={form.supportWhatsapp} onChange={(event) => set('supportWhatsapp', event.target.value)} />
        </section>
      </div>
    </div>
  );
}
