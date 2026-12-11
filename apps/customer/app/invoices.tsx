import { t } from '@zk/i18n';
import { AppBar, Badge, Btn, color, Icon, Row, Shell, T } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { authed, loadBills, statementText } from '../src/client';
import { fault } from '../src/gate';
import { statusLabel } from '../src/labels';
import { useAuthed } from '../src/load';
import { useLocale } from '../src/locale';
import { dayLabel } from '../src/pieces';
import { saveText } from '../src/save';
import { rupees, toneFor } from '../src/ui';

// Invoices and statements, reached from Account
export default function InvoicesScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const { data: rows, error: loadError } = useAuthed(loadBills);
  const [error, setError] = useState('');

  const download = () => {
    setError('');
    void authed(statementText)
      .then((csv) => saveText(csv, 'statement.csv', 'text/csv'))
      .catch((caught: unknown) => setError(fault(caught)));
  };

  return (
    <Shell
      locale={locale}
      bar={
        <AppBar
          title={t(locale, 'cx.acct.invoices')}
          onBack={() => router.back()}
          backLabel={t(locale, 'app.back')}
        />
      }
    >
      <Btn
        label={t(locale, 'cx.wallet.statement')}
        icon="doc"
        kind="soft"
        height={44}
        onPress={download}
      />
      {rows && rows.length === 0 ? (
        <T size={14} tint="muted">
          {t(locale, 'cx.inv.none')}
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
            <Row
              key={row.id}
              gap={12}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 12,
                borderBottomWidth: index === rows.length - 1 ? 0 : 1,
                borderBottomColor: color.subtle,
              }}
            >
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  backgroundColor: color.soft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="doc" size={16} tint="brand" />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <T f="semibold" size={14}>
                  {`${dayLabel(locale, row.from, false)} – ${dayLabel(locale, row.to, false)}`}
                </T>
                <T size={12} tint="muted">
                  {rupees(row.total, locale)}
                </T>
              </View>
              <Badge label={statusLabel(locale, row.status)} tone={toneFor(row.status)} />
            </Row>
          ))}
        </View>
      ) : null}
      {error.length > 0 || loadError.length > 0 ? (
        <T size={13} tint="danger">
          {error || loadError}
        </T>
      ) : null}
    </Shell>
  );
}
