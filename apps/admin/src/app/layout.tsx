import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { t } from '@zk/i18n';
import { LocaleProvider } from '@/lib/locale';
import { SessionProvider } from '@/lib/session';
import '@fontsource-variable/inter';
import '@fontsource-variable/plus-jakarta-sans';
import './globals.css';

export const metadata: Metadata = {
  title: t('en', 'admin.title'),
  description: t('en', 'admin.subtitle'),
  icons: { icon: '/icon.png', apple: '/apple-icon.png' },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <LocaleProvider>
          <SessionProvider>{children}</SessionProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
