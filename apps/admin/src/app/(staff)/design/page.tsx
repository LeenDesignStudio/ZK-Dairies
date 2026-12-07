'use client';

import {
  DataTable,
  DateRangePicker,
  SelectField,
  Stack,
  StatusBadge,
  TextField,
  type DataColumn,
  type DataSort,
} from '@zk/ui';
import { useMemo, useState } from 'react';
import { useLocale } from '@/lib/locale';

type Status = 'active' | 'paused' | 'ended';

type DeliveryRow = {
  id: string;
  customer: string;
  zone: string;
  status: Status;
  date: string;
};

const zones = ['DHA', 'Gulberg', 'Model Town'];
const statuses: Status[] = ['active', 'paused', 'ended'];
const pageSize = 10;

const sample: DeliveryRow[] = Array.from({ length: 25 }, (_, index) => ({
  id: String(index + 1),
  customer: `Customer ${index + 1}`,
  zone: zones[index % zones.length] ?? 'DHA',
  status: statuses[index % statuses.length] ?? 'active',
  date: `2026-03-${String((index % 10) + 1).padStart(2, '0')}`,
}));

export default function DesignPage() {
  const { t } = useLocale();
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<DataSort | null>(null);
  const [zone, setZone] = useState('');
  const [status, setStatus] = useState('');
  const [range, setRange] = useState({ from: '', to: '' });
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [formZone, setFormZone] = useState('DHA');

  const filtered = useMemo(() => {
    const matched = sample.filter((row) => {
      if (zone && row.zone !== zone) {
        return false;
      }
      if (status && row.status !== status) {
        return false;
      }
      if (range.from && row.date < range.from) {
        return false;
      }
      if (range.to && row.date > range.to) {
        return false;
      }
      return true;
    });
    if (!sort) {
      return matched;
    }
    return [...matched].sort((left, right) => {
      const leftValue = left[sort.id as keyof DeliveryRow];
      const rightValue = right[sort.id as keyof DeliveryRow];
      const compared = String(leftValue).localeCompare(String(rightValue));
      return sort.desc ? -compared : compared;
    });
  }, [range.from, range.to, sort, status, zone]);

  const statusLabel = (value: Status): string => {
    if (value === 'active') {
      return t('admin.status.active');
    }
    if (value === 'paused') {
      return t('admin.status.paused');
    }
    return t('admin.status.ended');
  };

  const columns: DataColumn<DeliveryRow>[] = [
    {
      id: 'customer',
      header: t('admin.design.customer'),
      cell: (row) => row.customer,
      csv: (row) => row.customer,
      sortable: true,
    },
    {
      id: 'zone',
      header: t('admin.design.zone'),
      cell: (row) => row.zone,
      csv: (row) => row.zone,
      sortable: true,
    },
    {
      id: 'status',
      header: t('admin.design.status'),
      cell: (row) => <StatusBadge status={row.status} label={statusLabel(row.status)} />,
      csv: (row) => statusLabel(row.status),
      sortable: true,
    },
    {
      id: 'date',
      header: t('admin.design.date'),
      cell: (row) => row.date,
      csv: (row) => row.date,
      sortable: true,
    },
  ];

  return (
    <Stack>
      <h1 className="text-3xl font-semibold tracking-tight text-[#0F1B2D]">{t('admin.design.title')}</h1>
      <p className="text-muted-foreground">{t('admin.design.lead')}</p>
      <DataTable
        rows={filtered.slice((page - 1) * pageSize, page * pageSize)}
        columns={columns}
        total={filtered.length}
        page={page}
        pageSize={pageSize}
        sort={sort}
        onPageChange={setPage}
        onSortChange={(next) => {
          setSort(next);
          setPage(1);
        }}
        exportRows={filtered}
        exportName="deliveries.csv"
        labels={{
          previous: t('admin.table.previous'),
          next: t('admin.table.next'),
          page: t('admin.table.page'),
          export: t('admin.table.export'),
          emptyTitle: t('admin.table.empty'),
          emptyDescription: t('admin.table.emptyDetail'),
        }}
        filters={
          <>
            <SelectField
              label={t('admin.design.zone')}
              value={zone}
              onChange={(event) => {
                setZone(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{t('admin.design.all')}</option>
              {zones.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </SelectField>
            <SelectField
              label={t('admin.design.status')}
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{t('admin.design.all')}</option>
              {statuses.map((item) => (
                <option key={item} value={item}>
                  {statusLabel(item)}
                </option>
              ))}
            </SelectField>
            <DateRangePicker
              from={range.from}
              to={range.to}
              fromLabel={t('admin.range.from')}
              toLabel={t('admin.range.to')}
              onChange={(next) => {
                setRange(next);
                setPage(1);
              }}
            />
          </>
        }
      />
      <h2 className="text-lg font-semibold">{t('admin.design.form')}</h2>
      <div className="grid max-w-md gap-3">
        <TextField label={t('admin.form.name')} value={name} onChange={(event) => setName(event.target.value)} />
        <SelectField
          label={t('admin.form.zone')}
          value={formZone}
          onChange={(event) => setFormZone(event.target.value)}
        >
          {zones.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </SelectField>
        <TextField label={t('admin.form.note')} value={note} onChange={(event) => setNote(event.target.value)} />
      </div>
    </Stack>
  );
}
