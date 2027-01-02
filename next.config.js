/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

const nextConfig = {
  reactStrictMode: true,
  experimental: {
    /**
     * Every tab route is `force-dynamic`, and since Next 15 the client router
     * cache keeps dynamic segments for 0 seconds, so the bottom nav refetched the
     * page it had just left and flashed the loading skeleton. 30 seconds of
     * reuse makes a tab switch instant; anything that changes data calls
     * router.refresh(), which bypasses this cache.
     */
    staleTimes: { dynamic: 30, static: 300 },
  },
  async redirects() {
    return [{ source: '/', destination: '/venues', permanent: false }];
  },
  async headers() {
    return [
      {
        // Applies to SSR routes too; netlify.toml covers static files.
        // Drop X-Robots-Tag here at public launch.
        source: '/(.*)',
        headers: securityHeaders,
      },
      { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' }] },
      { source: '/manifest.json', headers: [{ key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' }] },
    ];
  },
};

module.exports = nextConfig;
