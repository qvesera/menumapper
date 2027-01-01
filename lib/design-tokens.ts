/**
 * Mirror of the CSS variables in app/globals.css and the colours in
 * tailwind.config.js. Keep the three in step when a token changes.
 */
export const designTokens = {
  colors: {
    ink: '#231B16',
    'ink-muted': '#6E6259',
    accent: '#C85A32',
    'accent-dark': '#A64422',
    'accent-soft': '#F9EBE4',
    cream: '#FAF7F2',
    card: '#FFFFFF',
    veg: '#1E7E45',
    nonveg: '#B83227',
    line: '#EBE4DA',
    bg: '#ECE5DC',
    toast: '#231B16',
    sheetBg: '#FFFFFF',
    strip: '#F3ECE3',
    star: '#E59A23',
    verified: '#1E7E45',
    danger: '#B83227',
    focus: '#C85A32',
    scrim: 'rgba(25, 18, 14, 0.52)',
  },
  font: {
    inter: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
  },
  /** Tailwind defaults: lg 8, xl 12, 2xl 16, 3xl 24. */
  radius: {
    inner: '8px',
    control: '12px',
    card: '16px',
    sheet: '24px',
    shell: '32px',
    full: '9999px',
  },
  shadow: {
    card: '0 1px 2px rgba(35, 27, 22, 0.03), 0 10px 24px -18px rgba(35, 27, 22, 0.28)',
    nav: '0 -1px 0 rgba(35, 27, 22, 0.06), 0 -10px 24px -18px rgba(35, 27, 22, 0.22)',
  },
  shellMaxWidth: '440px',
  bottomNavHeight: '56px',
} as const;

export type DesignTokenColor = keyof typeof designTokens.colors;
