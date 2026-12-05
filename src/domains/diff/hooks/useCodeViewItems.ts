import { startTransition, useEffect, useMemo, useState } from 'react';

import {
  buildCodeViewItems,
  isLargePullRequestData,
  type CodeViewContent,
  type CodeViewItemsResult,
} from '@/domains/code-view/model/build-items';
import { toErrorMessage } from '@/shared/errors';

type UseCodeViewItemsState = {
  result: CodeViewItemsResult | null;
  isBuilding: boolean;
  error: string | null;
};

function buildSyncState(content: CodeViewContent): UseCodeViewItemsState {
  try {
    return {
      result: buildCodeViewItems(content),
      isBuilding: false,
      error: null,
    };
  } catch (error: unknown) {
    return {
      result: null,
      isBuilding: false,
      error: toErrorMessage(error),
    };
  }
}

/**
 * Builds the code-view items from diff content only.
 *
 * Review comments deliberately stay out of the content identity: adding,
 * editing, or deleting a comment must not rebuild (or tear down) the viewer.
 * Comment annotations are mapped separately where they are rendered.
 */
const waitingForPatch: UseCodeViewItemsState = { result: null, isBuilding: false, error: null };

export function useCodeViewItems(
  data: Omit<CodeViewContent, 'patch'> & { patch: string | null },
): UseCodeViewItemsState {
  const content = useMemo<CodeViewContent | null>(
    () =>
      data.patch === null
        ? null
        : {
            ref: data.ref,
            pullRequest: data.pullRequest,
            files: data.files,
            patch: data.patch,
          },
    [data.ref, data.pullRequest, data.files, data.patch],
  );

  const isLarge = content != null && isLargePullRequestData(content);
  const syncState = useMemo(
    () => (content && !isLarge ? buildSyncState(content) : null),
    [content, isLarge],
  );

  const [largeState, setLargeState] = useState<UseCodeViewItemsState>(() => {
    if (!isLarge) {
      return syncState ?? waitingForPatch;
    }

    return { result: null, isBuilding: true, error: null };
  });
  const [buildingForContent, setBuildingForContent] = useState(content);

  if (isLarge && buildingForContent !== content) {
    setBuildingForContent(content);
    // Keep the previous result visible while the next build runs so the viewer
    // never unmounts (which used to flash an empty pane).
    setLargeState((current) => ({ result: current.result, isBuilding: true, error: null }));
  }

  useEffect(() => {
    if (!isLarge || !content) {
      return;
    }

    let isCancelled = false;

    const build = () => {
      if (isCancelled) {
        return;
      }

      startTransition(() => {
        if (isCancelled) {
          return;
        }

        setLargeState(buildSyncState(content));
      });
    };

    if (typeof requestIdleCallback === 'function') {
      const idleId = requestIdleCallback(build, { timeout: 120 });
      return () => {
        isCancelled = true;
        cancelIdleCallback(idleId);
      };
    }

    build();
    return () => {
      isCancelled = true;
    };
  }, [content, isLarge]);

  if (!content) return waitingForPatch;
  if (!isLarge) {
    return syncState ?? buildSyncState(content);
  }

  return largeState;
}
