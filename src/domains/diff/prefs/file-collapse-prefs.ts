import ignore from 'ignore';

export type FileCollapsePrefs = {
  patterns: string;
};

const STORAGE_KEY = 'fileCollapsePrefs';

const DEPENDENCY_FILE_PATTERNS = [
  '# JavaScript and TypeScript',
  'package-lock.json',
  'npm-shrinkwrap.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'bun.lock',
  'bun.lockb',
  'deno.lock',
  '',
  '# Go',
  'go.mod',
  'go.sum',
  'go.work.sum',
  '**/vendor/modules.txt',
  '',
  '# Python',
  'Pipfile.lock',
  'poetry.lock',
  'uv.lock',
  'pdm.lock',
  'requirements.lock',
  'requirements-dev.lock',
  '',
  '# Other package managers',
  'Cargo.lock',
  'Gemfile.lock',
  'gems.locked',
  'composer.lock',
  'Package.resolved',
  'Podfile.lock',
  'pubspec.lock',
  'gradle.lockfile',
  'buildscript-gradle.lockfile',
  '**/gradle/dependency-locks/*.lockfile',
  'packages.lock.json',
  'packages.*.lock.json',
  'project.assets.json',
  'mix.lock',
  'rebar.lock',
  'conan.lock',
  'flake.lock',
  '.terraform.lock.hcl',
];

export const DEFAULT_FILE_COLLAPSE_PREFS: FileCollapsePrefs = {
  patterns: DEPENDENCY_FILE_PATTERNS.join('\n'),
};

export function createFileCollapseMatcher({ patterns }: FileCollapsePrefs) {
  const rules = ignore({ ignorecase: false }).add(patterns);
  return (path: string) => ignore.isPathValid(path) && rules.ignores(path);
}

export async function readFileCollapsePrefs(): Promise<FileCollapsePrefs> {
  if (typeof browser === 'undefined' || !browser.storage?.sync) {
    return DEFAULT_FILE_COLLAPSE_PREFS;
  }
  const saved: unknown = (await browser.storage.sync.get(STORAGE_KEY))[STORAGE_KEY];
  if (typeof saved !== 'object' || saved === null) return DEFAULT_FILE_COLLAPSE_PREFS;

  const stored = saved as Partial<
    Record<'patterns' | 'collapseDependencyFiles' | 'collapseLockfiles', unknown>
  >;
  const legacyDefaults = stored.collapseDependencyFiles ?? stored.collapseLockfiles;
  const patterns = typeof stored.patterns === 'string' ? stored.patterns : undefined;

  // Preserve the old toggle and keep custom exceptions after the imported defaults.
  if (legacyDefaults === true) {
    const defaults = DEFAULT_FILE_COLLAPSE_PREFS.patterns;
    return { patterns: patterns ? `${defaults}\n\n${patterns}` : defaults };
  }
  if (legacyDefaults === false) return { patterns: patterns ?? '' };
  return patterns === undefined ? DEFAULT_FILE_COLLAPSE_PREFS : { patterns };
}

export async function writeFileCollapsePrefs(prefs: FileCollapsePrefs): Promise<void> {
  const storage = typeof browser === 'undefined' ? undefined : browser.storage?.sync;
  if (!storage) throw new Error('Sync storage is unavailable.');
  await storage.set({ [STORAGE_KEY]: prefs });
}
