import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './e2e', workers: 1, fullyParallel: false, timeout: 90000,
  reporter: 'list', use: {
    baseURL: 'http://127.0.0.1:5180', headless: true, actionTimeout: 10000,
    launchOptions: {
      ...(process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {}),
      args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
    },
    permissions: ['camera', 'microphone'],
    // No trace/video: authentication, OTP and SDP must not enter retained artifacts.
    trace: 'off', video: 'off', screenshot: 'off',
  },
});
