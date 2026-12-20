import { defineConfig, devices } from '@playwright/test';

/**
 * Smoke test of the production build. CI runs it in WebKit (closest to iPad Safari).
 * Locally: `npx playwright install webkit` once, then `npm run test:e2e`.
 * Set PW_BROWSER=chromium to use Chromium instead (CHROMIUM_PATH points at a preinstalled one).
 */
const browser = process.env.PW_BROWSER ?? 'webkit';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  use: { baseURL: 'http://localhost:4173', trace: 'off' },
  webServer: { command: 'npm run build && npx vite preview --port 4173 --strictPort', port: 4173, reuseExistingServer: true, timeout: 120_000 },
  projects: [
    browser === 'chromium'
      ? {
          name: 'chromium-ipad',
          use: {
            ...devices['iPad Pro 11 landscape'],
            browserName: 'chromium',
            launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
          },
        }
      : { name: 'webkit-ipad', use: { ...devices['iPad Pro 11 landscape'] } },
  ],
});
