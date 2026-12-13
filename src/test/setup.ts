import { beforeEach } from 'vite-plus/test';
import { fakeBrowser } from 'wxt/testing/fake-browser';

beforeEach(() => {
  // In-memory `@webext-core/fake-browser` (via WxtVitest). Clear storage and
  // listeners between tests so browser.storage / runtime stay isolated.
  // https://webext-core.aklinker1.io/fake-browser/reseting-state
  fakeBrowser.reset();
});
