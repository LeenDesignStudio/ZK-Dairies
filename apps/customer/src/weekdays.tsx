import { Chips, Txt } from '@zk/mobile-ui';
import { View } from 'react-native';
import { shiftIso } from './days';
import { useWords } from './ui';
import { weekdayText } from './words';

// A Monday, used only to name the days.
const MONDAY = '2026-01-05';

/** 1 is Monday and 7 is Sunday, as saved on the plan. */
export function Weekdays({ value, onChange }: { value: readonly number[]; onChange: (days: number[]) => void }) {
  const { locale, w } = useWords();
  return (
    <View style={{ gap: 6 }}>
      <Txt v="label">{w('cust.new.days')}</Txt>
      <Chips
        even
        options={[1, 2, 3, 4, 5, 6, 7].map((day) => ({ value: String(day), label: weekdayText(locale, shiftIso(MONDAY, day - 1)) }))}
        selected={value.map(String)}
        onToggle={(picked) => {
          const day = Number(picked);
          onChange(value.includes(day) ? value.filter((item) => item !== day) : [...value, day].sort((a, b) => a - b));
        }}
      />
      {value.length === 0 ? <Txt v="caption">{w('cust.new.daysNeeded')}</Txt> : null}
    </View>
  );
}
