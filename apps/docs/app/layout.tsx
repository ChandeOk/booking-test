import '@fontsource-variable/plus-jakarta-sans';
import './global.css';
import { RootProvider } from 'fumadocs-ui/provider/next';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { appName } from '@/lib/shared';

export const metadata: Metadata = {
  title: { default: `${appName} — документация`, template: `%s | ${appName}` },
  description: 'Документация прототипа платформы онлайн-бронирования и управления арендой залов',
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru" className="font-sans" suppressHydrationWarning>
      <body className="flex min-h-screen flex-col">
        <RootProvider>{children}</RootProvider>
      </body>
    </html>
  );
}
