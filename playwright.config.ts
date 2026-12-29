import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  forbidOnly: true,
  // Public demos. A single worker, no automatic retries and no parallel fan-out.
  workers: 1,
  retries: 0,
  timeout: 75_000,
  expect: { timeout: 10_000 },
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    ['json', { outputFile: 'artifacts/results.json' }]
  ],
  use: {
    testIdAttribute: 'data-test',
    proxy: process.env.PW_PROXY ? { server: process.env.PW_PROXY } : undefined,
    actionTimeout: 15_000,
    navigationTimeout: 45_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  projects: [
    {
      name: 'web',
      testDir: './tests/web',
      use: {
        browserName: 'chromium',
        baseURL: 'https://www.saucedemo.com',
        viewport: { width: 1280, height: 850 },
        launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH }
      }
    },
    {
      name: 'api',
      testDir: './tests/api',
      use: {
        baseURL: 'https://jsonplaceholder.typicode.com',
        extraHTTPHeaders: { Accept: 'application/json' }
      }
    }
  ]
});
