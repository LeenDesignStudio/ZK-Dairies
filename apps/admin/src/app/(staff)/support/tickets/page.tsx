'use client';

import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { InboxTabs } from '@/components/inbox-tabs';
import { Badge, DataTable, Drawer, Notice, SearchBox, SelectField, TextField, Toggle, area, buttons, control, type BadgeTone } from '@/components/kit';
import { PageHeader, StatCard, panel } from '@/components/screen';
import { maskPhone, useAct, useCan, useLoad, useWords } from '@/lib/page';
import { useSession } from '@/lib/session';
import { MessageBody } from '@/components/message-body';

const CATEGORIES = ['MISSED_DELIVERY', 'QUALITY', 'BILLING', 'RIDER', 'ADDRESS', 'DELIVERY', 'COMPLAINT', 'OTHER'] as const;
const PRIORITIES = ['LOW', 'NORMAL', 'HIGH'] as const;
const STATUSES = ['OPEN', 'IN_PROGRESS', 'WAITING', 'RESOLVED', 'CLOSED'] as const;
type Category = (typeof CATEGORIES)[number];
type Priority = (typeof PRIORITIES)[number];
type Status = (typeof STATUSES)[number];
type Filter = 'ALL' | 'OPEN' | 'LATE' | 'MINE' | 'DONE';

type Ticket = {
  id: string;
  number: number;
  customerId: string;
  name: string;
  phone: string;
  subject: string;
  status: Status;
  category: Category;
  priority: Priority;
  assigneeId: string | null;
  assignee: string;
  slaDueAt: string | null;
  overdue: boolean;
  at: string;
};
type Line = { id: string; body: string; author: string; from: 'CUSTOMER' | 'STAFF'; internal: boolean; at: string };
type Detail = Ticket & { messages: Line[]; notes: Line[]; windowOpen: boolean };
type Board = { stats: { open: number; breaching: number; resolvedToday: number; averageMinutes: number | null }; rows: Ticket[]; agents: { id: string; name: string }[] };

const priorityTone: Record<Priority, BadgeTone> = { HIGH: 'danger', NORMAL: 'warning', LOW: 'neutral' };
const statusTone: Record<Status, BadgeTone> = { OPEN: 'brand', IN_PROGRESS: 'brand', WAITING: 'warning', RESOLVED: 'success', CLOSED: 'neutral' };
const isDone = (status: Status) => status === 'RESOLVED' || status === 'CLOSED';
const ticketName = (number: number) => `#T-${String(number).padStart(4, '0')}`;

/** "19 h left", "Overdue 1 h", or nothing once the ticket is done. */
function useSla() {
  const { w, number } = useWords();
  const span = (minutes: number) => (minutes >= 60 ? w('desk.tk.hours', { count: number(Math.round(minutes / 60)) }) : w('desk.tk.minutes', { count: number(Math.max(1, minutes)) }));
  return (ticket: Ticket, now: number) => {
    if (!ticket.slaDueAt || isDone(ticket.status)) {
      return { text: '—', late: false };
    }
    const minutes = Math.round((Date.parse(ticket.slaDueAt) - now) / 60_000);
    return minutes >= 0 ? { text: w('desk.tk.left', { time: span(minutes) }), late: false } : { text: w('desk.tk.overdue', { time: span(-minutes) }), late: true };
  };
}

export default function TicketsPage() {
  const { w, number } = useWords();
  const { session } = useSession();
  const canWrite = useCan('support.write');
  const { data, error, reload } = useLoad<Board>('/support/tickets');
  const sla = useSla();
  const [now, setNow] = useState(() => Date.now());
  const [filter, setFilter] = useState<Filter>('OPEN');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const text = query.trim().toLowerCase();
  const rows = (data?.rows ?? []).filter((row) => {
    const match =
      filter === 'ALL' ||
      (filter === 'OPEN' && !isDone(row.status)) ||
      (filter === 'LATE' && row.overdue) ||
      (filter === 'MINE' && row.assigneeId === session?.user.id) ||
      (filter === 'DONE' && isDone(row.status));
    return match && (!text || `${ticketName(row.number)} ${row.name} ${row.subject} ${row.assignee}`.toLowerCase().includes(text));
  });
  const stats = data?.stats;
  const average = stats?.averageMinutes ?? null;

  return (
    <div className="space-y-5">
      <PageHeader title={w('desk.inbox.title')} lead={w('desk.tk.lead')}>
        {canWrite ? (
          <button type="button" className={buttons.primary} onClick={() => setCreating(true)}>
            <Plus className="size-4" aria-hidden="true" />
            {w('desk.tk.new')}
          </button>
        ) : null}
      </PageHeader>
      <InboxTabs active="/support/tickets" />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {note ? <Notice tone="success">{note}</Notice> : null}
      {stats ? (
        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label={w('desk.tk.open')} value={number(stats.open)} />
          <StatCard label={w('desk.tk.breaching')} value={number(stats.breaching)} tone={stats.breaching > 0 ? 'red' : undefined} />
          <StatCard label={w('desk.tk.resolvedToday')} value={number(stats.resolvedToday)} />
          <StatCard
            label={w('desk.tk.average')}
            value={average === null ? '—' : w('desk.tk.duration', { hours: number(Math.floor(average / 60)), minutes: number(average % 60) })}
            detail={w('desk.tk.averageHint')}
          />
        </div>
      ) : null}
      <section className={panel}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="w-52">
            <select className={control} aria-label={w('desk.tk.col.status')} value={filter} onChange={(event) => setFilter(event.target.value as Filter)}>
              {(['ALL', 'OPEN', 'LATE', 'MINE', 'DONE'] as const).map((value) => (
                <option key={value} value={value}>{w(`desk.tk.filter.${value}`)}</option>
              ))}
            </select>
          </div>
          <SearchBox value={query} onChange={setQuery} label={w('desk.tk.search')} />
        </div>
        <DataTable
          rows={rows}
          rowKey={(row) => row.id}
          empty={w('desk.tk.empty')}
          selectedKey={openId ?? undefined}
          onSelect={(row) => setOpenId(row.id)}
          columns={[
            { key: 'number', label: w('desk.tk.col.ticket'), cell: (row) => <span className="font-semibold">{ticketName(row.number)}</span> },
            { key: 'customer', label: w('desk.tk.col.customer'), cell: (row) => (<div><p>{row.name}</p><p className="max-w-56 truncate text-xs text-[#4A5A52]">{row.subject}</p></div>) },
            { key: 'category', label: w('desk.tk.col.category'), cell: (row) => w(`desk.tk.cat.${row.category}`) },
            { key: 'priority', label: w('desk.tk.col.priority'), cell: (row) => <Badge tone={priorityTone[row.priority]}>{w(`desk.tk.pri.${row.priority}`)}</Badge> },
            { key: 'owner', label: w('desk.tk.col.owner'), cell: (row) => row.assignee || '—' },
            {
              key: 'sla',
              label: w('desk.tk.col.sla'),
              cell: (row) => {
                const due = sla(row, now);
                return <span className={due.late ? 'font-semibold text-[#B91C1C]' : ''}>{due.text}</span>;
              },
            },
            { key: 'status', label: w('desk.tk.col.status'), cell: (row) => <Badge tone={statusTone[row.status]}>{w(`desk.tk.st.${row.status}`)}</Badge> },
          ]}
        />
      </section>
      {openId ? <TicketDrawer id={openId} agents={data?.agents ?? []} canWrite={canWrite} onClose={() => setOpenId(null)} onChanged={() => void reload()} /> : null}
      {creating ? (
        <NewTicket
          agents={data?.agents ?? []}
          onClose={() => setCreating(false)}
          onDone={(created) => {
            setCreating(false);
            setNote(w('desk.tk.created', { number: String(created.number).padStart(4, '0') }));
            setOpenId(created.id);
            void reload();
          }}
        />
      ) : null}
    </div>
  );
}

function TicketDrawer({ id, agents, canWrite, onClose, onChanged }: { id: string; agents: { id: string; name: string }[]; canWrite: boolean; onClose: () => void; onChanged: () => void }) {
  const { w, when } = useWords();
  const { data, error, reload } = useLoad<Detail>(`/support/tickets/${id}`);
  const { busy, error: actError, act } = useAct();
  const [reply, setReply] = useState('');
  const [wait, setWait] = useState(true);
  const [noteText, setNoteText] = useState('');
  const [done, setDone] = useState('');
  const refresh = async (message: string) => {
    setDone(message);
    await reload();
    onChanged();
  };
  const patch = async (body: Partial<Pick<Ticket, 'status' | 'priority' | 'category' | 'assigneeId'>>) => {
    if (await act('PATCH', `/support/tickets/${id}`, body)) {
      await refresh(w('desk.tk.saved'));
    }
  };
  const send = async () => {
    const result = await act<{ whatsapp: 'SENT' | 'WINDOW_CLOSED' | 'FAILED' }>('POST', `/support/tickets/${id}/replies`, { body: reply.trim(), wait });
    if (result) {
      setReply('');
      await refresh(w(`desk.tk.sent.${result.whatsapp}`));
    }
  };
  const addNote = async () => {
    if (await act('POST', `/support/tickets/${id}/notes`, { body: noteText.trim() })) {
      setNoteText('');
      await refresh(w('desk.tk.saved'));
    }
  };
  const thread = (data?.messages ?? []).filter((line) => !line.internal);
  const notes = data?.notes ?? [];

  return (
    <Drawer open title={data ? `${ticketName(data.number)} · ${data.subject}` : '…'} lead={data ? `${data.name} · ${maskPhone(data.phone)} · ${w('desk.tk.opened', { when: when(data.at) })}` : undefined} closeLabel={w('desk.tk.close')} onClose={onClose}>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {data ? (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3">
            <SelectField label={w('desk.tk.col.status')} disabled={!canWrite || busy} value={data.status} onChange={(event) => void patch({ status: event.target.value as Status })} options={STATUSES.map((value) => ({ value, label: w(`desk.tk.st.${value}`) }))} />
            <SelectField label={w('desk.tk.col.priority')} disabled={!canWrite || busy} value={data.priority} onChange={(event) => void patch({ priority: event.target.value as Priority })} options={PRIORITIES.map((value) => ({ value, label: w(`desk.tk.pri.${value}`) }))} />
            <SelectField label={w('desk.tk.col.category')} disabled={!canWrite || busy} value={data.category} onChange={(event) => void patch({ category: event.target.value as Category })} options={CATEGORIES.map((value) => ({ value, label: w(`desk.tk.cat.${value}`) }))} />
            <SelectField
              label={w('desk.tk.col.owner')}
              disabled={!canWrite || busy}
              value={data.assigneeId ?? ''}
              onChange={(event) => void patch({ assigneeId: event.target.value || null })}
              options={[{ value: '', label: w('desk.tk.nobody') }, ...agents.map((agent) => ({ value: agent.id, label: agent.name }))]}
            />
          </div>
          <Link href={`/customers/${data.customerId}`} className={buttons.link}>{w('desk.tk.profile')}</Link>
          {done ? <Notice tone="success">{done}</Notice> : null}
          {actError ? <Notice tone="danger">{actError}</Notice> : null}
          <section>
            <div className="mb-2 flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-[#0E2218]">{w('desk.tk.thread')}</h3>
              <Badge tone={data.windowOpen ? 'success' : 'neutral'}>{w(data.windowOpen ? 'desk.tk.windowOpen' : 'desk.tk.windowClosed')}</Badge>
            </div>
            {thread.length === 0 ? <p className="text-sm text-[#4A5A52]">{w('desk.tk.noThread')}</p> : null}
            <ul className="space-y-2">
              {thread.map((line) => (
                <li key={line.id} className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${line.from === 'STAFF' ? 'ms-auto bg-[#E8F3EC] text-[#0A4026]' : 'bg-[#F1F4F2] text-[#0E2218]'}`}>
                  <div className="whitespace-pre-wrap"><MessageBody body={line.body} className="" /></div>
                  <p className="mt-1 text-xs text-[#4A5A52]">{line.from === 'STAFF' ? line.author : w('desk.tk.from.CUSTOMER')} · {when(line.at)}</p>
                </li>
              ))}
            </ul>
          </section>
          {canWrite && data.status !== 'CLOSED' ? (
            <section className="space-y-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-[#0E2218]">{w('desk.tk.reply')}</span>
                <textarea className={area} rows={3} maxLength={4000} value={reply} onChange={(event) => setReply(event.target.value)} />
              </label>
              <p className="text-xs text-[#4A5A52]">{w('desk.tk.replyHint')}</p>
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-sm text-[#0E2218]">
                  <Toggle checked={wait} onChange={setWait} label={w('desk.tk.wait')} />
                  {w('desk.tk.wait')}
                </span>
                <button type="button" className={buttons.primary} disabled={busy || !reply.trim()} onClick={() => void send()}>{w('desk.tk.send')}</button>
              </div>
            </section>
          ) : null}
          <section className="space-y-2 border-t border-[#E2E9E5] pt-4">
            <h3 className="text-sm font-semibold text-[#0E2218]">{w('desk.tk.notes')}</h3>
            {notes.length === 0 ? <p className="text-sm text-[#4A5A52]">{w('desk.tk.noNotes')}</p> : null}
            <ul className="space-y-2">
              {notes.map((line) => (
                <li key={line.id} className="rounded-xl border border-[#F3E3B5] bg-[#FFFBEB] px-3 py-2 text-sm text-[#0E2218]">
                  <p className="whitespace-pre-wrap">{line.body}</p>
                  <p className="mt-1 text-xs text-[#4A5A52]">{line.author} · {when(line.at)}</p>
                </li>
              ))}
            </ul>
            {canWrite ? (
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <TextField label={w('desk.tk.note')} value={noteText} maxLength={4000} onChange={(event) => setNoteText(event.target.value)} />
                </div>
                <button type="button" className={buttons.secondary} disabled={busy || !noteText.trim()} onClick={() => void addNote()}>{w('desk.tk.addNote')}</button>
              </div>
            ) : null}
          </section>
        </div>
      ) : null}
    </Drawer>
  );
}

type Found = { id: string; name: string; phone: string; status: string };

function NewTicket({ agents, onClose, onDone }: { agents: { id: string; name: string }[]; onClose: () => void; onDone: (created: { id: string; number: number }) => void }) {
  const { w } = useWords();
  const { busy, error, act } = useAct();
  const { session } = useSession();
  const [query, setQuery] = useState('');
  const [q, setQ] = useState('');
  const [customer, setCustomer] = useState<Found | null>(null);
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<Category>('MISSED_DELIVERY');
  const [priority, setPriority] = useState<Priority>('NORMAL');
  const [body, setBody] = useState('');
  const mine = agents.some((agent) => agent.id === session?.user.id) ? (session?.user.id ?? '') : '';
  const [owner, setOwner] = useState(mine);
  useEffect(() => {
    const timer = setTimeout(() => setQ(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);
  const found = useLoad<{ rows: Found[] }>(!customer && q.length >= 2 ? `/customers?q=${encodeURIComponent(q)}&size=8` : null);
  const people = (found.data?.rows ?? []).filter((row) => row.status !== 'LEAD');
  const create = async () => {
    if (!customer) {
      return;
    }
    const result = await act<{ id: string; number: number }>('POST', '/support/tickets', {
      customerId: customer.id,
      subject: subject.trim(),
      category,
      priority,
      body: body.trim(),
      ...(owner ? { assigneeId: owner } : {}),
    });
    if (result) {
      onDone(result);
    }
  };
  return (
    <Drawer
      open
      title={w('desk.tk.newTitle')}
      closeLabel={w('desk.tk.cancel')}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={buttons.secondary} onClick={onClose}>{w('desk.tk.cancel')}</button>
          <button type="button" className={buttons.primary} disabled={busy || !customer || !subject.trim() || !body.trim()} onClick={() => void create()}>{w('desk.tk.create')}</button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <span className="mb-1.5 block text-xs font-semibold text-[#0E2218]">{w('desk.tk.customer')}</span>
          {customer ? (
            <div className="flex items-center justify-between rounded-xl border border-[#E2E9E5] px-3 py-2 text-sm">
              <span><span className="font-semibold">{customer.name}</span> · {maskPhone(customer.phone)}</span>
              <button type="button" className={buttons.link} onClick={() => setCustomer(null)}>{w('desk.tk.change')}</button>
            </div>
          ) : (
            <>
              <input className={control} aria-label={w('desk.tk.customer')} placeholder={w('desk.tk.findCustomer')} value={query} onChange={(event) => setQuery(event.target.value)} />
              {people.length > 0 ? (
                <ul className="mt-1 divide-y divide-[#F1F4F2] rounded-xl border border-[#E2E9E5]">
                  {people.map((row) => (
                    <li key={row.id}>
                      <button type="button" className="w-full px-3 py-2 text-start text-sm hover:bg-[#F6F8F7]" onClick={() => setCustomer(row)}>
                        <span className="font-semibold">{row.name}</span> <span className="text-[#4A5A52]">· {maskPhone(row.phone)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          )}
        </div>
        <TextField label={w('desk.tk.subject')} value={subject} maxLength={200} onChange={(event) => setSubject(event.target.value)} />
        <div className="grid grid-cols-2 gap-3">
          <SelectField label={w('desk.tk.col.category')} value={category} onChange={(event) => setCategory(event.target.value as Category)} options={CATEGORIES.map((value) => ({ value, label: w(`desk.tk.cat.${value}`) }))} />
          <SelectField label={w('desk.tk.col.priority')} value={priority} onChange={(event) => setPriority(event.target.value as Priority)} options={PRIORITIES.map((value) => ({ value, label: w(`desk.tk.pri.${value}`) }))} />
        </div>
        <SelectField label={w('desk.tk.col.owner')} value={owner} onChange={(event) => setOwner(event.target.value)} options={[{ value: '', label: w('desk.tk.nobody') }, ...agents.map((agent) => ({ value: agent.id, label: agent.name }))]} />
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-[#0E2218]">{w('desk.tk.details')}</span>
          <textarea className={area} rows={4} maxLength={4000} value={body} onChange={(event) => setBody(event.target.value)} />
        </label>
        {error ? <Notice tone="danger">{error}</Notice> : null}
      </div>
    </Drawer>
  );
}
