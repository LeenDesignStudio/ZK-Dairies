'use client';

import { useState } from 'react';
import { Dialog } from '@/components/dialog';
import { Badge, DataTable, Labeled, Notice, Segmented, SelectField, TextField, buttons, control, type BadgeTone } from '@/components/kit';
import { PageHeader, Panel, StatCard } from '@/components/screen';
import { methodName } from '@/lib/ledger';
import { isoDaysAgo, useAct, useCan, useLoad, useWords } from '@/lib/page';

type Provider = { provider: string; count: number; ledger: number; settled: number | null; fees: number | null; unmatched: number; status: 'NONE' | 'WAITING' | 'MATCHED' | 'UNMATCHED' | 'HANDED_OVER' | 'WITH_RIDERS' };
type Open = { id: string; topUpId: string | null; reference: string; provider: string; customer: string | null; amount: number; seen: 'LEDGER' | 'FILE' | 'AMOUNT' | 'PENDING' };
type View = { date: string; ledger: number; settled: number; unmatched: number; pending: number; providers: Provider[]; open: Open[] };

const TONES: Record<Provider['status'], BadgeTone> = { NONE: 'neutral', WAITING: 'warning', MATCHED: 'success', UNMATCHED: 'danger', HANDED_OVER: 'success', WITH_RIDERS: 'warning' };

export default function GatewayReconciliationPage() {
  const words = useWords();
  const { w, money, number, day } = words;
  const canWrite = useCan('billing.write');
  const days = [1, 2, 3].map(isoDaysAgo);
  const [date, setDate] = useState(days[0] ?? isoDaysAgo(1));
  const { data, error, reload } = useLoad<View>(`/ops/reconciliation?date=${date}`);
  const { busy, error: failed, act } = useAct();
  const [importing, setImporting] = useState(false);
  const [note, setNote] = useState('');
  const plain = (paisa: number | null) => (paisa === null ? '—' : money(paisa).replace(/^PKR\s/, ''));

  const check = async (topUpId: string) => {
    if (await act('POST', `/ops/topups/${topUpId}/check`)) {
      setNote(w('ops.recon.checked'));
      await reload();
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title={w('ops.recon.title')} lead={w('ops.recon.lead')}>
        <Segmented options={days.map((value) => ({ value, label: day(value) }))} value={date} onChange={setDate} />
        {canWrite ? <button type="button" className={buttons.primary} onClick={() => setImporting(true)}>{w('ops.recon.import')}</button> : null}
      </PageHeader>
      {error || failed ? <Notice tone="danger">{error || failed}</Notice> : null}
      {note ? <Notice tone="success">{note}</Notice> : null}
      {data ? (
        <>
          <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label={w('ops.recon.ledger')} value={money(data.ledger)} />
            <StatCard label={w('ops.recon.settled')} value={money(data.settled)} />
            <StatCard label={w('ops.recon.unmatched')} value={number(data.unmatched)} tone={data.unmatched > 0 ? 'amber' : undefined} />
            <StatCard label={w('ops.recon.pending')} value={number(data.pending)} detail={w('ops.recon.auto')} />
          </div>
          <Panel title={w('ops.recon.byProvider')}>
            <DataTable
              rows={data.providers}
              rowKey={(row) => row.provider}
              empty={w('ops.none')}
              columns={[
                { key: 'provider', label: w('ops.recon.provider'), cell: (row) => <span className="font-semibold">{methodName(row.provider, words)}</span> },
                { key: 'count', label: w('ops.recon.count'), end: true, cell: (row) => number(row.count) },
                { key: 'ours', label: w('ops.recon.ours'), end: true, cell: (row) => plain(row.ledger) },
                { key: 'theirs', label: w('ops.recon.theirs'), end: true, cell: (row) => plain(row.settled) },
                { key: 'fees', label: w('ops.recon.fees'), end: true, cell: (row) => plain(row.fees) },
                { key: 'status', label: w('ops.status'), cell: (row) => <Badge tone={TONES[row.status]}>{w(`ops.recon.status.${row.status}`, { count: row.unmatched })}</Badge> },
              ]}
            />
          </Panel>
          <Panel title={w('ops.recon.open')}>
            <DataTable
              rows={data.open}
              rowKey={(row) => row.id}
              empty={w('ops.recon.allMatched')}
              columns={[
                { key: 'ref', label: w('ops.ledger.reference'), cell: (row) => <span dir="ltr" className="font-semibold">{row.reference}</span> },
                { key: 'customer', label: w('ops.customer'), cell: (row) => row.customer ?? '—' },
                { key: 'amount', label: w('ops.amount'), end: true, cell: (row) => money(row.amount) },
                { key: 'seen', label: w('ops.recon.seen'), cell: (row) => <Badge tone={row.seen === 'PENDING' ? 'warning' : 'danger'}>{w(`ops.recon.seen.${row.seen}`)}</Badge> },
                {
                  key: 'action',
                  label: w('ops.recon.action'),
                  cell: (row) =>
                    row.topUpId && canWrite ? (
                      <button type="button" className={buttons.link} disabled={busy} onClick={() => row.topUpId && void check(row.topUpId)}>{w('ops.recon.check')}</button>
                    ) : (
                      <span className="text-[#4A5A52]">{row.seen === 'PENDING' ? w('ops.recon.rechecking') : '—'}</span>
                    ),
                },
              ]}
            />
          </Panel>
        </>
      ) : null}
      {importing ? (
        <ImportFile
          date={date}
          onClose={() => setImporting(false)}
          onDone={(text) => {
            setImporting(false);
            setNote(text);
            void reload();
          }}
        />
      ) : null}
    </div>
  );
}

type Imported = { errors: unknown[]; hits: { flag: string }[] };

function ImportFile({ date, onClose, onDone }: { date: string; onClose: () => void; onDone: (text: string) => void }) {
  const words = useWords();
  const { w } = words;
  const { busy, error, act } = useAct();
  const [gateway, setGateway] = useState('jazzcash');
  const [settled, setSettled] = useState(date);
  const [csv, setCsv] = useState('');
  const send = async () => {
    const result = await act<Imported>('POST', '/ops/settlements', { csv, gateway, date: settled });
    if (result) {
      const read = w('ops.recon.imported', { count: result.hits.filter((hit) => hit.flag !== 'missing').length, matched: result.hits.filter((hit) => hit.flag === 'matched').length });
      onDone(result.errors.length > 0 ? `${read} ${w('ops.recon.lineErrors', { count: result.errors.length })}` : read);
    }
  };
  return (
    <Dialog
      title={w('ops.recon.import')}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={buttons.secondary} onClick={onClose}>{w('ops.cancel')}</button>
          <button type="button" className={buttons.primary} disabled={busy || !csv.trim()} onClick={() => void send()}>{w('ops.recon.import')}</button>
        </>
      }
    >
      <SelectField label={w('ops.recon.provider')} value={gateway} onChange={(event) => setGateway(event.target.value)} options={['jazzcash', 'easypaisa', 'card'].map((value) => ({ value, label: methodName(value, words) }))} />
      <TextField label={w('ops.recon.settledOn')} type="date" value={settled} onChange={(event) => setSettled(event.target.value)} />
      <Labeled label={w('ops.recon.file')}>
        <input type="file" accept=".csv,text/csv" className={`${control} py-2`} onChange={(event) => void event.target.files?.[0]?.text().then(setCsv)} />
      </Labeled>
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </Dialog>
  );
}
