'use client';

import { Check, ChevronDown, MapPinned, Search, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { control } from '@/components/kit';
import { useWords } from '@/lib/page';

export type AreaOption = { id: string; name: string };

/** Every Lahore area in one dropdown, with a filter box at the top because there are 200 of them. */
export function AreaSelect({ label, areas, value, onChange }: { label: string; areas: readonly AreaOption[]; value: string | null; onChange: (id: string | null) => void }) {
  const { w } = useWords();
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const filterRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const [active, setActive] = useState(0);
  const chosen = areas.find((area) => area.id === value) ?? null;
  const sorted = useMemo(() => [...areas].sort((a, b) => a.name.localeCompare(b.name)), [areas]);
  const shown = useMemo(() => {
    const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
    return words.length === 0 ? sorted : sorted.filter((area) => words.every((word) => area.name.toLowerCase().includes(word)));
  }, [filter, sorted]);

  useEffect(() => {
    if (!open) {
      return;
    }
    filterRef.current?.focus();
    const away = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);

  useEffect(() => {
    document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [active, id]);

  const pick = (area: AreaOption | null) => {
    onChange(area?.id ?? null);
    setOpen(false);
    setFilter('');
  };

  return (
    <div ref={box} className="relative">
      <span id={`${id}-label`} className="mb-1.5 block text-xs font-semibold text-[#0E2218]">{label}</span>
      <div className="relative">
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-labelledby={`${id}-label`}
          className={`${control} flex items-center gap-2 pr-9 pl-9 text-start`}
          onClick={() => {
            setActive(0);
            setOpen((now) => !now);
          }}
        >
          <MapPinned aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#00803A]" />
          <span className={`truncate ${chosen ? '' : 'text-[#94A39B]'}`}>{chosen?.name ?? w('admin.area.choose', { count: areas.length })}</span>
          <ChevronDown aria-hidden className="absolute top-1/2 right-3 size-4 -translate-y-1/2 text-[#4A5A52]" />
        </button>
        {chosen ? (
          <button type="button" aria-label={w('admin.area.clear')} className="absolute top-1/2 right-8 -translate-y-1/2 rounded p-0.5 text-[#94A39B] hover:text-[#0E2218]" onClick={() => pick(null)}>
            <X aria-hidden className="size-3.5" />
          </button>
        ) : null}
      </div>
      {open ? (
        <div className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-xl border border-[#E2E9E5] bg-white shadow-[0_8px_24px_rgba(14,34,24,0.14)]">
          <div className="relative border-b border-[#E2E9E5] p-2">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-5 size-4 -translate-y-1/2 text-[#94A39B]" />
            <input
              ref={filterRef}
              role="combobox"
              aria-expanded
              aria-controls={`${id}-list`}
              aria-activedescendant={shown[active] ? `${id}-${active}` : undefined}
              aria-label={w('admin.area.filter')}
              className={`${control} h-9 pl-9`}
              placeholder={w('admin.area.filter')}
              value={filter}
              onChange={(event) => {
                setFilter(event.target.value);
                setActive(0);
              }}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown') {
                  event.preventDefault();
                  setActive((at) => Math.min(at + 1, shown.length - 1));
                } else if (event.key === 'ArrowUp') {
                  event.preventDefault();
                  setActive((at) => Math.max(at - 1, 0));
                } else if (event.key === 'Enter') {
                  event.preventDefault();
                  const area = shown[active];
                  if (area) {
                    pick(area);
                  }
                } else if (event.key === 'Escape') {
                  setOpen(false);
                }
              }}
            />
          </div>
          <ul id={`${id}-list`} role="listbox" aria-labelledby={`${id}-label`} className="max-h-64 overflow-auto py-1">
            {shown.length === 0 ? (
              <li className="px-3 py-2.5 text-xs text-[#4A5A52]">{w('admin.area.none')}</li>
            ) : (
              shown.map((area, index) => (
                <li
                  key={area.id}
                  id={`${id}-${index}`}
                  role="option"
                  aria-selected={area.id === value}
                  className={`flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-sm text-[#0E2218] ${index === active ? 'bg-[#EAF5EE]' : ''}`}
                  onMouseEnter={() => setActive(index)}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    pick(area);
                  }}
                >
                  <span className="truncate">{area.name}</span>
                  {area.id === value ? <Check aria-hidden className="size-4 shrink-0 text-[#00803A]" /> : null}
                </li>
              ))
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
