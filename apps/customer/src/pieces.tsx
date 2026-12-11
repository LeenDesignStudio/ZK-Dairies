import { t, type Locale } from '@zk/i18n';
import { Btn, color, Icon, Input, Sheet, T } from '@zk/mobile-ui';
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { shiftIso } from './days';

export function dayLabel(locale: Locale, iso: string, withWeekday = true): string {
  const date = new Date(`${iso}T00:00:00Z`);
  return new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', {
    weekday: withWeekday ? 'short' : undefined,
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(date);
}

/** A read-only field that opens a list of upcoming days, as the design's date fields. */
export function DateField({
  locale,
  label,
  value,
  first,
  days = 30,
  onChange,
}: {
  locale: Locale;
  label: string;
  value: string;
  first: string;
  days?: number;
  onChange: (iso: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 4, flex: 1 }}>
      <T f="semibold" size={12} tint="label">
        {label}
      </T>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${dayLabel(locale, value)}`}
        onPress={() => setOpen(true)}
        style={{
          height: 44,
          borderWidth: 1,
          borderColor: color.border,
          borderRadius: 10,
          paddingHorizontal: 12,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          backgroundColor: color.white,
        }}
      >
        <View style={{ flex: 1 }}>
          <T size={15}>{dayLabel(locale, value)}</T>
        </View>
        <Icon name="cal" size={18} />
      </Pressable>
      {open ? (
        <DayPicker
          locale={locale}
          title={label}
          first={first}
          days={days}
          value={value}
          onClose={() => setOpen(false)}
          onPick={(iso) => {
            onChange(iso);
            setOpen(false);
          }}
        />
      ) : null}
    </View>
  );
}

export function DayPicker({
  locale,
  title,
  first,
  days,
  value,
  onPick,
  onClose,
}: {
  locale: Locale;
  title: string;
  first: string;
  days: number;
  value: string;
  onPick: (iso: string) => void;
  onClose: () => void;
}) {
  const list = Array.from({ length: days }, (_, index) => shiftIso(first, index));
  return (
    <Overlay onClose={onClose}>
      <Sheet onClose={onClose}>
        <T f="heading" size={20}>
          {title}
        </T>
        <ScrollView style={{ maxHeight: 320 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {list.map((iso) => {
              const on = iso === value;
              return (
                <Pressable
                  key={iso}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => onPick(iso)}
                  style={{
                    width: '31%',
                    height: 44,
                    borderRadius: 10,
                    borderWidth: on ? 2 : 1,
                    borderColor: on ? color.brand : color.line,
                    backgroundColor: on ? color.soft : color.white,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <T f={on ? 'bold' : 'regular'} size={13} center>
                    {dayLabel(locale, iso)}
                  </T>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </Sheet>
    </Overlay>
  );
}

/** Covers the whole screen, for sheets opened from inside a scrolling body. */
export function Overlay({ children, onClose }: { children: ReactNode; onClose?: () => void }) {
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1 }}>{children}</View>
    </Modal>
  );
}

export function PinSheet({
  locale,
  busy,
  error,
  onSubmit,
  onClose,
}: {
  locale: Locale;
  busy: boolean;
  error: string;
  onSubmit: (pin: string) => void;
  onClose: () => void;
}) {
  const [pin, setPin] = useState('');
  const ok = /^\d{4,6}$/.test(pin);
  return (
    <Overlay onClose={onClose}>
      <Sheet onClose={onClose}>
        <T f="heading" size={22}>
          {t(locale, 'cx.pin.title')}
        </T>
        <T size={14} tint="muted" lh={1.4}>
          {t(locale, 'cx.pin.lead')}
        </T>
        <Input
          label={t(locale, 'app.pin')}
          value={pin}
          onChangeText={(text) => setPin(text.replace(/\D/g, '').slice(0, 6))}
          keyboard="number-pad"
          secure
          autoFocus
          error={error.length > 0 ? error : undefined}
        />
        <Btn
          label={t(locale, 'cx.pin.confirm')}
          disabled={!ok || busy}
          onPress={() => onSubmit(pin)}
        />
      </Sheet>
    </Overlay>
  );
}
