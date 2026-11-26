import path from 'node:path';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@shared': path.resolve(import.meta.dirname, 'api/_shared'),
      '@client': path.resolve(import.meta.dirname, 'client'),
      '@server': path.resolve(import.meta.dirname, 'api/_server'),
    },
  },
  test: {
    globals: false,
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts', 'tests/components/**/*.test.tsx'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'html'],
      include: ['api/_shared/**/*.ts', 'api/_server/**/*.ts', 'client/**/*.ts', 'client/**/*.tsx'],
      exclude: [
        'api/_server/index.ts',
        'client/main.tsx',
        'api/_shared/types.ts',
        'api/_shared/physics.ts',
        '**/*.d.ts',
      ],
      thresholds: {
        lines: 96,
        functions: 94,
        branches: 87,
        statements: 96,
      },
    },
  },
});
