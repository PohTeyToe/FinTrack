import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: true,
    // Some go through every day of a year or a minute of the film, frame by frame
    testTimeout: 20_000,
  },
  resolve: {
    alias: {
      '@': '/src',
    },
  },
});
