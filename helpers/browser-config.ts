import type { Page } from '@playwright/test';

export const sauceDemoUrl = 'https://www.saucedemo.com';
export const viewport = { width: 1280, height: 850 };
export const testIdAttribute = 'data-test';
export const proxy = process.env.PW_PROXY ? { server: process.env.PW_PROXY } : undefined;
export const launchOptions = { executablePath: process.env.PW_CHROMIUM_PATH };

const allowedOrigins = new Set([
  sauceDemoUrl,
  'https://fonts.googleapis.com',
  'https://fonts.gstatic.com',
]);

// Only load storefront and font resources while exercising the public demo.
export async function restrictDemoRequests(page: Page) {
  await page.route('**/*', (route) =>
    allowedOrigins.has(new URL(route.request().url()).origin) ? route.continue() : route.abort(),
  );
}
