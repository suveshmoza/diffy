import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { test as base, chromium, type BrowserContext } from '@playwright/test';

// Matches wxt.config `outDir: 'dist'` → production Chrome MV3 build.
const pathToExtension = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../dist/chrome-mv3',
);

export const test = base.extend<{
  context: BrowserContext;
  extensionId: string;
}>({
  // Playwright requires object destructuring for the first fixture arg.
  context: async ({}, use) => {
    // Extensions require a full Chromium (not headless shell). CI wraps this with xvfb-run.
    const context = await chromium.launchPersistentContext('', {
      headless: false,
      args: [
        `--disable-extensions-except=${pathToExtension}`,
        `--load-extension=${pathToExtension}`,
        ...(process.env.CI ? ['--no-sandbox'] : []),
      ],
    });
    await use(context);
    await context.close();
  },
  extensionId: async ({ context }, use) => {
    let background = context.serviceWorkers()[0];
    if (!background) {
      background = await context.waitForEvent('serviceworker');
    }
    const extensionId = new URL(background.url()).host;
    await use(extensionId);
  },
});

export const expect = test.expect;
