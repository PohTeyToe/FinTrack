// FinTrack design tokens
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#1a1446',
        muted: '#5b5680',
        rule: '#d8d5e8',
        wash: '#f3f1fa',
        paper: '#ffffff',
        table: '#ff6a3d',
        gain: '#0a7446',
        loss: '#c1261b',
        stamp: '#900b05',
      },
      fontFamily: {
        sans: ['Archivo', 'Arial', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
