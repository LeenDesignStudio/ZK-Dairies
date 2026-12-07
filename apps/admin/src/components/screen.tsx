import type { ReactNode } from 'react';

export const screenTitle = 'text-3xl font-semibold tracking-tight text-[#0F1B2D]';
export const screenLead = 'mt-1 text-sm text-[#64748B]';
export const panel = 'rounded-2xl border border-[#E6E8EF] bg-white p-5';
export const field = 'h-10 rounded-xl border border-[#E4E7EE] bg-white px-3 text-sm outline-none focus:border-[#2F6FED]';

export function PageHeader({ title, lead, children }: { title: string; lead?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className={screenTitle}>{title}</h1>
        {lead ? <p className={screenLead}>{lead}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </div>
  );
}

export function Panel({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className={panel}>
      {title ? <h2 className="mb-3 text-base font-semibold text-[#0F1B2D]">{title}</h2> : null}
      {children}
    </section>
  );
}

export function StatCard({ label, value, detail, tone }: { label: string; value: string; detail?: string; tone?: 'green' | 'red' | 'amber' }) {
  const color = tone === 'green' ? 'text-[#16A34A]' : tone === 'red' ? 'text-[#DC2626]' : tone === 'amber' ? 'text-[#B45309]' : 'text-[#0F1B2D]';
  const shell = tone === 'amber' ? 'border-[#F6C7C7] bg-[#FFF5F5]' : 'border-[#E6E8EF] bg-white';
  return (
    <article className={`min-w-36 rounded-2xl border px-4 py-3 ${shell}`}>
      <p className="text-sm text-[#64748B]">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tracking-tight ${color}`}>{value}</p>
      {detail ? <p className="mt-1 text-xs text-[#64748B]">{detail}</p> : null}
    </article>
  );
}
