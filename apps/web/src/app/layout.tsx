import type { Metadata } from 'next';
import { Anton, Outfit, Rajdhani, Saira_Condensed } from 'next/font/google';
import './globals.css';
import { SesionProvider } from '@/lib/sesion';
import { ToastProvider } from '@/components/ui';
import { Shell } from '@/components/shell';

// Fuentes del manual: Anton (titulares), Rajdhani (etiquetas), Saira Condensed (cifras).
// Glacial Indifference no está en Google Fonts: se usa Outfit, geométrica de trazo similar.
const anton = Anton({ weight: '400', subsets: ['latin'], variable: '--font-anton', display: 'swap' });
const outfit = Outfit({ weight: ['400', '500', '600', '700'], subsets: ['latin'], variable: '--font-outfit', display: 'swap' });
const rajdhani = Rajdhani({ weight: ['600', '700'], subsets: ['latin'], variable: '--font-rajdhani', display: 'swap' });
const saira = Saira_Condensed({ weight: ['700', '800'], subsets: ['latin'], variable: '--font-saira', display: 'swap' });

export const metadata: Metadata = {
  title: 'Exámenes médicos · Hesego Ingeniería',
  description: 'Registro de exámenes médicos ocupacionales y cruce con la IPS',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${anton.variable} ${outfit.variable} ${rajdhani.variable} ${saira.variable}`}>
      <body>
        <ToastProvider>
          <SesionProvider>
            <Shell>{children}</Shell>
          </SesionProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
