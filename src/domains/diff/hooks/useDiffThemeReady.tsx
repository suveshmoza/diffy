import { hasResolvedThemes, resolveThemes, type ThemesType } from '@pierre/diffs';
import { useWorkerPool } from '@pierre/diffs/react';
import { useEffect, useRef, useState } from 'react';

import { DIFF_HIGHLIGHTER, DIFF_USE_WORKER_POOL } from '@/domains/diff/highlighting/highlighter';
import { useDiffThemeProps } from '@/domains/theming/providers/useDiffThemeProps';

export function diffThemeNames(theme: ThemesType): string[] {
  if (typeof theme === 'string') {
    return [theme];
  }
  return [theme.light, theme.dark];
}

export async function ensureDiffThemesResolved(theme: ThemesType): Promise<void> {
  const names = diffThemeNames(theme);
  if (!hasResolvedThemes(names, DIFF_HIGHLIGHTER)) {
    await resolveThemes(names, DIFF_HIGHLIGHTER);
  }
}

type WorkerPoolLike = {
  setRenderOptions: (options: { theme: ThemesType }) => Promise<void>;
};

export async function ensureWorkerDiffTheme(
  theme: ThemesType,
  workerPool: WorkerPoolLike | null | undefined,
): Promise<void> {
  await ensureDiffThemesResolved(theme);
  if (workerPool != null) {
    await workerPool.setRenderOptions({ theme });
  }
}

export function useDiffThemeReady(enabled: boolean): boolean {
  const diffTheme = useDiffThemeProps();
  const workerPool = useWorkerPool();
  const [isReady, setIsReady] = useState(false);
  const hasPreparedRef = useRef(false);

  useEffect(() => {
    if (!enabled || hasPreparedRef.current || (DIFF_USE_WORKER_POOL && workerPool == null)) {
      return;
    }

    let cancelled = false;

    void ensureWorkerDiffTheme(diffTheme.theme, workerPool)
      .catch(() => undefined)
      .finally(() => {
        if (cancelled) {
          return;
        }
        hasPreparedRef.current = true;
        setIsReady(true);
      });

    return () => {
      cancelled = true;
    };
  }, [diffTheme.theme, enabled, workerPool]);

  return isReady;
}
