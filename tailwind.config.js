/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    './app/**/*.{js,ts,jsx,tsx}',
    './components/**/*.{js,ts,jsx,tsx}',
    './lib/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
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
      },
      fontFamily: {
        inter: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      },
      borderRadius: {
        'xl': '24px',
        '2xl': '32px',
        'full': '9999px',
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
