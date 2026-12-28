import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@cookies/shared': fileURLToPath(new URL('../../packages/shared/src/index.ts', import.meta.url)),
    },
  },
  esbuild: { jsx: 'automatic' },
  // Tes tidak butuh PostCSS/Tailwind
  css: { postcss: {} },
  test: { environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'] },
});
