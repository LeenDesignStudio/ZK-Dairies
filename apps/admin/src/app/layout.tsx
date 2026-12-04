import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { t } from '@zk/i18n';
import { SessionProvider } from '@/lib/session';
import './globals.css';

export const metadata: Metadata = {
  title: t('en', 'admin.title'),
  description: t('en', 'admin.subtitle'),
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
