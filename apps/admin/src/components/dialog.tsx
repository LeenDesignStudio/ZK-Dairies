'use client';

import { useEffect, useId, type ReactNode } from 'react';

/** A question in the middle of the page, such as "Approve refund". */
export function Dialog({ title, onClose, footer, children }: { title: string; onClose: () => void; footer: ReactNode; children: ReactNode }) {
  const heading = useId();
  useEffect(() => {
    const close = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0E2218]/45 p-4" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section role="dialog" aria-modal="true" aria-labelledby={heading} className="flex max-h-full w-full max-w-[500px] flex-col gap-4 overflow-y-auto rounded-2xl bg-white p-6">
        <h2 id={heading} className="text-xl font-bold text-[#0E2218]">{title}</h2>
        {children}
        <footer className="flex justify-end gap-3 pt-1">{footer}</footer>
      </section>
    </div>
  );
}

export function Person({ name, initials, detail }: { name: string; initials: string; detail?: string }) {
  return (
    <span className="flex items-center gap-2.5">
      <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#D3ECDC] text-[11px] font-bold text-[#0A4026]">{initials}</span>
      <span className="min-w-0">
        <span className="block font-semibold text-[#0E2218]">{name}</span>
        {detail ? <span className="block text-xs text-[#4A5A52]">{detail}</span> : null}
      </span>
    </span>
  );
}
