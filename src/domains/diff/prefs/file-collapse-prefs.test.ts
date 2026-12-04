import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createFileCollapseMatcher,
  DEFAULT_FILE_COLLAPSE_PREFS,
  readFileCollapsePrefs,
  writeFileCollapsePrefs,
} from './file-collapse-prefs.ts';

test('collapses common dependency files at any depth by default', () => {
  const collapse = createFileCollapseMatcher(DEFAULT_FILE_COLLAPSE_PREFS);

  assert.equal(collapse('package-lock.json'), true);
  assert.equal(collapse('apps/web/bun.lock'), true);
  assert.equal(collapse('apps/web/bun.lockb'), true);
  assert.equal(collapse('services/api/go.mod'), true);
  assert.equal(collapse('services/api/go.sum'), true);
  assert.equal(collapse('services/go.work.sum'), true);
  assert.equal(collapse('services/api/vendor/modules.txt'), true);
  assert.equal(
    collapse('apps/ios/App.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved'),
    true,
  );
  assert.equal(collapse('apps/android/gradle/dependency-locks/compileClasspath.lockfile'), true);
  assert.equal(collapse('packages/backend/packages.Backend.lock.json'), true);
  assert.equal(collapse('infra/.terraform.lock.hcl'), true);
  assert.equal(collapse('apps/web/package.json'), false);
  assert.equal(collapse('Cargo.toml'), false);
  assert.equal(collapse('services/go.work'), false);
  assert.equal(collapse('docs/modules.txt'), false);
});

test('supports root anchors, recursive globs, and ordered exceptions to default and user rules', () => {
  const collapse = createFileCollapseMatcher({
    patterns: `${DEFAULT_FILE_COLLAPSE_PREFS.patterns}\n\n# Generated output\n/dist/\n**/*.min.js\n!src/readable.min.js\n!apps/web/bun.lock\n!services/api/go.mod`,
  });

  assert.equal(collapse('dist/assets/index.js'), true);
  assert.equal(collapse('apps/web/dist/index.js'), false);
  assert.equal(collapse('apps/web/assets/bundle.min.js'), true);
  assert.equal(collapse('src/readable.min.js'), false);
  assert.equal(collapse('apps/web/bun.lock'), false);
  assert.equal(collapse('apps/other/bun.lock'), true);
  assert.equal(collapse('services/api/go.mod'), false);
  assert.equal(collapse('services/worker/go.mod'), true);
  assert.equal(collapse('src/bundle.MIN.js'), false);
});

test('only collapses files matched by rules still present in the editor', () => {
  const collapse = createFileCollapseMatcher({
    patterns: '*.generated.ts',
  });

  assert.equal(collapse('pnpm-lock.yaml'), false);
  assert.equal(collapse('go.mod'), false);
  assert.equal(collapse('src/types.generated.ts'), true);
  assert.equal(collapse('/invalid/absolute/path'), false);
});

test('imports previous defaults into the editor and preserves explicit deletions', async (context) => {
  let stored: Record<string, unknown> = {};
  const originalBrowser = Object.getOwnPropertyDescriptor(globalThis, 'browser');
  Object.defineProperty(globalThis, 'browser', {
    configurable: true,
    value: {
      storage: {
        sync: {
          get: async (key: string) => ({ [key]: stored[key] }),
          set: async (values: Record<string, unknown>) => {
            stored = { ...stored, ...values };
          },
        },
      },
    },
  });
  context.after(() => {
    if (originalBrowser) Object.defineProperty(globalThis, 'browser', originalBrowser);
    else Reflect.deleteProperty(globalThis, 'browser');
  });

  assert.deepEqual(await readFileCollapsePrefs(), DEFAULT_FILE_COLLAPSE_PREFS);
  const prefs = { patterns: 'generated/\n!go.mod' };
  stored.fileCollapsePrefs = { collapseLockfiles: false, patterns: prefs.patterns };
  assert.deepEqual(await readFileCollapsePrefs(), prefs);
  stored.fileCollapsePrefs = { collapseDependencyFiles: true, patterns: prefs.patterns };
  const migrated = await readFileCollapsePrefs();
  assert.equal(migrated.patterns, `${DEFAULT_FILE_COLLAPSE_PREFS.patterns}\n\n${prefs.patterns}`);
  assert.equal(createFileCollapseMatcher(migrated)('go.mod'), false);
  assert.equal(createFileCollapseMatcher(migrated)('go.sum'), true);

  await writeFileCollapsePrefs(prefs);
  assert.deepEqual(await readFileCollapsePrefs(), prefs);
  assert.deepEqual(stored.fileCollapsePrefs, prefs);
  await writeFileCollapsePrefs({ patterns: '' });
  assert.deepEqual(await readFileCollapsePrefs(), { patterns: '' });
  assert.equal(createFileCollapseMatcher(await readFileCollapsePrefs())('go.mod'), false);
});
