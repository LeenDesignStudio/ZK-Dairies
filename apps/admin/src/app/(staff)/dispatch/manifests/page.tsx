'use client';

import { FileText, Printer } from 'lucide-react';
import { useState } from 'react';
import { DispatchTabs } from '@/components/dispatch-tabs';
import { Notice, Segmented, buttons, control } from '@/components/kit';
import { PageHeader } from '@/components/screen';
import { isoDaysAgo, useLoad, useWords } from '@/lib/page';
import type { SlotSettings } from '@/lib/zones';
import { useSession } from '@/lib/session';

type Slot = 'MORNING' | 'EVENING';
type Stop = { id: string; position: number; customer: string; address: string; instructions: string; qty: number; unit: string; product: string; extras: { name: string; unit: string; qty: number }[]; cash: number; status: string };
type Manifest = { id: string; rider: string; zones: string[]; sent: boolean; load: { name: string; unit: string; qty: number }[]; cash: number; cashCustomers: number; stops: Stop[] };

/** The next delivery day: tomorrow, the day dispatch prepares. */
const tomorrow = () => isoDaysAgo(-1);

function Sheet({ manifest, date, slot, hours, onPdf }: { manifest: Manifest; date: string; slot: Slot; hours: string; onPdf: () => void }) {
  const { w, money, number, day } = useWords();
  const qtyText = (stop: Stop) =>
    [w('desk.man.qty', { qty: stop.qty, unit: stop.unit }), ...stop.extras.map((extra) => (extra.qty > 1 ? `${extra.qty} × ${extra.name}` : extra.name))].join(' + ');
  const longDate = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
  return (
    <article className="manifest-sheet mx-auto w-full max-w-[1000px] rounded-2xl border border-[#E2E9E5] bg-white p-12 print:max-w-none print:rounded-none print:border-0 print:p-0">
      <header className="flex items-start justify-between gap-6 border-b border-[#E2E9E5] pb-5">
        <div>
          <h2 className="text-[22px] font-bold text-[#0E2218]">{w('desk.man.heading')}</h2>
          <p className="mt-1 text-sm text-[#4A5A52]">{w('desk.man.when', { date: longDate, slot: w(`desk.man.slot.${slot}`, { hours }) })}</p>
        </div>
        <div className="text-end">
          <p className="text-lg font-bold text-[#0E2218]">{manifest.rider}</p>
          <p className="text-sm text-[#4A5A52]">{w('desk.man.riderLine', { zones: manifest.zones.join(', ') || '—', count: number(manifest.stops.length) })}</p>
          {!manifest.sent ? <p className="mt-1 text-xs text-[#B45309] print:hidden">{w('desk.man.notSent')}</p> : null}
        </div>
      </header>
      <div className="mt-5 grid grid-cols-3 gap-4">
        <div className="rounded-xl bg-[#F1F4F2] p-4">
          <p className="text-xs text-[#4A5A52]">{w('desk.man.load')}</p>
          {manifest.load.map((line) => (
            <p key={`${line.name}${line.unit}`} className="text-[22px] font-bold leading-tight text-[#0E2218]">
              {line.qty} × {line.unit}
              {manifest.load.filter((other) => other.unit === line.unit).length > 1 ? <span className="text-sm font-medium"> {line.name}</span> : null}
            </p>
          ))}
        </div>
        <div className="rounded-xl bg-[#F1F4F2] p-4">
          <p className="text-xs text-[#4A5A52]">{w('desk.man.cash')}</p>
          {manifest.cash > 0 ? (
            <>
              <p className="text-[22px] font-bold text-[#0E2218]">{money(manifest.cash)}</p>
              <p className="text-sm text-[#4A5A52]">{w('desk.man.cashFrom', { count: number(manifest.cashCustomers) })}</p>
            </>
          ) : (
            <p className="mt-1 text-sm text-[#4A5A52]">{w('desk.man.noCash')}</p>
          )}
        </div>
        <div className="rounded-xl bg-[#F1F4F2] p-4 text-sm text-[#0E2218]">
          <p className="text-xs text-[#4A5A52]">{w('desk.man.signatures')}</p>
          <p className="mt-2">{w('desk.man.dispatcher')} ______</p>
          <p className="mt-2">{w('desk.man.rider')} ______</p>
        </div>
      </div>
      <table className="mt-6 w-full text-sm">
        <thead>
          <tr className="border-b border-[#E2E9E5] text-start text-xs text-[#4A5A52]">
            {(['no', 'customer', 'address', 'qty', 'instructions', 'cash', 'done'] as const).map((key) => (
              <th key={key} scope="col" className="px-2 py-2.5 text-start font-semibold">{w(`desk.man.col.${key}`)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {manifest.stops.map((stop) => (
            <tr key={stop.id} className="break-inside-avoid border-b border-[#F1F4F2] text-[#0E2218]">
              <td className="px-2 py-2.5 font-semibold">{stop.position}</td>
              <td className="px-2 py-2.5">{stop.customer}</td>
              <td className="px-2 py-2.5">{stop.address}</td>
              <td className="px-2 py-2.5">{qtyText(stop)}</td>
              <td className="px-2 py-2.5">{stop.instructions || '—'}</td>
              <td className="px-2 py-2.5 whitespace-nowrap">{stop.cash > 0 ? money(stop.cash) : '—'}</td>
              <td className="px-2 py-2.5">{stop.status === 'DELIVERED' ? '☑' : stop.status === 'FAILED' ? w('desk.man.failed') : '☐'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <footer className="mt-5 flex items-center justify-between gap-4">
        <p className="text-xs text-[#4A5A52]">{w('desk.man.footer')} · {day(date, true)}</p>
        <button type="button" className={`${buttons.link} print:hidden`} onClick={onPdf}>
          {w('desk.man.pdf')}
        </button>
      </footer>
    </article>
  );
}

export default function ManifestsPage() {
  const { w } = useWords();
  const { call } = useSession();
  const [date, setDate] = useState(tomorrow);
  const [slot, setSlot] = useState<Slot>('MORNING');
  const [only, setOnly] = useState<string | null>(null);
  const { data, error } = useLoad<{ routes: Manifest[] }>(`/dispatch/manifests?date=${date}&slot=${slot}`);
  const slots = useLoad<SlotSettings>('/ops/slots');
  const span = slot === 'MORNING' ? slots.data?.morning : slots.data?.evening;
  const hours = span ? `${span.from}–${span.to}` : '';
  const routes = data?.routes ?? [];

  const print = (routeId: string | null) => {
    setOnly(routeId);
    // Let the page drop the other sheets before the print dialog takes its picture.
    setTimeout(() => {
      window.print();
      setOnly(null);
    }, 50);
  };
  const pdf = async (manifest: Manifest) => {
    const response = await call(`/dispatch/manifests/${manifest.id}/pdf`).catch(() => null);
    if (!response?.ok) {
      return;
    }
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = `manifest-${manifest.rider}-${date}-${slot.toLowerCase()}.pdf`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="space-y-4 print:hidden">
        <PageHeader title={w('desk.man.title')} lead={w('desk.man.lead')}>
          <div className="w-40">
            <input type="date" className={control} aria-label={w('desk.man.date')} value={date} onChange={(event) => setDate(event.target.value)} />
          </div>
          <div className="w-52">
            <Segmented value={slot} onChange={setSlot} options={[{ value: 'MORNING', label: w('desk.man.morning') }, { value: 'EVENING', label: w('desk.man.evening') }]} />
          </div>
          <button type="button" className={buttons.primary} disabled={routes.length === 0} onClick={() => print(null)}>
            <Printer className="size-4" aria-hidden="true" />
            {w('desk.man.printAll')}
          </button>
        </PageHeader>
        <DispatchTabs active="/dispatch/manifests" />
        {error ? <Notice tone="danger">{error}</Notice> : null}
        {data && routes.length === 0 ? <Notice tone="neutral">{w('desk.man.empty')}</Notice> : null}
        {routes.length > 1 ? (
          <div className="flex flex-wrap gap-2">
            {routes.map((manifest) => (
              <button key={manifest.id} type="button" className={buttons.secondary} onClick={() => print(manifest.id)}>
                <FileText className="size-4" aria-hidden="true" />
                {w('desk.man.print')} · {manifest.rider}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      {routes
        .filter((manifest) => only === null || manifest.id === only)
        .map((manifest) => (
          <div key={manifest.id} className="break-after-page">
            <Sheet manifest={manifest} date={date} slot={slot} hours={hours} onPdf={() => void pdf(manifest)} />
          </div>
        ))}
    </div>
  );
}
