import type { Metadata, Viewport } from 'next';
import { ReactNode } from 'react';
import { AuthProvider } from '@/lib/auth/AuthContext';
import { SettingsProvider } from '@/lib/settings/SettingsContext';
import { PwaRegister } from '@/components/layout/PwaRegister';
import { ToastProvider } from '@/components/ui/Toast';
import './globals.css';

export const metadata: Metadata = {
  title: 'Duka — Gestion de boutique',
  description: 'Stock, ventes, factures et crédits clients pour les petits commerces. Fonctionne même sans connexion.',
  applicationName: 'Duka',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'Duka' },
  icons: { icon: '/icons/icon-192.png', apple: '/icons/icon-192.png' },
};

export const viewport: Viewport = {
  themeColor: '#0d9488',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
};

// Applique le thème et la langue enregistrés avant le rendu React (évite un flash clair).
const themeScript = `(function(){try{var s=JSON.parse(localStorage.getItem('duka.settings')||'{}');if(s.theme==='dark'){document.documentElement.classList.add('dark');document.documentElement.style.colorScheme='dark';}if(s.language==='en'){document.documentElement.lang='en';}}catch(e){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen font-sans antialiased">
        <SettingsProvider>
          <AuthProvider>
            <PwaRegister />
            <ToastProvider>{children}</ToastProvider>
          </AuthProvider>
        </SettingsProvider>
      </body>
    </html>
  );
}
