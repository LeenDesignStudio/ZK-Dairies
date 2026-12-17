'use client';

import { useState } from 'react';
import { useWords } from '@/lib/page';

export type Week = { week: number; from: string; added: number; paused: number };

const SERIES = [
  { key: 'added', label: 'ops.stat.new', color: '#00803A' },
  { key: 'paused', label: 'ops.stat.paused', color: '#B45309' },
] as const;

/** A round number at or above the tallest bar, so the axis has clean steps. */
export function axisTop(largest: number): number {
  if (largest <= 4) {
    return 4;
  }
  const size = 10 ** Math.floor(Math.log10(largest));
  return [1, 2, 4, 8, 10].map((step) => step * size).find((value) => value >= largest) ?? largest;
}

/** New and paused subscribers side by side for each week. Every bar carries its number, so the colours are not needed to read it. */
export function WeeklyChart({ weeks }: { weeks: readonly Week[] }) {
  const { w, day, number } = useWords();
  const [open, setOpen] = useState<number | null>(null);
  const top = axisTop(Math.max(0, ...weeks.flatMap((week) => [week.added, week.paused])));
  const dense = weeks.length > 10;
  return (
    <figure>
      <figcaption className="mb-3 flex gap-5 text-xs text-[#4A5A52]">
        {SERIES.map((series) => (
          <span key={series.key} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px]" style={{ backgroundColor: series.color }} />
            {w(series.label)}
          </span>
        ))}
      </figcaption>
      <div className="flex gap-3" dir="ltr">
        <div className="relative h-52 w-7 text-end text-xs text-[#4A5A52] tabular-nums">
          {[1, 0.5, 0].map((part) => (
            <span key={part} className="absolute end-0 -translate-y-1/2" style={{ top: `${(1 - part) * 100}%` }}>{number(top * part)}</span>
          ))}
        </div>
        <div className="relative h-52 flex-1">
          {[1, 0.5, 0].map((part) => <span key={part} className="absolute inset-x-0 h-px bg-[#E2E9E5]" style={{ top: `${(1 - part) * 100}%` }} />)}
          <div className="absolute inset-0 flex">
            {weeks.map((week, index) => (
              <div
                key={week.from}
                tabIndex={0}
                aria-label={`${w('ops.stat.weekOf', { date: day(week.from) })}: ${w('ops.stat.new')} ${week.added}, ${w('ops.stat.paused')} ${week.paused}`}
                className="relative flex h-full min-w-0 flex-1 items-end justify-center gap-0.5 rounded outline-none hover:bg-[#F6F8F7] focus-visible:bg-[#F6F8F7]"
                onMouseEnter={() => setOpen(index)}
                onMouseLeave={() => setOpen(null)}
                onFocus={() => setOpen(index)}
                onBlur={() => setOpen(null)}
              >
                {SERIES.map((series) => (
                  <span key={series.key} className="flex h-full w-full max-w-6 flex-col justify-end">
                    {dense ? null : <span className="text-center text-xs text-[#0E2218] tabular-nums">{week[series.key] > 0 ? number(week[series.key]) : ''}</span>}
                    <span className="rounded-t" style={{ height: `${(week[series.key] / top) * 100}%`, backgroundColor: series.color }} />
                  </span>
                ))}
                {open === index ? (
                  <span role="status" className={`pointer-events-none absolute top-0 z-10 rounded-lg border border-[#E2E9E5] bg-white px-3 py-2 text-xs whitespace-nowrap shadow-md ${index > weeks.length / 2 ? 'right-full' : 'left-full'}`}>
                    <span className="block font-semibold text-[#0E2218]">{w('ops.stat.weekOf', { date: day(week.from) })}</span>
                    {SERIES.map((series) => (
                      <span key={series.key} className="mt-1 flex items-center gap-1.5 text-[#4A5A52]">
                        <span className="size-2 rounded-[2px]" style={{ backgroundColor: series.color }} />
                        {w(series.label)}
                        <span className="ms-auto ps-3 font-semibold text-[#0E2218] tabular-nums">{number(week[series.key])}</span>
                      </span>
                    ))}
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-2 flex ps-10 text-center text-xs text-[#4A5A52]" dir="ltr">
        {weeks.map((week, index) => <span key={week.from} className="min-w-0 flex-1 truncate">{dense && index % 2 === 1 ? '' : w('ops.stat.week', { week: week.week })}</span>)}
      </div>
    </figure>
  );
}
