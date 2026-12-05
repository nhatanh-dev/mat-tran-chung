import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  outputDir: 'test-results',
  reporter: 'list',
  use: { baseURL: 'http://localhost:5173' },
  projects: [
    { name: 'e2e', testDir: 'tests/e2e', use: { ...devices['Desktop Chrome'] } },
    // Kịch bản MC trọn vẹn (M4): chạy riêng, nặng (5 trang WebGL + 24 bot Firebase).
    { name: 'runbook', testDir: 'tests/runbook', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'visual',
      testDir: 'tests/visual',
      // Dùng GPU thật nếu có (không có thì Chromium tự lùi về SwiftShader).
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: { args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] },
      },
    },
  ],
  webServer: {
    command: 'npm run dev -- --port 5173 --strictPort',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
  },
});
