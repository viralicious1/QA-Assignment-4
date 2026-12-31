import { defineConfig } from '@playwright/test';
import {
  launchOptions,
  proxy,
  sauceDemoUrl,
  testIdAttribute,
  viewport,
} from './helpers/browser-config';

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
    ['json', { outputFile: 'artifacts/results.json' }],
  ],
  use: {
    testIdAttribute,
    proxy,
    actionTimeout: 15_000,
    navigationTimeout: 45_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'web',
      testDir: './tests/web',
      use: {
        browserName: 'chromium',
        baseURL: sauceDemoUrl,
        serviceWorkers: 'block',
        viewport,
        launchOptions,
      },
    },
    {
      name: 'api',
      testDir: './tests/api',
      use: {
        baseURL: 'https://jsonplaceholder.typicode.com',
        extraHTTPHeaders: { Accept: 'application/json' },
      },
    },
  ],
});
