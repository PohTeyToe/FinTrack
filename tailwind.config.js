// FinTrack design tokens
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#1a1446',
        muted: '#5b5680',
        rule: '#cfdbec',
        wash: '#e2edfa',
        page: '#eff6ff',
        paper: '#ffffff',
        table: '#b1d9ff',
        gain: '#0a7446',
        loss: '#c1261b',
      },
      fontFamily: {
        sans: ['Archivo', 'Arial', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
