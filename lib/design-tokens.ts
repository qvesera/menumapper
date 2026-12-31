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
  },
  font: {
    inter: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
  },
  radius: {
    xl: '24px',
    '2xl': '32px',
    full: '9999px',
  },
  shellMaxWidth: '440px',
} as const;

export type DesignTokenColor = keyof typeof designTokens.colors;
