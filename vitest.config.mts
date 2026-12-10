import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const rootDir = path.resolve(import.meta.dirname);

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      'bun:test': path.resolve(rootDir, 'tests/setup/bun-test-shim.ts'),
      'node:test': path.resolve(rootDir, 'tests/setup/bun-test-shim.ts'),
      '@/app': path.resolve(rootDir, 'src/app'),
      '@/components': path.resolve(rootDir, 'src/components'),
      '@/modules': path.resolve(rootDir, 'src/modules'),
      '@/lib': path.resolve(rootDir, 'src/lib'),
      '@/config': path.resolve(rootDir, 'src/config'),
      '@/constants': path.resolve(rootDir, 'src/constants'),
      '@/content': path.resolve(rootDir, 'src/content'),
      '@/hooks': path.resolve(rootDir, 'src/hooks'),
      '@/types': path.resolve(rootDir, 'src/types'),
      '@/data': path.resolve(rootDir, 'src/data'),
      '@': path.resolve(rootDir, 'src'),
    },
  },
  test: {
    globals: false,
    environment: 'node',
    setupFiles: ['./vitest.setup.ts'],
    include: [
      'src/**/*.test.ts',
      'src/**/*.test.tsx',
      'tests/unit/**/*.test.ts',
      'tests/unit/**/*.test.tsx',
      'tests/integration/**/*.test.ts',
    ],
    exclude: ['node_modules', '.next', 'tests/e2e/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov', 'json-summary'],
      reportsDirectory: './coverage',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.d.ts', 'src/**/__tests__/**', 'src/app/**/loading.tsx'],
    },
  },
});
