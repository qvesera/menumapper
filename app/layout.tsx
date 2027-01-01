import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import { ServiceWorkerRegister } from '@/components/ServiceWorkerRegister';
import './globals.css';

const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' });

/**
 * Open Graph and Twitter tags need absolute URLs, so the preview image resolves
 * against a known origin. NEXT_PUBLIC_SITE_URL wins; Netlify's build-time URL
 * is the fallback; without either, Next falls back to localhost in dev.
 */
const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.URL ? `https://${process.env.URL}` : undefined);

export const metadata: Metadata = {
  metadataBase: siteUrl ? new URL(siteUrl) : undefined,
  title: 'DishLog: Menu Checklist & Shared Table',
  description: 'Discover venue menus, check off dishes, rate and note them, and split a shared table bill.',
  manifest: '/manifest.json',
  icons: [
    { rel: 'icon', type: 'image/png', sizes: '192x192', url: '/icons/icon-192.png' },
    { rel: 'icon', type: 'image/png', sizes: '512x512', url: '/icons/icon-512.png' },
  ],
  openGraph: {
    title: 'DishLog: Menu Checklist & Shared Table',
    description: 'Discover venue menus, check off dishes, rate and note them, and split a shared table bill.',
    type: 'website',
  },
};

export const viewport: Viewport = {
  themeColor: '#C85A32',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // Browser extensions stamp their own attributes onto <html> before React hydrates
    // (Metastream Remote adds data-extension-id and friends), which React reports as a
    // hydration mismatch even though the server HTML carries none of them. This only
    // suppresses attribute and text mismatch warnings for this element, not its children.
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <body className="antialiased">
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
