const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: Object.fromEntries([
        'ground', 'surface', 'raised', 'line', 'ink', 'muted', 'accent', 'onaccent',
        'critical', 'high', 'medium', 'low', 'healthy',
      ].map((name) => [name, token(name)])),
      fontFamily: {
        mono: ['"JetBrains Mono"', 'monospace'],
        sans: ['"Space Grotesk"', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
