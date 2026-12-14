import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./site/src/test/setup.ts'],
    include: ['site/src/**/*.test.{ts,tsx,jsx}', 'worker/**/*.test.ts'],
  },
});
