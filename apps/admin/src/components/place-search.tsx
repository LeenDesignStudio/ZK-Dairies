'use client';

import { Loader2, MapPin, Search } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { control } from '@/components/kit';
import { useWords } from '@/lib/page';
import { useSession } from '@/lib/session';

export type PlaceHit = { id: string; title: string; detail: string };
export type PickedPlace = { lat: number; lng: number; address: string };

/** A pasted map link or "lat, lng" is read as a pin, not searched as words. */
function looksLikeMapPoint(text: string): boolean {
  return /^https?:\/\/\S+$/.test(text.trim()) || /^-?\d{1,2}\.\d+\s*,\s*-?\d{1,3}\.\d+$/.test(text.trim());
}

function newSession(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `s-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * An address box that suggests real places as you type (Google Maps on the server, a Lahore list on a laptop).
 * Picking one hands back its point and full address, so the form can drop the pin there.
 * The text stays editable: suggestions only help, and the map pin can still be placed by hand.
 */
export function PlaceSearch({
  label,
  value,
  onChange,
  onPlace,
  near,
  area = null,
  placeholder,
  hint,
  maxLength = 300,
}: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  onPlace: (place: PickedPlace) => void;
  /** Leans suggestions towards where the map is. */
  near?: { lat: number; lng: number } | null;
  /** The chosen area's name. Searches look inside it unless the typed text already names it. */
  area?: string | null;
  placeholder?: string;
  hint?: string;
  maxLength?: number;
}) {
  const { w } = useWords();
  const { call } = useSession();
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const session = useRef(newSession());
  const asked = useRef(0);
  // `near` only leans the next search; moving the map must not search again by itself.
  const nearRef = useRef(near);
  nearRef.current = near;
  const areaRef = useRef(area);
  areaRef.current = area;
  const [typed, setTyped] = useState('');
  const [hits, setHits] = useState<PlaceHit[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Ask for suggestions a moment after typing stops. Only what the person typed searches, not a picked address.
  useEffect(() => {
    const text = typed.trim();
    const turn = (asked.current += 1);
    if (text.length < 2) {
      setHits([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const timer = setTimeout(() => {
      const inside = areaRef.current && !text.toLowerCase().includes(areaRef.current.toLowerCase()) ? `${text}, ${areaRef.current}` : text;
      const query = new URLSearchParams({ q: inside.slice(0, 120), session: session.current });
      const where = nearRef.current;
      if (where) {
        query.set('lat', where.lat.toFixed(5));
        query.set('lng', where.lng.toFixed(5));
      }
      void call(`/ops/places/search?${query.toString()}`)
        .then(async (response) => (response.ok ? ((await response.json()) as PlaceHit[]) : []))
        .catch(() => [] as PlaceHit[])
        .then((rows) => {
          if (turn === asked.current) {
            setHits(rows);
            setActive(0);
            setLoading(false);
          }
        });
    }, 250);
    return () => clearTimeout(timer);
  }, [typed, call]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const away = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);

  const readLink = async (text: string) => {
    setOpen(false);
    setTyped('');
    setError('');
    setLoading(true);
    const response = await call(`/ops/places/link?${new URLSearchParams({ text: text.trim() }).toString()}`).catch(() => null);
    const body = (await response?.json().catch(() => null)) as (PickedPlace & { message?: string }) | null;
    setLoading(false);
    if (!response?.ok || !body || typeof body.lat !== 'number') {
      setError(typeof body?.message === 'string' ? body.message : w('admin.place.linkFailed'));
      return;
    }
    onChange(body.address.slice(0, maxLength));
    onPlace({ lat: body.lat, lng: body.lng, address: body.address });
  };

  const pick = async (hit: PlaceHit) => {
    setOpen(false);
    setTyped('');
    setError('');
    const query = new URLSearchParams({ id: hit.id, session: session.current });
    // A pick ends the search session; the next search starts a new one.
    session.current = newSession();
    const response = await call(`/ops/places/spot?${query.toString()}`).catch(() => null);
    const body = (await response?.json().catch(() => null)) as (PickedPlace & { message?: string }) | null;
    if (!response?.ok || !body || typeof body.lat !== 'number') {
      onChange([hit.title, hit.detail].filter(Boolean).join(', '));
      setError(typeof body?.message === 'string' ? body.message : w('admin.place.none'));
      return;
    }
    const address = body.address || [hit.title, hit.detail].filter(Boolean).join(', ');
    onChange(address.slice(0, maxLength));
    onPlace({ lat: body.lat, lng: body.lng, address });
  };

  const showList = open && typed.trim().length >= 2;
  return (
    <div ref={box} className="relative">
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-[#0E2218]">{label}</label>
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#94A39B]" />
        <input
          id={id}
          role="combobox"
          aria-expanded={showList}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={showList && hits[active] ? `${id}-${active}` : undefined}
          autoComplete="off"
          className={`${control} pr-9 pl-9`}
          value={value}
          maxLength={maxLength}
          placeholder={placeholder ?? w('admin.place.placeholder')}
          title={w('admin.place.pasteHint')}
          onChange={(event) => {
            onChange(event.target.value);
            setError('');
            if (looksLikeMapPoint(event.target.value)) {
              void readLink(event.target.value);
              return;
            }
            setTyped(event.target.value);
            setOpen(true);
          }}
          onFocus={() => typed && setOpen(true)}
          onKeyDown={(event) => {
            if (!showList || hits.length === 0) {
              return;
            }
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setActive((at) => (at + 1) % hits.length);
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              setActive((at) => (at - 1 + hits.length) % hits.length);
            } else if (event.key === 'Enter') {
              event.preventDefault();
              const hit = hits[active];
              if (hit) {
                void pick(hit);
              }
            } else if (event.key === 'Escape') {
              setOpen(false);
            }
          }}
        />
        {loading ? <Loader2 aria-hidden className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-[#94A39B]" /> : null}
      </div>
      {showList ? (
        <ul id={`${id}-list`} role="listbox" className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-auto rounded-xl border border-[#E2E9E5] bg-white py-1 shadow-[0_8px_24px_rgba(14,34,24,0.14)]">
          {hits.length === 0 ? (
            <li className="px-3 py-2.5 text-xs text-[#4A5A52]">{loading ? w('admin.place.searching') : w('admin.place.none')}</li>
          ) : (
            hits.map((hit, index) => (
              <li
                key={hit.id}
                id={`${id}-${index}`}
                role="option"
                aria-selected={index === active}
                className={`flex cursor-pointer items-start gap-2.5 px-3 py-2 ${index === active ? 'bg-[#EAF5EE]' : ''}`}
                onMouseEnter={() => setActive(index)}
                onMouseDown={(event) => {
                  event.preventDefault();
                  void pick(hit);
                }}
              >
                <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-[#00803A]" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-[#0E2218]">{hit.title}</span>
                  {hit.detail ? <span className="block truncate text-xs text-[#4A5A52]">{hit.detail}</span> : null}
                </span>
              </li>
            ))
          )}
        </ul>
      ) : null}
      {error ? <p className="mt-1.5 text-xs text-[#B91C1C]">{error}</p> : <p className="mt-1.5 text-xs text-[#4A5A52]">{hint ?? w('admin.place.pasteHint')}</p>}
    </div>
  );
}
