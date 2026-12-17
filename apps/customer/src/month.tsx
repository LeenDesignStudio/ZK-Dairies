import { IconButton, Row, Sheet, Txt, brand, ink, muted, soft, tint, white, faint } from '@zk/mobile-ui';
import { direction } from '@zk/i18n';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { shiftIso, todayIso } from './days';
import { useWords } from './ui';
import { dayText, monthText, weekdayText } from './words';

/** Whole weeks, Monday first, that cover a month such as "2026-12". */
export function weeksOf(month: string): string[][] {
  const first = `${month}-01`;
  const weekday = new Date(`${first}T00:00:00Z`).getUTCDay() || 7;
  let cursor = shiftIso(first, 1 - weekday);
  const weeks: string[][] = [];
  do {
    weeks.push(Array.from({ length: 7 }, (_, index) => shiftIso(cursor, index)));
    cursor = shiftIso(cursor, 7);
  } while (cursor.slice(0, 7) === month);
  return weeks;
}

export function shiftMonth(month: string, by: number): string {
  const [year = 2026, number = 1] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 1 + by, 1)).toISOString().slice(0, 7);
}

/** The month grid on the calendar screen and in date choices. `dot` marks what happened that day. */
export function MonthGrid({ month, onMonth, selected, onSelect, dot, min }: { month: string; onMonth: (month: string) => void; selected: string | null; onSelect: (iso: string) => void; dot?: (iso: string) => string | null; min?: string }) {
  const { locale, w } = useWords();
  const weeks = weeksOf(month);
  const rtl = direction(locale) === 'rtl';
  const today = todayIso();
  return (
    <View style={{ gap: 4 }}>
      <Row>
        <IconButton bare icon={rtl ? ChevronRight : ChevronLeft} label={w('cust.cal.previous')} onPress={() => onMonth(shiftMonth(month, -1))} />
        <View style={{ flex: 1 }}>
          <Txt v="strong" center>{monthText(locale, month)}</Txt>
        </View>
        <IconButton bare icon={rtl ? ChevronLeft : ChevronRight} label={w('cust.cal.next')} onPress={() => onMonth(shiftMonth(month, 1))} />
      </Row>
      <View style={{ flexDirection: 'row' }}>
        {(weeks[0] ?? []).map((iso) => (
          <View key={iso} style={{ flex: 1 }}>
            <Txt v="caption" center>{weekdayText(locale, iso, locale === 'ur' ? 'short' : 'narrow')}</Txt>
          </View>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0]} style={{ flexDirection: 'row' }}>
          {week.map((iso) => {
            const on = iso === selected;
            const off = min !== undefined && iso < min;
            const outside = iso.slice(0, 7) !== month;
            const mark = dot?.(iso) ?? null;
            return (
              <Pressable
                key={iso}
                accessibilityRole="button"
                accessibilityLabel={dayText(locale, iso, true)}
                accessibilityState={{ selected: on, disabled: off }}
                testID={`day-${iso}`}
                disabled={off}
                onPress={() => onSelect(iso)}
                style={{ flex: 1, height: 46, alignItems: 'center', justifyContent: 'center' }}
              >
                <View style={{ width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? brand : iso === today ? tint : mark ? soft : 'transparent' }}>
                  <Txt v="strong" center color={on ? white : off || outside ? faint : ink} style={{ fontSize: 14 }}>{String(Number(iso.slice(8)))}</Txt>
                  <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: mark && !on ? mark : 'transparent' }} />
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

export function DaySheet({ open, onClose, title, value, min, onPick }: { open: boolean; onClose: () => void; title: string; value: string; min: string; onPick: (iso: string) => void }) {
  const { locale, w } = useWords();
  const [month, setMonth] = useState(value.slice(0, 7));
  return (
    <Sheet open={open} onClose={onClose} title={title} locale={locale} closeLabel={w('cust.common.close')}>
      <MonthGrid
        month={month}
        onMonth={setMonth}
        selected={value}
        min={min}
        onSelect={(iso) => {
          onPick(iso);
          onClose();
        }}
      />
      <Txt v="caption" color={muted}>{dayText(locale, value, true)}</Txt>
    </Sheet>
  );
}
