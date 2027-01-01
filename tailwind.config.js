/**
 * @type {import('tailwindcss').Config}
 *
 * Colours read the CSS variables declared in app/globals.css (channel form, so
 * `bg-card/90` still works), which is what lets the dark block there flip every
 * utility at once. Do not paste hex values back in here: a token change belongs
 * in globals.css and lib/design-tokens.ts.
 */
module.exports = {
  darkMode: 'media',
  content: [
    './app/**/*.{js,ts,jsx,tsx}',
    './components/**/*.{js,ts,jsx,tsx}',
    './lib/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        ink: 'rgb(var(--ink-rgb) / <alpha-value>)',
        'ink-muted': 'rgb(var(--ink-muted-rgb) / <alpha-value>)',
        accent: 'rgb(var(--accent-rgb) / <alpha-value>)',
        'accent-dark': 'rgb(var(--accent-dark-rgb) / <alpha-value>)',
        'accent-soft': 'rgb(var(--accent-soft-rgb) / <alpha-value>)',
        cream: 'rgb(var(--bg-cream-rgb) / <alpha-value>)',
        card: 'rgb(var(--bg-card-rgb) / <alpha-value>)',
        veg: 'rgb(var(--veg-rgb) / <alpha-value>)',
        nonveg: 'rgb(var(--nonveg-rgb) / <alpha-value>)',
        line: 'rgb(var(--line-rgb) / <alpha-value>)',
        bg: 'rgb(var(--bg-rgb) / <alpha-value>)',
        strip: 'rgb(var(--strip-rgb) / <alpha-value>)',
        star: 'rgb(var(--star-rgb) / <alpha-value>)',
        verified: 'rgb(var(--verified-rgb) / <alpha-value>)',
        danger: 'rgb(var(--danger-rgb) / <alpha-value>)',
        hero: 'rgb(var(--hero-rgb) / <alpha-value>)',
        'hero-ink': 'rgb(var(--hero-ink-rgb) / <alpha-value>)',
        selected: 'rgb(var(--selected-rgb) / <alpha-value>)',
        'selected-ink': 'rgb(var(--selected-ink-rgb) / <alpha-value>)',
      },
      fontFamily: {
        inter: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(35, 27, 22, 0.03), 0 10px 24px -18px rgba(35, 27, 22, 0.28)',
        nav: '0 -1px 0 rgba(35, 27, 22, 0.06), 0 -10px 24px -18px rgba(35, 27, 22, 0.22)',
      },
      animation: {
        'scan-move': 'scanMove 1.6s ease-in-out infinite',
      },
      keyframes: {
        scanMove: {
          '0%': { top: '10%' },
          '50%': { top: '88%' },
          '100%': { top: '10%' },
        },
      },
    },
  },
  plugins: [],
};
