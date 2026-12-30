'use client';

import { useState } from 'react';
import { Drawer, Notice, Segmented, SelectField, TextField, Toggle, buttons, control, area } from '@/components/kit';
import { StreetMap, type MapPoint } from '@/components/street-map';
import { useAct, useLoad, useWords } from '@/lib/page';
import { LAHORE, cornersOf, holesOf, zoneAt, type Zone } from '@/lib/zones';

type Slot = 'MORNING' | 'EVENING';
type Options = { products: { id: string; label: string }[]; earliest: Record<Slot, string> };

/** What a lead already told us, to start the form from. */
export type LeadStart = { id: string; name: string; area: string; address: string; lat: string | null; lng: string | null; wantedQty: number | null; wantedSlot: string | null };

/** Opens a customer account: Add customer, or a lead turned customer once their address is inside a zone. */
export function CustomerForm({ open, lead, onClose, onDone }: { open: boolean; lead?: LeadStart | null; onClose: () => void; onDone: (customerId: string, name: string) => void }) {
  const { w } = useWords();
  const { busy, error, setError, act } = useAct();
  const options = useLoad<Options>(open ? '/customers/options' : null);
  const zones = useLoad<Zone[]>(open ? '/ops/zones' : null);
  const start: MapPoint | null = lead?.lat && lead.lng ? { lat: Number(lead.lat), lng: Number(lead.lng) } : null;
  const [name, setName] = useState(lead?.name ?? '');
  const [phone, setPhone] = useState('');
  const [language, setLanguage] = useState<'EN' | 'UR'>('EN');
  const [optIn, setOptIn] = useState(true);
  const [address, setAddress] = useState(lead?.address ?? '');
  const [instructions, setInstructions] = useState('');
  const [pin, setPin] = useState<MapPoint | null>(start);
  const [productId, setProductId] = useState('');
  const [qty, setQty] = useState(String(lead?.wantedQty ?? 1));
  const [slot, setSlot] = useState<Slot>(lead?.wantedSlot === 'EVENING' ? 'EVENING' : 'MORNING');
  const [startDate, setStartDate] = useState('');
  const earliest = options.data?.earliest[slot] ?? '';
  const product = productId || options.data?.products[0]?.id || '';
  const firstDay = startDate && startDate >= earliest ? startDate : earliest;
  const shapes = zones.data ?? [];
  const zone = pin ? zoneAt(shapes, pin) : null;
  // Without the zone shapes (a role that cannot read them) the API alone says whether the pin is served.
  const outside = pin !== null && zones.data !== null && zone === null;

  const save = async () => {
    if (!pin) {
      setError(w('desk.form.pinHint'));
      return;
    }
    const body = {
      name: name.trim(),
      language,
      whatsappOptIn: optIn,
      address: address.trim(),
      lat: pin.lat,
      lng: pin.lng,
      instructions: instructions.trim() || null,
      productId: product,
      qtyPerDay: Number(qty),
      slot,
      startDate: firstDay,
    };
    const result = lead
      ? await act<{ customerId: string }>('POST', `/customers/leads/${lead.id}/convert`, body)
      : await act<{ id: string }>('POST', '/customers', { ...body, phone: phone.trim() });
    if (result) {
      onDone('customerId' in result ? result.customerId : result.id, body.name);
    }
  };

  return (
    <Drawer
      open={open}
      title={w(lead ? 'desk.form.convertTitle' : 'desk.form.addTitle')}
      lead={lead ? w('desk.form.convertLead', { name: lead.name, area: lead.area }) : undefined}
      closeLabel={w('desk.form.cancel')}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={buttons.secondary} onClick={onClose}>{w('desk.form.cancel')}</button>
          <button type="button" className={buttons.primary} disabled={busy || !name.trim() || !address.trim() || !pin || !product || (!lead && !phone.trim())} onClick={() => void save()}>
            {w('desk.form.save')}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <TextField label={w('desk.form.name')} value={name} maxLength={120} onChange={(event) => setName(event.target.value)} />
        {lead ? null : <TextField label={w('desk.form.phone')} value={phone} inputMode="tel" placeholder="03xx xxxxxxx" maxLength={30} onChange={(event) => setPhone(event.target.value)} />}
        <Segmented label={w('desk.form.language')} value={language} onChange={setLanguage} options={[{ value: 'EN', label: w('desk.form.english') }, { value: 'UR', label: w('desk.form.urdu') }]} />
        <div className="flex items-center justify-between gap-3 text-sm text-[#0E2218]">
          <span>{w('desk.form.optIn')}</span>
          <Toggle checked={optIn} onChange={setOptIn} label={w('desk.form.optIn')} />
        </div>
        <TextField label={w('desk.form.address')} value={address} maxLength={300} onChange={(event) => setAddress(event.target.value)} />
        <div>
          <span className="mb-1.5 block text-xs font-semibold text-[#0E2218]">{w('desk.form.pin')}</span>
          <StreetMap
            className="h-[220px] rounded-xl"
            center={start ?? LAHORE}
            zones={shapes.filter((row) => row.active).map((row) => ({ id: row.id, name: row.name, points: cornersOf(row.polygon), holes: holesOf(row.polygon) }))}
            selectedZoneId={zone?.id ?? null}
            riders={pin ? [{ id: 'pin', lat: pin.lat, lng: pin.lng, initials: '•', tone: outside ? 'late' : 'onTime', title: address }] : []}
            onPick={setPin}
          />
          <p className={`mt-1.5 text-xs ${outside ? 'text-[#B91C1C]' : 'text-[#4A5A52]'}`}>
            {!pin ? w('desk.form.pinHint') : zone ? w('desk.form.pinIn', { zone: zone.name }) : outside ? w('desk.form.pinOutside') : `${pin.lat.toFixed(5)}, ${pin.lng.toFixed(5)}`}
          </p>
        </div>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-[#0E2218]">{w('desk.form.instructions')}</span>
          <textarea className={area} rows={2} maxLength={300} value={instructions} onChange={(event) => setInstructions(event.target.value)} />
        </label>
        <div className="grid grid-cols-[1fr_96px] gap-3">
          <SelectField label={w('desk.form.product')} value={product} onChange={(event) => setProductId(event.target.value)} options={(options.data?.products ?? []).map((row) => ({ value: row.id, label: row.label }))} />
          <TextField label={w('desk.form.qty')} type="number" min={1} max={10} value={qty} onChange={(event) => setQty(event.target.value)} />
        </div>
        <Segmented label={w('desk.form.slot')} value={slot} onChange={setSlot} options={[{ value: 'MORNING', label: w('desk.man.morning') }, { value: 'EVENING', label: w('desk.man.evening') }]} />
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-[#0E2218]">{w('desk.form.start')}</span>
          <input type="date" className={control} min={earliest} value={firstDay} onChange={(event) => setStartDate(event.target.value)} />
        </label>
        {error ? <Notice tone="danger">{error}</Notice> : null}
      </div>
    </Drawer>
  );
}
