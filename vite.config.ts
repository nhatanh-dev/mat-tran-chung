import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Đường dẫn tương đối: chạy được ở GitHub Pages dưới /{repo}/ mà không cần biết tên repo (ADR-9).
  base: './',
  build: {
    rollupOptions: {
      input: {
        player: resolve(import.meta.dirname, 'index.html'),
        host: resolve(import.meta.dirname, 'host.html'),
      },
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    // Test rules cần emulator: chạy riêng bằng npm run test:rules.
    exclude: ['tests/rules/**', 'node_modules/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      include: ['src/engine/**/*.ts'],
      thresholds: { lines: 90 },
    },
  },
});
