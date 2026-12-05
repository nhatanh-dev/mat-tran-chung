import { defineConfig } from 'vitest/config';

// Test Security Rules trên Firebase Emulator (npm run test:rules bọc bằng tools/emu/run.ts).
export default defineConfig({
  test: { include: ['tests/rules/**/*.test.ts'], testTimeout: 20_000, fileParallelism: false },
});
