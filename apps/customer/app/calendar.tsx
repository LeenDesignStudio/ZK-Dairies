import { t } from '@zk/i18n';
import { AppBar, Badge, color, Row, Shell, T } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import { loadStops } from '../src/client';
import { statusLabel } from '../src/labels';
import { useAuthed } from '../src/load';
import { useLocale } from '../src/locale';
import { dayLabel } from '../src/pieces';
import { qtyText, slotLabel, toneFor } from '../src/ui';

// Delivery history and upcoming stops, reached from Track
export default function CalendarScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const { data: rows, error } = useAuthed(loadStops);

  return (
    <Shell
      locale={locale}
      bar={
        <AppBar
          title={t(locale, 'app.nav.calendar')}
          onBack={() => router.back()}
          backLabel={t(locale, 'app.back')}
        />
      }
    >
      {rows && rows.length === 0 ? (
        <T size={14} tint="muted">
          {t(locale, 'app.noDelivery')}
        </T>
      ) : null}
      {rows && rows.length > 0 ? (
        <View
          style={{
            backgroundColor: color.white,
            borderWidth: 1,
            borderColor: color.line,
            borderRadius: 14,
            overflow: 'hidden',
          }}
        >
          {rows.map((row, index) => (
            <Pressable
              key={row.id}
              accessibilityRole="link"
              onPress={() => router.push(`/delivery/${row.id}`)}
            >
              <Row
                gap={12}
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                  borderBottomWidth: index === rows.length - 1 ? 0 : 1,
                  borderBottomColor: color.subtle,
                }}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <T f="semibold" size={14}>
                    {dayLabel(locale, row.date)}
                  </T>
                  <T size={12} tint="muted">
                    {`${qtyText(row.qty, '', row.product)} · ${slotLabel(locale, row.slot)}`}
                  </T>
                </View>
                <Badge label={statusLabel(locale, row.status)} tone={toneFor(row.status)} />
              </Row>
            </Pressable>
          ))}
        </View>
      ) : null}
      {error.length > 0 ? (
        <T size={13} tint="danger">
          {error}
        </T>
      ) : null}
    </Shell>
  );
}
