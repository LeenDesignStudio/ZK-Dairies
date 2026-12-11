import { direction, type Locale } from '@zk/i18n';
import { AlignProvider, page } from '@zk/mobile-ui';
import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';

export function Page({ locale, children }: { locale: Locale; children: ReactNode }) {
  const rtl = direction(locale) === 'rtl';
  return (
    <AlignProvider locale={locale}>
      <View style={{ flex: 1, backgroundColor: page }}>
        <ScrollView contentContainerStyle={{ alignItems: 'center', flexGrow: 1 }}>
          <View
            style={{ width: '100%', maxWidth: 480, padding: 24, direction: rtl ? 'rtl' : 'ltr' }}
          >
            {children}
          </View>
        </ScrollView>
      </View>
    </AlignProvider>
  );
}
