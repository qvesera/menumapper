import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';

export default defineConfig([
  ...nextVitals,
  {
    rules: {
      // Mount-time localStorage reads (guest device id, remembered table) intentionally
      // hydrate state inside an effect — safe, one-shot, guarded by typeof window.
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
  globalIgnores([
    '.next/**',
    '.netlify/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    // plain-node scripts and SQL/config aren't part of the Next app
    'scripts/**',
    'supabase/**',
  ]),
]);
