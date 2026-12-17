'use client';

import { Search, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';

export type BadgeTone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger';

const tones: Record<BadgeTone, string> = {
  neutral: 'bg-[#F1F4F2] text-[#4A5A52]',
  brand: 'bg-[#D3ECDC] text-[#0A4026]',
  success: 'bg-[#DCFCE7] text-[#14532D]',
  warning: 'bg-[#FEF3C7] text-[#7C3A06]',
  danger: 'bg-[#FEE2E2] text-[#991B1B]',
};

export const control =
  'h-10 w-full rounded-[10px] border border-[#CCD6D0] bg-white px-3 text-sm text-[#0E2218] outline-none placeholder:text-[#94A39B] focus:border-[#00803A] disabled:bg-[#F1F4F2]';

/** A multi-line text box with the same look as `control`. */
export const area =
  'min-h-20 w-full rounded-[10px] border border-[#CCD6D0] bg-white px-3 py-2 text-sm text-[#0E2218] outline-none placeholder:text-[#94A39B] focus:border-[#00803A] disabled:bg-[#F1F4F2]';

const button = 'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-[10px] px-4 text-sm font-semibold whitespace-nowrap disabled:opacity-50';

/** Button looks from the design. Use with a button or a link. */
export const buttons = {
  primary: `${button} bg-[#00803A] text-white hover:bg-[#006B30]`,
  secondary: `${button} border border-[#CCD6D0] bg-white text-[#0E2218] hover:bg-[#F6F8F7]`,
  soft: `${button} bg-[#EAF5EE] text-[#00803A] hover:bg-[#D3ECDC]`,
  danger: `${button} bg-[#991B1B] text-white hover:bg-[#7F1D1D]`,
  dangerOutline: `${button} border border-[#F6C7C7] bg-white text-[#991B1B] hover:bg-[#FFF5F5]`,
  link: 'text-sm font-semibold text-[#00803A] hover:underline disabled:opacity-50',
  dangerLink: 'text-sm font-semibold text-[#991B1B] hover:underline disabled:opacity-50',
} as const;

export function Badge({ tone = 'neutral', children }: { tone?: BadgeTone; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${tones[tone]}`}>{children}</span>;
}

const tabClass = (on: boolean) =>
  `-mb-px shrink-0 border-b-2 px-0.5 pb-3 text-sm ${on ? 'border-[#00803A] font-semibold text-[#00803A]' : 'border-transparent text-[#4A5A52] hover:text-[#0E2218]'}`;

/** Tabs that change something on this page. */
export function Tabs<T extends string>({ items, value, onChange }: { items: readonly { value: T; label: string }[]; value: T; onChange: (value: T) => void }) {
  return (
    <div role="tablist" className="flex gap-6 overflow-x-auto border-b border-[#E2E9E5]">
      {items.map((item) => (
        <button key={item.value} type="button" role="tab" aria-selected={item.value === value} className={tabClass(item.value === value)} onClick={() => onChange(item.value)}>
          {item.label}
        </button>
      ))}
    </div>
  );
}

/** Tabs that are separate addresses. */
export function LinkTabs({ items, active }: { items: readonly { href: string; label: string }[]; active: string }) {
  return (
    <nav className="flex gap-6 overflow-x-auto border-b border-[#E2E9E5]">
      {items.map((item) => (
        <Link key={item.href} href={item.href} aria-current={item.href === active ? 'page' : undefined} className={tabClass(item.href === active)}>
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

export function SearchBox({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return (
    <div className="relative w-60 max-w-full">
      <Search aria-hidden="true" className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-[#4A5A52]" />
      <input type="search" aria-label={label} placeholder={label} className={`${control} ps-9`} value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

export type Column<Row> = { key: string; label: string; cell: (row: Row) => ReactNode; end?: boolean };

export function DataTable<Row>({ columns, rows, rowKey, empty, selectedKey, onSelect }: {
  columns: readonly Column<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  empty: string;
  selectedKey?: string;
  onSelect?: (row: Row) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-[#E2E9E5] text-xs text-[#4A5A52]">
            {columns.map((column) => (
              <th key={column.key} scope="col" className={`px-2 py-2.5 font-semibold whitespace-nowrap ${column.end ? 'text-end' : 'text-start'}`}>{column.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const key = rowKey(row);
            return (
              <tr key={key} className={`border-b border-[#F1F4F2] last:border-0 ${key === selectedKey ? 'bg-[#EAF5EE]' : ''} ${onSelect ? 'cursor-pointer hover:bg-[#F6F8F7]' : ''}`} onClick={onSelect ? () => onSelect(row) : undefined}>
                {columns.map((column) => (
                  <td key={column.key} className={`px-2 py-2.5 align-middle text-[#0E2218] ${column.end ? 'text-end tabular-nums' : ''}`}>{column.cell(row)}</td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length === 0 ? <p className="py-8 text-center text-sm text-[#4A5A52]">{empty}</p> : null}
    </div>
  );
}

/** The right-hand panel the design uses for "Record payment", "New promo", and similar. */
export function Drawer({ open, title, lead, closeLabel, onClose, footer, children }: { open: boolean; title: string; lead?: string; closeLabel: string; onClose: () => void; footer?: ReactNode; children: ReactNode }) {
  const heading = useId();
  useEffect(() => {
    if (!open) {
      return;
    }
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open, onClose]);
  if (!open) {
    return null;
  }
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#0E2218]/45" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section role="dialog" aria-modal="true" aria-labelledby={heading} className="flex h-full w-full max-w-[440px] flex-col bg-white">
        <header className="flex items-start justify-between gap-4 border-b border-[#E2E9E5] px-6 py-5">
          <div>
            <h2 id={heading} className="text-xl font-bold text-[#0E2218]">{title}</h2>
            {lead ? <p className="mt-1 text-sm text-[#4A5A52]">{lead}</p> : null}
          </div>
          <button type="button" aria-label={closeLabel} className="flex size-10 items-center justify-center rounded-[10px] hover:bg-[#F1F4F2]" onClick={onClose}>
            <X className="size-5" />
          </button>
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">{children}</div>
        {footer ? <footer className="flex justify-end gap-3 border-t border-[#E2E9E5] px-6 py-4">{footer}</footer> : null}
      </section>
    </div>
  );
}

export function Labeled({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-[#0E2218]">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-[#4A5A52]">{hint}</span> : null}
    </label>
  );
}

export function TextField({ label, hint, ...input }: { label: string; hint?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'className'>) {
  return (
    <Labeled label={label} hint={hint}>
      <input {...input} className={control} />
    </Labeled>
  );
}

export function SelectField({ label, hint, options, ...select }: { label: string; hint?: string; options: readonly { value: string; label: string }[] } & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'className'>) {
  return (
    <Labeled label={label} hint={hint}>
      <select {...select} className={control}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </Labeled>
  );
}

export function Segmented<T extends string>({ options, value, onChange, label }: { options: readonly { value: T; label: string }[]; value: T; onChange: (value: T) => void; label?: string }) {
  return (
    <div>
      {label ? <span className="mb-1.5 block text-xs font-semibold text-[#0E2218]">{label}</span> : null}
      <div role="radiogroup" aria-label={label} className="flex rounded-[10px] bg-[#F1F4F2] p-[3px]">
        {options.map((option) => (
          <button key={option.value} type="button" role="radio" aria-checked={option.value === value} className={`h-9 flex-1 rounded-lg px-3 text-[13px] whitespace-nowrap ${option.value === value ? 'bg-white font-semibold text-[#0E2218]' : 'text-[#4A5A52]'}`} onClick={() => onChange(option.value)}>
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (value: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 disabled:opacity-50 ${checked ? 'justify-end bg-[#00803A]' : 'justify-start bg-[#CCD6D0]'}`} onClick={() => onChange(!checked)}>
      <span className="size-5 rounded-full bg-white" />
    </button>
  );
}

export function Facts({ rows }: { rows: readonly { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid gap-2.5 text-sm">
      {rows.map((row) => (
        <div key={row.label} className="flex items-baseline justify-between gap-4">
          <dt className="text-[#4A5A52]">{row.label}</dt>
          <dd className="text-end font-semibold text-[#0E2218]">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Notice({ tone = 'brand', children }: { tone?: BadgeTone; children: ReactNode }) {
  return <p role={tone === 'danger' ? 'alert' : undefined} className={`rounded-[10px] px-3 py-2.5 text-[13px] ${tone === 'brand' ? 'bg-[#EAF5EE] text-[#0A4026]' : tones[tone]}`}>{children}</p>;
}

/** One horizontal bar in a list of shares. */
export function Meter({ label, value, share, tone = 'brand' }: { label: string; value: string; share: number; tone?: 'brand' | 'warning' | 'danger' }) {
  const color = tone === 'danger' ? 'bg-[#991B1B]' : tone === 'warning' ? 'bg-[#B45309]' : 'bg-[#00803A]';
  return (
    <div>
      <div className="mb-1.5 flex justify-between gap-3 text-sm">
        <span className="text-[#4A5A52]">{label}</span>
        <span className="font-semibold text-[#0E2218] tabular-nums">{value}</span>
      </div>
      <div className="h-2 overflow-hidden rounded bg-[#F1F4F2]">
        <div className={`h-2 rounded ${color}`} style={{ width: `${Math.max(0, Math.min(100, share))}%` }} />
      </div>
    </div>
  );
}
