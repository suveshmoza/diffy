import { createRoot, type Root } from 'react-dom/client';

import { App } from '@/app/App';
import { QueryProvider } from '@/app/providers/QueryProvider';
import { PreloadHighlighter } from '@/domains/diff/components/PreloadHighlighter';
import { PersistentWorkerPoolShell } from '@/domains/diff/providers/PersistentWorkerPoolShell';
import { prefetchPullRequestDiff } from '@/domains/diff/queries/pr-diff';
import { warmGitHubTokenCache } from '@/domains/github/api';
import { OVERLAY_LAYOUT_KICK_EVENT } from '@/domains/overlay/messages';
import { clearAllReviewSessions } from '@/domains/review/state/review-session';
import { ThemeControllerProvider } from '@/domains/theming/providers/ThemeControllerProvider';
import { queryClient } from '@/shared/query-client';
import { TooltipProvider } from '@/shared/ui/tooltip';

export type MountOverlayOptions = {
  container: HTMLElement;
  pullRequestUrl: string;
  onClose: () => void;
};

type OverlayRuntimeProps = {
  pullRequestUrl: string | null;
  onClose: () => void;
};

function OverlayRuntime({ pullRequestUrl, onClose }: OverlayRuntimeProps) {
  return (
    <QueryProvider>
      <ThemeControllerProvider>
        <PersistentWorkerPoolShell>
          {pullRequestUrl ? (
            <TooltipProvider>
              <App
                key={pullRequestUrl}
                pullRequestUrl={pullRequestUrl}
                onClose={onClose}
              />
            </TooltipProvider>
          ) : null}
        </PersistentWorkerPoolShell>
        <PreloadHighlighter />
      </ThemeControllerProvider>
    </QueryProvider>
  );
}

let overlayRoot: Root | null = null;
let runtimeProps: OverlayRuntimeProps = {
  pullRequestUrl: null,
  onClose: () => undefined,
};

function renderOverlayRuntime(): void {
  overlayRoot?.render(<OverlayRuntime {...runtimeProps} />);
}

export function mountOverlay({ container, pullRequestUrl, onClose }: MountOverlayOptions): void {
  overlayRoot ??= createRoot(container);
  runtimeProps = { pullRequestUrl, onClose };
  renderOverlayRuntime();
  kickOverlayLayout();
}

/** Re-measure CodeView after the overlay iframe becomes visible. */
export function kickOverlayLayout(): void {
  const dispatch = () => {
    window.dispatchEvent(new Event(OVERLAY_LAYOUT_KICK_EVENT));
  };

  dispatch();
  requestAnimationFrame(() => {
    dispatch();
    requestAnimationFrame(() => {
      dispatch();
      window.setTimeout(dispatch, 100);
    });
  });
}

/** Unmount app UI while keeping the overlay runtime (and shiki-js worker pool, if any) alive. */
export function unmountOverlayApp(): void {
  runtimeProps = { pullRequestUrl: null, onClose: runtimeProps.onClose };
  renderOverlayRuntime();
}

export function destroyOverlayRuntime(): void {
  overlayRoot?.unmount();
  overlayRoot = null;
  runtimeProps = { pullRequestUrl: null, onClose: () => undefined };
  queryClient.clear();
  clearAllReviewSessions();
}

/** Warm the GitHub token + diff data caches in this (extension-origin) realm before mount. */
export function prefetchOverlayData(pullRequestUrl: string): void {
  warmGitHubTokenCache();
  prefetchPullRequestDiff(pullRequestUrl);
}
