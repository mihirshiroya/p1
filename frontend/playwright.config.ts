import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 300000,
  expect: { timeout: 15000 },
  use: {
    baseURL: process.env.DEVFORGE_URL || 'http://127.0.0.1:5173',
    launchOptions: { executablePath: process.env.CHROME },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
})
