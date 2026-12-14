import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  use: {
    browserName: 'chromium',
    ...(process.platform === 'win32' ? { channel: 'msedge' } : {}),
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'local', use: { baseURL: 'http://127.0.0.1:3100' } },
    { name: 'redis', use: { baseURL: 'http://127.0.0.1:3101' } },
  ],
  webServer: ['local', 'redis'].map((mode, index) => ({
    command: `node tests/start-server.mjs ${mode}`,
    url: `http://127.0.0.1:${3100 + index}`,
    timeout: 120000,
    reuseExistingServer: false,
  })),
});
