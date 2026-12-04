import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';

const fieldClass = 'h-9 rounded-md border border-input bg-background px-3';

export function TextField({
  label,
  ...props
}: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      <input className={fieldClass} {...props} />
    </label>
  );
}

export function SelectField({
  label,
  children,
  ...props
}: { label: string; children: ReactNode } & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      <select className={fieldClass} {...props}>
        {children}
      </select>
    </label>
  );
}

export function DateRangePicker({
  from,
  to,
  fromLabel,
  toLabel,
  onChange,
}: {
  from: string;
  to: string;
  fromLabel: string;
  toLabel: string;
  onChange: (next: { from: string; to: string }) => void;
}) {
  return (
    <div className="flex flex-wrap gap-3">
      <TextField
        label={fromLabel}
        type="date"
        value={from}
        onChange={(event) => onChange({ from: event.target.value, to })}
      />
      <TextField
        label={toLabel}
        type="date"
        value={to}
        onChange={(event) => onChange({ from, to: event.target.value })}
      />
    </div>
  );
}
