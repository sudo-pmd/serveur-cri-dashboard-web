import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/AppShell';
import './globals.css';

const sans = Inter({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

const mono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'Un serveur sous surveillance — Serveur CRI',
    template: '%s · Un serveur sous surveillance',
  },
  description:
    'Un serveur sous surveillance — Supervision Prédictive & Sécurité du serveur du CRI, École Polytechnique de Thiès (EPT) : détection des anomalies, capteur acoustique ESP32, cybersécurité, RUL et benchmark des modèles.',
  applicationName: 'Un serveur sous surveillance',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#050912',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" className={`${sans.variable} ${mono.variable}`}>
      <body className="min-h-screen font-sans text-slate-200 antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
