import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  workers: 2,
  reporter: [['list']],
  snapshotPathTemplate: '{testDir}/ekran/{arg}{ext}',
  // Yazı tipi projeyle gelir; küçük kenar yumuşatma farkları için pay bırakılır.
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.02, animations: 'disabled' } },
  use: {
    baseURL: 'http://localhost:3100', locale: 'tr-TR', timezoneId: 'Europe/Istanbul', viewport: { width: 1280, height: 800 },
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
  webServer: { command: 'node dev.mjs', port: 3100, env: { PORT: '3100', GROQ_API_KEY: '', LLM_API_KEY: '' }, reuseExistingServer: false },
});
