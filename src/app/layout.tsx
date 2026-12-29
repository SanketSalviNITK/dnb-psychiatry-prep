import type { Metadata, Viewport } from 'next';
import { CapacitorBackHandler } from '@/components/common/CapacitorBackHandler';
import { KbBootProvider } from '@/components/common/KbBootProvider';
import { ThemeProvider } from '@/components/common/ThemeProvider';
import { withBasePath } from '@/lib/base-path';
import './globals.css';

export const metadata: Metadata = {
  title: 'DNB Psychiatry Prep',
  description:
    'Focused exam practice for Indian NBEMS DNB Psychiatry trainees — essays, timed stations, medico-legal guides, and ward revision cards.',
  icons: {
    icon: [
      {
        url: withBasePath('/icons/icon-192.png'),
        sizes: '192x192',
        type: 'image/png',
      },
      {
        url: withBasePath('/icons/icon-512.png'),
        sizes: '512x512',
        type: 'image/png',
      },
    ],
    apple: [
      {
        url: withBasePath('/icons/icon-192.png'),
        sizes: '192x192',
        type: 'image/png',
      },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'DNB Psychiatry Prep',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F6F8F6' },
    { media: '(prefers-color-scheme: dark)', color: '#0F171A' },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="atmospheric-mist min-h-screen bg-[var(--bg)] text-[var(--text)] antialiased">
        <ThemeProvider>
          <CapacitorBackHandler />
          <KbBootProvider>{children}</KbBootProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
