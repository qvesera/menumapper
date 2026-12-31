import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' });

export const metadata: Metadata = {
  title: 'DishLog — Menu Checklist & Shared Table',
  description: 'Discover venue menus, check off dishes, rate and note them, and split a shared table bill.',
  manifest: '/manifest.json',
  icons: [
    { rel: 'icon', type: 'image/png', sizes: '192x192', url: '/icons/icon-192.png' },
    { rel: 'icon', type: 'image/png', sizes: '512x512', url: '/icons/icon-512.png' },
  ],
  openGraph: {
    title: 'DishLog — Menu Checklist & Shared Table',
    description: 'Discover venue menus, check off dishes, rate and note them, and split a shared table bill.',
    type: 'website',
  },
};

export const viewport: Viewport = {
  themeColor: '#C85A32',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="antialiased">{children}</body>
      <script
        id="sw-register"
        dangerouslySetInnerHTML={{
          __html: `
            if ('serviceWorker' in navigator) {
              navigator.serviceWorker.register('/sw.js', { scope: '/' });
            }
          `,
        }}
      />
    </html>
  );
}
