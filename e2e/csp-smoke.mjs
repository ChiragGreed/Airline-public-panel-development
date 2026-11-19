import { chromium, expect } from '@playwright/test';
const browser = await chromium.launch({
  ...(process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {}),
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
});
try {
  const page = await browser.newPage({ permissions: ['camera', 'microphone'] });
  await page.addInitScript(() => {
    window.cspViolations = [];
    document.addEventListener('securitypolicyviolation', event => {
      window.cspViolations.push(event.effectiveDirective);
    });
  });
  const response = await page.goto(process.env.DOCKER_APP_URL ?? 'https://localhost');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-security-policy']).not.toContain('unsafe-eval');
  await expect(page.getByLabel('Email address')).toBeVisible();
  await expect(page.getByLabel('Login connection status')).toContainText('Camera and microphone access granted');
  expect(await page.evaluate(() => window.cspViolations)).toEqual([]);
  expect(await page.locator('input:not([id]):not([name]), select:not([id]):not([name]), textarea:not([id]):not([name])').count()).toBe(0);
  console.log('PASS: strict CSP without violations and named login fields.');
} finally { await browser.close(); }
