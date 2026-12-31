'use client';

import { useRef, useState } from 'react';
import { Drawer, Notice, Segmented, SelectField, TextField, Toggle, buttons, control, area } from '@/components/kit';
import { AreaSelect } from '@/components/area-select';
import { GoogleMapsLink } from '@/components/google-maps-link';
import { PlaceSearch } from '@/components/place-search';
import { StreetMap, type MapPoint } from '@/components/street-map';
import { useAct, useLoad, useWords } from '@/lib/page';
import { useSession } from '@/lib/session';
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
  const [focus, setFocus] = useState<MapPoint | null>(null);
  const [areaId, setAreaId] = useState<string | null>(null);
  const { call } = useSession();
  // The address the map filled in by itself. Clicking the map again may replace it, but never text someone typed.
  const filled = useRef('');
  const clicks = useRef(0);
  const [productId, setProductId] = useState('');
  const [qty, setQty] = useState(String(lead?.wantedQty ?? 1));
  const [slot, setSlot] = useState<Slot>(lead?.wantedSlot === 'EVENING' ? 'EVENING' : 'MORNING');
  const [startDate, setStartDate] = useState('');
  const earliest = options.data?.earliest[slot] ?? '';
  const product = productId || options.data?.products[0]?.id || '';
  const firstDay = startDate && startDate >= earliest ? startDate : earliest;
  const shapes = zones.data ?? [];
  const zone = pin ? zoneAt(shapes, pin) : null;
  const areas = shapes.filter((row) => row.active);
  const chosenArea = areas.find((row) => row.id === areaId) ?? null;
  const areaCorners = chosenArea ? cornersOf(chosenArea.polygon) : [];
  const areaMiddle = areaCorners.length > 0 ? { lat: (Math.min(...areaCorners.map((p) => p.lat)) + Math.max(...areaCorners.map((p) => p.lat))) / 2, lng: (Math.min(...areaCorners.map((p) => p.lng)) + Math.max(...areaCorners.map((p) => p.lng))) / 2 } : null;
  // Without the zone shapes (a role that cannot read them) the API alone says whether the pin is served.
  const outside = pin !== null && zones.data !== null && zone === null;

  // A click on the map drops the pin there and, when the address box is empty, writes the street address for that spot.
  const dropPin = (point: MapPoint) => {
    setPin(point);
    setAreaId(zoneAt(shapes, point)?.id ?? null);
    const turn = (clicks.current += 1);
    if (address.trim() && address !== filled.current) {
      return;
    }
    void call(`/ops/places/reverse?lat=${point.lat.toFixed(6)}&lng=${point.lng.toFixed(6)}`)
      .then(async (response) => (response.ok ? ((await response.json()) as { address: string | null }) : null))
      .catch(() => null)
      .then((found) => {
        if (turn === clicks.current && found?.address) {
          filled.current = found.address.slice(0, 300);
          setAddress(filled.current);
        }
      });
  };

  const save = async () => {
    if (!pin) {
      setError(w('desk.form.pinHint'));
      return;
    }
    const body = {
      name: name.trim(),
      language,
      whatsappOptIn: optIn,
      address: chosenArea && !address.toLowerCase().includes(chosenArea.name.toLowerCase()) ? `${address.trim()}, ${chosenArea.name}`.slice(0, 300) : address.trim(),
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
        <AreaSelect
          label={w('admin.area.label')}
          areas={areas.map((row) => ({ id: row.id, name: row.name }))}
          value={areaId}
          onChange={(next) => {
            setAreaId(next);
            // A pin in another area no longer fits; the map zooms to the new area for a fresh pin.
            if (next && pin && zone?.id !== next) {
              setPin(null);
            }
          }}
        />
        <PlaceSearch
          label={w('desk.form.address')}
          value={address}
          area={chosenArea?.name ?? null}
          near={pin ?? areaMiddle ?? start ?? LAHORE}
          onChange={setAddress}
          onPlace={(place) => {
            filled.current = '';
            setPin({ lat: place.lat, lng: place.lng });
            setFocus({ lat: place.lat, lng: place.lng });
            setAreaId(zoneAt(shapes, place)?.id ?? null);
          }}
        />
        <div>
          <span className="mb-1.5 block text-xs font-semibold text-[#0E2218]">{w('desk.form.pin')}</span>
          <StreetMap
            className="h-[220px] rounded-xl"
            center={start ?? LAHORE}
            zones={shapes.filter((row) => row.active).map((row) => ({ id: row.id, name: row.name, points: cornersOf(row.polygon), holes: holesOf(row.polygon) }))}
            selectedZoneId={zone?.id ?? chosenArea?.id ?? null}
            riders={pin ? [{ id: 'pin', lat: pin.lat, lng: pin.lng, initials: '•', tone: outside ? 'late' : 'onTime', title: address }] : []}
            focus={focus}
            onPick={dropPin}
          />
          <div className="mt-1.5 flex items-start justify-between gap-3">
            <p className={`text-xs ${outside ? 'text-[#B91C1C]' : 'text-[#4A5A52]'}`}>
              {!pin ? w('desk.form.pinHint') : zone ? w('desk.form.pinIn', { zone: zone.name }) : outside ? w('desk.form.pinOutside') : `${pin.lat.toFixed(5)}, ${pin.lng.toFixed(5)}`}
            </p>
            {pin ? <GoogleMapsLink lat={pin.lat} lng={pin.lng} /> : null}
          </div>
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
