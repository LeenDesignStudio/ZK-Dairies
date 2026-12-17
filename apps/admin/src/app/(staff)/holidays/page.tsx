'use client';

import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/dialog';
import { Badge, DataTable, Notice, Segmented, TextField, buttons, type BadgeTone } from '@/components/kit';
import { panel } from '@/components/screen';
import { useAct, useCan, useLoad, useWords } from '@/lib/page';

type Slot = 'MORNING' | 'EVENING';
type NoticeState = 'NONE' | 'SCHEDULED' | 'SENT' | 'MISSED';
type Holiday = { id: string; date: string; name: string; zoneIds: string[]; zones: string[]; slots: Slot[]; notify: boolean; notice: NoticeState; noticeOn: string; past: boolean };
type Board = { today: string; rows: Holiday[]; zones: { id: string; name: string }[]; templateReady: boolean };
type SlotChoice = 'MORNING' | 'EVENING' | 'BOTH';
type Draft = { id: string | null; date: string; name: string; zoneIds: string[]; slot: SlotChoice; notify: boolean };

const noticeTone: Record<NoticeState, BadgeTone> = { NONE: 'neutral', SCHEDULED: 'warning', SENT: 'success', MISSED: 'danger' };

function slotsOf(choice: SlotChoice): Slot[] {
  return choice === 'BOTH' ? ['MORNING', 'EVENING'] : [choice];
}

function choiceOf(slots: readonly Slot[]): SlotChoice {
  return slots.length > 1 ? 'BOTH' : (slots[0] ?? 'MORNING');
}

export default function HolidaysPage() {
  const { w, day } = useWords();
  const canWrite = useCan('deliveries.write');
  const { data, error, reload } = useLoad<Board>('/holidays');
  const { busy, error: failed, act } = useAct();
  const blank = (): Draft => ({ id: null, date: '', name: '', zoneIds: [], slot: 'BOTH', notify: true });
  const [draft, setDraft] = useState<Draft>(blank);
  const [note, setNote] = useState('');
  const [removing, setRemoving] = useState<Holiday | null>(null);

  const longDay = (iso: string) => `${day(iso, true)} ${iso.slice(0, 4)}`;
  const zonesLabel = (ids: readonly string[]) => {
    if (ids.length === 0) {
      return w('desk.hol.allZones');
    }
    const names = (data?.zones ?? []).filter((zone) => ids.includes(zone.id)).map((zone) => zone.name);
    return names.length <= 2 ? names.join(', ') : w('desk.hol.zoneCount', { count: names.length });
  };
  const slotLabel = (slots: readonly Slot[]) =>
    slots.length > 1 ? w('desk.hol.slot.BOTH') : slots[0] === 'EVENING' ? w('desk.hol.slot.EVENING') : w('desk.hol.slot.MORNING_ONLY');

  const edit = (row: Holiday) => {
    setNote('');
    setDraft({ id: row.id, date: row.date, name: row.name, zoneIds: row.zoneIds, slot: choiceOf(row.slots), notify: row.notify });
  };
  const save = async () => {
    const body = { date: draft.date, name: draft.name, zoneIds: draft.zoneIds, slots: slotsOf(draft.slot), notify: draft.notify };
    const saved = draft.id ? await act('PUT', `/holidays/${draft.id}`, body) : await act('POST', '/holidays', body);
    if (saved) {
      setNote(w('desk.hol.saved'));
      setDraft(blank());
      await reload();
    }
  };
  const remove = async () => {
    if (removing && (await act('DELETE', `/holidays/${removing.id}`))) {
      setNote(w('desk.hol.deleted'));
      setDraft(blank());
      await reload();
    }
    setRemoving(null);
  };
  const toggleZone = (id: string) =>
    setDraft((current) => ({ ...current, zoneIds: current.zoneIds.includes(id) ? current.zoneIds.filter((zone) => zone !== id) : [...current.zoneIds, id] }));

  return (
    <div className="space-y-4">
      {canWrite ? (
        <button type="button" className={`${buttons.primary} absolute end-8 top-8`} onClick={() => { setNote(''); setDraft(blank()); }}>
          <Plus className="size-4" aria-hidden="true" />
          {w('desk.hol.add')}
        </button>
      ) : null}
      {error || failed ? <Notice tone="danger">{error || failed}</Notice> : null}
      {note ? <Notice tone="success">{note}</Notice> : null}
      {data && !data.templateReady ? <Notice tone="warning">{w('desk.hol.noTemplate')}</Notice> : null}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className={panel}>
          <h2 className="mb-3 text-base font-semibold text-[#0E2218]">{w('desk.hol.upcoming')}</h2>
          <DataTable
            rows={data?.rows ?? []}
            rowKey={(row) => row.id}
            empty={w('desk.hol.empty')}
            selectedKey={draft.id ?? undefined}
            onSelect={canWrite ? edit : undefined}
            columns={[
              { key: 'date', label: w('desk.hol.date'), cell: (row) => <span className="font-semibold">{longDay(row.date)}</span> },
              { key: 'name', label: w('desk.hol.name'), cell: (row) => row.name },
              { key: 'zones', label: w('desk.hol.zones'), cell: (row) => zonesLabel(row.zoneIds) },
              { key: 'slots', label: w('desk.hol.slots'), cell: (row) => slotLabel(row.slots) },
              {
                key: 'told',
                label: w('desk.hol.told'),
                cell: (row) => (row.notify ? <Badge tone={noticeTone[row.notice]}>{w(`desk.hol.notice.${row.notice}`, { date: day(row.noticeOn) })}</Badge> : <Badge>{w('desk.hol.notice.NONE')}</Badge>),
              },
            ]}
          />
        </section>
        {canWrite ? (
          <section className={`${panel} space-y-4`}>
            <h2 className="text-base font-semibold text-[#0E2218]">{draft.id ? w('desk.hol.edit') : w('desk.hol.add')}</h2>
            <TextField label={w('desk.hol.date')} type="date" min={data?.today} value={draft.date} onChange={(event) => setDraft({ ...draft, date: event.target.value })} />
            <TextField label={w('desk.hol.name')} placeholder={w('desk.hol.namePlaceholder')} maxLength={80} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
            <fieldset>
              <legend className="mb-1 text-xs font-semibold text-[#0E2218]">{w('desk.hol.zones')}</legend>
              <details className="group rounded-[10px] border border-[#CCD6D0] bg-white">
                <summary className="flex h-10 cursor-pointer list-none items-center justify-between px-3 text-sm">
                  {zonesLabel(draft.zoneIds)}
                  <span aria-hidden="true" className="text-[#4A5A52] transition group-open:rotate-90">›</span>
                </summary>
                <div className="max-h-48 space-y-1 overflow-y-auto border-t border-[#E2E9E5] p-3">
                  <p className="text-xs text-[#4A5A52]">{w('desk.hol.zonesHint')}</p>
                  {(data?.zones ?? []).map((zone) => (
                    <label key={zone.id} className="flex items-center gap-2 text-sm">
                      <input type="checkbox" className="size-4 accent-[#00803A]" checked={draft.zoneIds.includes(zone.id)} onChange={() => toggleZone(zone.id)} />
                      {zone.name}
                    </label>
                  ))}
                </div>
              </details>
            </fieldset>
            <Segmented
              label={w('desk.hol.slots')}
              value={draft.slot}
              onChange={(slot) => setDraft({ ...draft, slot })}
              options={[
                { value: 'MORNING', label: w('desk.hol.morning') },
                { value: 'EVENING', label: w('desk.hol.evening') },
                { value: 'BOTH', label: w('desk.hol.both') },
              ]}
            />
            <label className="flex items-center gap-2 text-sm text-[#0E2218]">
              <input type="checkbox" className="size-4 accent-[#00803A]" checked={draft.notify} onChange={(event) => setDraft({ ...draft, notify: event.target.checked })} />
              {w('desk.hol.notify')}
            </label>
            <button type="button" className={`${buttons.primary} h-11 w-full justify-center`} disabled={busy || !draft.date || !draft.name.trim()} onClick={() => void save()}>
              {w('desk.hol.save')}
            </button>
            {draft.id ? (
              <div className="flex justify-between">
                <button type="button" className={buttons.link} onClick={() => setDraft(blank())}>{w('desk.hol.cancel')}</button>
                <button type="button" className={buttons.dangerLink} onClick={() => setRemoving(data?.rows.find((row) => row.id === draft.id) ?? null)}>{w('desk.hol.delete')}</button>
              </div>
            ) : null}
          </section>
        ) : null}
      </div>
      {removing ? (
        <Dialog
          title={w('desk.hol.delete')}
          onClose={() => setRemoving(null)}
          footer={
            <>
              <button type="button" className={buttons.secondary} onClick={() => setRemoving(null)}>{w('desk.hol.cancel')}</button>
              <button type="button" className={buttons.danger} disabled={busy} onClick={() => void remove()}>{w('desk.hol.delete')}</button>
            </>
          }
        >
          <p className="text-sm text-[#4A5A52]">{w('desk.hol.confirmDelete', { name: removing.name, date: longDay(removing.date) })}</p>
        </Dialog>
      ) : null}
    </div>
  );
}
