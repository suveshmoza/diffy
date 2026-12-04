import type { CodeViewItem, CodeViewOptions, SelectedLineRange } from '@pierre/diffs';
import {
  useStableCallback,
  type CodeViewAnnotationArgs,
  type CodeViewHandle,
} from '@pierre/diffs/react';
import { IconXSquircle } from '@pierre/icons';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
  type SetStateAction,
} from 'react';

import { classifyChangedFile } from '@/domains/code-view/media/media-files';
import { getCodeViewItemIdForFile } from '@/domains/code-view/model/build-items';
import {
  attachReviewCommentsToItems,
  getItemPath,
  mapReviewCommentsToItems,
  type ReviewAnnotationMetadata,
  type ReviewThreadMetadata,
} from '@/domains/code-view/model/comments';
import { runCodeViewMutationPreservingScroll } from '@/domains/code-view/model/scroll-anchor';
import { BinaryFilePanel } from '@/domains/diff/components/BinaryFilePanel';
import { ImageDiffLightbox } from '@/domains/diff/components/ImageDiffLightbox';
import { ImageDiffViewer } from '@/domains/diff/components/ImageDiffViewer';
import { NotificationErrorBar } from '@/domains/diff/components/NotificationErrorBar';
import { ThemedCodeView } from '@/domains/diff/components/ThemedCodeView';
import { useCodeViewItems } from '@/domains/diff/hooks/useCodeViewItems';
import {
  kickCodeViewLayout,
  useCodeViewHostReady,
  useCodeViewLayoutRefresh,
} from '@/domains/diff/hooks/useCodeViewLayoutRefresh';
import { useCodeViewSelection } from '@/domains/diff/hooks/useCodeViewSelection';
import { useCodeViewThemeBootstrap } from '@/domains/diff/hooks/useCodeViewThemeBootstrap';
import { useDiffThemeReady } from '@/domains/diff/hooks/useDiffThemeReady';
import { usePrefetchImageDiffs } from '@/domains/diff/hooks/useImageDiffSources';
import { useSidebarLayout } from '@/domains/diff/hooks/useSidebarLayout';
import {
  pickTreeThemeCustomProperties,
  useTreeThemeStyles,
} from '@/domains/diff/hooks/useTreeThemeStyles';
import { bumpImageDiffPriority } from '@/domains/diff/media/image-diff-cache';
import {
  DEFAULT_CODE_VIEW_DISPLAY_PREFS,
  readCodeViewDisplayPrefs,
  writeCodeViewDisplayPrefs,
  type CodeViewDisplayPrefs,
} from '@/domains/diff/prefs/display-prefs';
import {
  createFileCollapseMatcher,
  DEFAULT_FILE_COLLAPSE_PREFS,
  readFileCollapsePrefs,
  writeFileCollapsePrefs,
  type FileCollapsePrefs,
} from '@/domains/diff/prefs/file-collapse-prefs';
import { ensureGoogleFontsLoaded, resolveFontCssVariables } from '@/domains/diff/prefs/font-prefs';
import { MAX_SIDEBAR_WIDTH, MIN_SIDEBAR_WIDTH } from '@/domains/diff/prefs/layout-prefs';
import { useSidebarContext, MOBILE_SIDEBAR_QUERY } from '@/domains/diff/providers/SidebarContext';
import { updatePullRequestReviewComments } from '@/domains/diff/queries/pr-diff';
import {
  getRateLimitState,
  subscribeToRateLimitChanges,
  type PullRequestDiffData,
} from '@/domains/github/api';
import { GitHubAuthProvider } from '@/domains/github/auth/GitHubAuthProvider';
import { formatViewedFilesError } from '@/domains/github/auth/token-hints';
import { OVERLAY_LAYOUT_KICK_EVENT } from '@/domains/overlay/messages';
import { FileViewedCheckbox } from '@/domains/review/components/FileViewedCheckbox';
import { OrphanedReviewCommentsBadge } from '@/domains/review/components/OrphanedReviewCommentsBadge';
import { QueuedCommentCard } from '@/domains/review/components/QueuedCommentCard';
import { ReviewCommentComposer } from '@/domains/review/components/ReviewCommentComposer';
import { ReviewCommentThread } from '@/domains/review/components/ReviewCommentThread';
import { ReviewDock } from '@/domains/review/components/ReviewDock';
import { ReviewDraftRecovery } from '@/domains/review/components/ReviewDraftRecovery';
import { useCodeViewReviewMutations } from '@/domains/review/hooks/useCodeViewReviewMutations';
import { useRestoreReviewSession } from '@/domains/review/hooks/useRestoreReviewSession';
import { useReviewQueue } from '@/domains/review/hooks/useReviewQueue';
import { useViewedFiles } from '@/domains/review/hooks/useViewedFiles';
import { syncThreadAnnotations } from '@/domains/review/model/review-mutations';
import { getSelectedCode } from '@/domains/review/model/selected-code';
import { ReviewProvider, type ReviewContextValue } from '@/domains/review/providers/ReviewContext';
import {
  ReviewQueueProvider,
  type ReviewQueueContextValue,
} from '@/domains/review/providers/ReviewQueueContext';
import { getReviewDraft, updateReviewDraftBody } from '@/domains/review/state/review-session';
import { buildAnnotationThemeStyle } from '@/domains/theming/model/build-annotation-theme-style';
import { diffyChromeMapping } from '@/domains/theming/model/diffy-chrome-mapping';
import { useChromeThemeProps } from '@/domains/theming/providers/useChromeThemeProps';
import { useThemeColorScheme } from '@/domains/theming/providers/useThemeSelection';
import { IconChevronDown } from '@/shared/icons/Chevron';
import { IconSpinner } from '@/shared/icons/Spinner';
import { OverlayPortalProvider } from '@/shared/overlay-portal-context';
import { cn } from '@/shared/utils';

import { DiffOverlayHeader } from './DiffOverlayHeader';
import { FileTreePanel } from './FileTreePanel';

type DiffOverlayProps = {
  data: PullRequestDiffData;
  onClose: () => void;
  onRefresh: () => void;
  refreshGeneration: number;
  isRefreshing: boolean;
};

export function DiffOverlay({
  data,
  onClose,
  onRefresh,
  refreshGeneration,
  isRefreshing,
}: DiffOverlayProps) {
  const viewerRef = useRef<CodeViewHandle<ReviewAnnotationMetadata, undefined>>(null);
  const codeViewHostRef = useRef<HTMLDivElement>(null);
  const modalRef = useRef<HTMLElement | null>(null);
  const [portalContainer, setPortalContainer] = useState<HTMLElement | null>(null);
  const handleModalRef = useCallback((node: HTMLElement | null) => {
    modalRef.current = node;
    setPortalContainer(node);
  }, []);
  const orphanedThreadsByItemIdRef = useRef<
    ReadonlyMap<string, ReviewThreadMetadata[]> | undefined
  >(undefined);
  const [lightboxImagePath, setLightboxImagePath] = useState<string | null>(null);
  const [displayPrefs, setDisplayPrefs] = useState<CodeViewDisplayPrefs>(
    DEFAULT_CODE_VIEW_DISPLAY_PREFS,
  );
  const [collapsePrefs, setCollapsePrefs] = useState<FileCollapsePrefs | null>(null);
  const {
    diffLayout,
    sidebarWidth,
    activeSidebarWidth,
    isResizingSidebar,
    layoutGridRef,
    updateDiffLayout,
    handleSidebarResizePointerDown,
    handleSidebarResizePointerMove,
    handleSidebarResizePointerUp,
    handleSidebarResizeKeyDown,
  } = useSidebarLayout();

  const updateReviewComments = useCallback(
    (updater: SetStateAction<typeof data.reviewComments>) => {
      updatePullRequestReviewComments(data.ref, updater);
    },
    [data.ref],
  );

  const orderedPaths = useMemo(() => data.files.map((file) => file.filename), [data.files]);
  const imageFiles = useMemo(
    () => data.files.filter((file) => classifyChangedFile(file) === 'image'),
    [data.files],
  );
  const lightboxFile =
    lightboxImagePath == null
      ? null
      : (imageFiles.find((file) => file.filename === lightboxImagePath) ?? null);
  const viewedFiles = useViewedFiles(data.ref, orderedPaths);

  const { result: codeViewItems, isBuilding, error: codeViewBuildError } = useCodeViewItems(data);
  const reviewCommentMaps = useMemo(
    () => mapReviewCommentsToItems(codeViewItems?.items ?? [], data.reviewComments),
    [codeViewItems, data.reviewComments],
  );
  const itemsWithReviewComments = useMemo(
    () => attachReviewCommentsToItems(codeViewItems?.items ?? [], reviewCommentMaps),
    [codeViewItems, reviewCommentMaps],
  );
  const defaultCollapseMatcher = useMemo(
    () => (collapsePrefs ? createFileCollapseMatcher(collapsePrefs) : null),
    [collapsePrefs],
  );
  // Seed a new view without changing files the reviewer has already expanded or collapsed.
  const initialItems = useMemo(() => {
    if (!defaultCollapseMatcher) return itemsWithReviewComments;
    return itemsWithReviewComments.map((item) =>
      !item.collapsed && defaultCollapseMatcher(getItemPath(item))
        ? { ...item, collapsed: true }
        : item,
    );
  }, [itemsWithReviewComments, defaultCollapseMatcher]);
  const previousInlineThreads = useRef(reviewCommentMaps.inlineByItemId);

  useEffect(() => {
    const current = reviewCommentMaps.inlineByItemId;
    const previous = previousInlineThreads.current;
    previousInlineThreads.current = current;

    const viewer = viewerRef.current;
    if (!viewer || current === previous) {
      return;
    }

    // CodeView only reads initialItems on mount. Update thread annotations on the live items.
    const updatedItems: CodeViewItem<ReviewAnnotationMetadata>[] = [];
    for (const id of new Set([...previous.keys(), ...current.keys()])) {
      const item = viewer.getItem(id);
      if (item) {
        const updated = syncThreadAnnotations(item, current.get(id) ?? []);
        if (updated !== item) {
          updatedItems.push(updated);
        }
      }
    }

    if (updatedItems.length > 0) {
      runCodeViewMutationPreservingScroll(viewer, () => {
        for (const item of updatedItems) {
          viewer.updateItem(item);
        }
      });
    }
  }, [reviewCommentMaps.inlineByItemId]);

  usePrefetchImageDiffs(data);

  useEffect(() => {
    let isCancelled = false;

    readCodeViewDisplayPrefs()
      .then((storedPrefs) => {
        if (!isCancelled) {
          setDisplayPrefs(storedPrefs);
        }
      })
      .catch(() => {
        // Ignore preference read failures and keep the default display prefs.
      });

    return () => {
      isCancelled = true;
    };
  }, []);

  useEffect(() => {
    ensureGoogleFontsLoaded();
  }, []);

  useEffect(() => {
    let cancelled = false;
    void readFileCollapsePrefs()
      .catch(() => DEFAULT_FILE_COLLAPSE_PREFS)
      .then((prefs) => {
        if (!cancelled) setCollapsePrefs(prefs);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const saveCollapsePrefs = useCallback(async (prefs: FileCollapsePrefs) => {
    await writeFileCollapsePrefs(prefs);
    setCollapsePrefs(prefs);
  }, []);

  const { isSidebarCollapsed, closeSidebar } = useSidebarContext();
  const isMobileSidebarViewport = useSyncExternalStore(
    (onStoreChange) => {
      const media = window.matchMedia(MOBILE_SIDEBAR_QUERY);
      media.addEventListener('change', onStoreChange);
      return () => media.removeEventListener('change', onStoreChange);
    },
    () => window.matchMedia(MOBILE_SIDEBAR_QUERY).matches,
    () => false,
  );

  const rateLimit = useSyncExternalStore(subscribeToRateLimitChanges, getRateLimitState);

  const { isThemeReady, codeViewOptions } = useCodeViewThemeBootstrap({
    diffLayout,
    displayPrefs,
  });
  const colorScheme = useThemeColorScheme();

  useEffect(() => {
    document.documentElement.classList.toggle('dark', colorScheme === 'dark');
    return () => {
      document.documentElement.classList.remove('dark');
    };
  }, [colorScheme]);
  const treeThemeStyles = useTreeThemeStyles();
  const treeThemeVars = useMemo(
    () => pickTreeThemeCustomProperties(treeThemeStyles),
    [treeThemeStyles],
  );
  const { style: chromeStyle } = useChromeThemeProps(diffyChromeMapping);
  const themeChromeStyle = useMemo(
    () => (Object.keys(chromeStyle).length > 0 ? chromeStyle : undefined),
    [chromeStyle],
  );
  const annotationThemeStyle = useMemo(
    () => buildAnnotationThemeStyle(themeChromeStyle),
    [themeChromeStyle],
  );
  const fontCssVariables = useMemo(
    () =>
      resolveFontCssVariables({
        codeFont: displayPrefs.codeFont,
        treeFont: displayPrefs.treeFont,
        codeFontSize: displayPrefs.codeFontSize,
        codeLineHeight: displayPrefs.codeLineHeight,
        codeFontFeatures: displayPrefs.codeFontFeatures,
      }),
    [
      displayPrefs.codeFont,
      displayPrefs.treeFont,
      displayPrefs.codeFontSize,
      displayPrefs.codeLineHeight,
      displayPrefs.codeFontFeatures,
    ],
  );
  const modalStyle = useMemo(
    () => ({
      ...chromeStyle,
      ...treeThemeVars,
      ...fontCssVariables,
      colorScheme,
    }),
    [chromeStyle, treeThemeVars, fontCssVariables, colorScheme],
  );

  const isCodeViewHostReady = useCodeViewHostReady(codeViewHostRef);
  const isDiffThemeReady = useDiffThemeReady();
  const isCodeViewMounted =
    isCodeViewHostReady &&
    isThemeReady &&
    isDiffThemeReady &&
    codeViewItems != null &&
    collapsePrefs != null;

  const itemById = useMemo(() => {
    if (!codeViewItems) {
      return undefined;
    }

    return new Map(codeViewItems.items.map((item) => [item.id, item]));
  }, [codeViewItems]);

  const {
    selectedPath,
    setSelectedPath,
    selectedLines,
    setSelectedLines,
    hoveredThreadSelection,
    setHoveredThreadSelection,
    selectedLinesRef,
    isOpeningDraftRef,
    handleTreeSelect,
    handleSelectedLinesChange,
    handleThreadHighlight,
    handleThreadHighlightClear,
  } = useCodeViewSelection({
    viewerRef,
    codeViewItems,
    itemById,
    pullRequestRef: data.ref,
    pullRequest: data.pullRequest,
    closeSidebar,
  });

  const layoutRefreshKey = useMemo(
    () => [
      codeViewItems,
      isSidebarCollapsed,
      sidebarWidth,
      isCodeViewMounted,
      displayPrefs.codeFontSize,
      displayPrefs.codeLineHeight,
    ],
    [
      codeViewItems,
      isSidebarCollapsed,
      sidebarWidth,
      isCodeViewMounted,
      displayPrefs.codeFontSize,
      displayPrefs.codeLineHeight,
    ],
  );

  const { refresh: refreshCodeViewLayout } = useCodeViewLayoutRefresh(
    viewerRef,
    codeViewHostRef,
    layoutRefreshKey,
  );

  useRestoreReviewSession({
    ref: data.ref,
    headSha: data.pullRequest.head.sha,
    viewerRef,
    codeViewItems,
    isCodeViewMounted,
    refreshCodeViewLayout,
    codeViewInstanceKey: refreshGeneration,
  });

  const {
    notificationError,
    setNotificationError,
    openDraftComposer,
    handleReplySuccess,
    handleCommentDelete,
    handleCommentEdit,
    handleCancelDraft,
    handleDraftVisibility,
    handleImmediateCommentSuccess,
    clearSelectionIfNoDrafts,
  } = useCodeViewReviewMutations({
    viewerRef,
    headSha: data.pullRequest.head.sha,
    codeViewItems,
    pullRequestRef: data.ref,
    updateReviewComments,
    refreshCodeViewLayout,
    selectedLinesRef,
    setSelectedLines,
    setHoveredThreadSelection,
    itemById,
    setSelectedPath,
    isOpeningDraftRef,
  });

  const {
    isBatchMode,
    queue,
    isReviewDockExpanded,
    expandReviewDock,
    collapseReviewDock,
    handleQueueComment,
    handleRemoveQueued,
    handleEditQueued,
    handlePublishReview,
    handleDiscardQueue,
    handleStartReview,
    handleStopReview,
    handleCloseOverlay,
    withQueueConfirm,
  } = useReviewQueue({
    viewerRef,
    codeViewItems,
    pullRequestRef: data.ref,
    headSha: data.pullRequest.head.sha,
    reviewComments: data.reviewComments,
    updateReviewComments,
    refreshCodeViewLayout,
    clearSelectionIfNoDrafts,
    onClose,
  });

  const handleRefresh = useCallback(() => {
    withQueueConfirm(onRefresh);
  }, [onRefresh, withQueueConfirm]);

  const reviewQueueContextValue = useMemo<ReviewQueueContextValue>(
    () => ({
      pullRequestRef: data.ref,
      isBatchMode,
      queue,
      startReview: handleStartReview,
      stopReview: handleStopReview,
      removeQueued: handleRemoveQueued,
      editQueued: handleEditQueued,
      publishReview: handlePublishReview,
      discardQueue: handleDiscardQueue,
      isReviewDockExpanded,
      expandReviewDock,
      collapseReviewDock,
    }),
    [
      collapseReviewDock,
      data.ref,
      expandReviewDock,
      handleDiscardQueue,
      handleEditQueued,
      handlePublishReview,
      handleRemoveQueued,
      handleStartReview,
      handleStopReview,
      isBatchMode,
      isReviewDockExpanded,
      queue,
    ],
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key !== 'Escape' ||
        modalRef.current?.querySelector('[data-diff-settings][data-open]')
      ) {
        return;
      }
      const fromEditor = event
        .composedPath()
        .some(
          (node) =>
            node instanceof HTMLElement &&
            node.matches(
              '[data-review-composer], .gprv-comment-menu, [aria-haspopup="menu"][data-popup-open]',
            ),
        );
      if (event.isComposing || fromEditor) return;

      if (lightboxImagePath) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        setLightboxImagePath(null);
        return;
      }

      if (isReviewDockExpanded) {
        const active = document.activeElement;
        if (
          active instanceof HTMLElement &&
          (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement)
        ) {
          return;
        }

        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        collapseReviewDock();
        return;
      }

      const modal = modalRef.current;
      if (!modal) {
        return;
      }

      const active = document.activeElement;
      if (
        active instanceof HTMLElement &&
        modal.contains(active) &&
        (active instanceof HTMLInputElement ||
          active instanceof HTMLTextAreaElement ||
          active.closest(
            '[data-review-composer], .gprv-comment-menu, [aria-haspopup="menu"][data-popup-open]',
          ))
      ) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      handleCloseOverlay();
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [collapseReviewDock, handleCloseOverlay, isReviewDockExpanded, lightboxImagePath]);

  const reviewCommentCountByPath = reviewCommentMaps.countByPath;

  const handleGutterUtilityClick = useStableCallback(
    (range: SelectedLineRange, context: { item: { id: string } }) => {
      openDraftComposer({ id: context.item.id, range });
    },
  );

  const codeViewOptionsWithInteractions = useMemo((): CodeViewOptions<
    ReviewAnnotationMetadata,
    undefined
  > | null => {
    if (!codeViewOptions) {
      return null;
    }

    return {
      ...codeViewOptions,
      enableLineSelection: true,
      enableGutterUtility: true,
      lineHoverHighlight: 'both' as const,
      onGutterUtilityClick: handleGutterUtilityClick,
    };
  }, [codeViewOptions, handleGutterUtilityClick]);

  useEffect(() => {
    orphanedThreadsByItemIdRef.current = reviewCommentMaps.orphanedByItemId;
  }, [reviewCommentMaps]);

  useEffect(() => {
    if (!isCodeViewMounted) {
      return;
    }

    const runKick = () => {
      kickCodeViewLayout(viewerRef.current, codeViewHostRef.current);
    };

    runKick();
    const raf1 = requestAnimationFrame(() => {
      runKick();
      requestAnimationFrame(runKick);
    });
    const delayedKick = window.setTimeout(runKick, 100);

    const onLayoutKick = () => {
      runKick();
    };
    window.addEventListener(OVERLAY_LAYOUT_KICK_EVENT, onLayoutKick);

    return () => {
      cancelAnimationFrame(raf1);
      window.clearTimeout(delayedKick);
      window.removeEventListener(OVERLAY_LAYOUT_KICK_EVENT, onLayoutKick);
    };
  }, [isCodeViewMounted]);

  const jumpToReviewRange = useCallback(
    (selection: import('@pierre/diffs').CodeViewLineSelection) => {
      viewerRef.current?.scrollTo({
        type: 'range',
        ...selection,
        align: 'center',
        behavior: 'instant',
      });
      handleThreadHighlight(selection);
    },
    [handleThreadHighlight],
  );

  const reviewContextValue = useMemo<ReviewContextValue>(
    () => ({
      actions: {
        submitReply: handleReplySuccess,
        deleteComment: handleCommentDelete,
        editComment: handleCommentEdit,
        highlightRange: handleThreadHighlight,
        jumpToRange: jumpToReviewRange,
        clearHighlight: handleThreadHighlightClear,
      },
      meta: {
        pullRequestRef: data.ref,
        headSha: data.pullRequest.head.sha,
      },
    }),
    [
      data.pullRequest.head.sha,
      data.ref,
      handleCommentDelete,
      handleCommentEdit,
      handleReplySuccess,
      handleThreadHighlight,
      handleThreadHighlightClear,
      jumpToReviewRange,
    ],
  );

  const setItemCollapsed = useCallback((itemId: string, collapsed: boolean) => {
    const viewer = viewerRef.current;
    const item = viewer?.getItem(itemId);
    if (!viewer || !item || item.collapsed === collapsed) {
      return;
    }

    viewer.updateItem({
      ...item,
      collapsed,
      version: item.version != null ? item.version + 1 : 1,
    });
  }, []);

  const computeAllCollapsed = useCallback((): boolean => {
    const viewer = viewerRef.current;
    if (!viewer || !codeViewItems || codeViewItems.items.length === 0) {
      return false;
    }

    return codeViewItems.items.every((item) => {
      const current = viewer.getItem(item.id);
      return current ? current.collapsed === true : item.collapsed === true;
    });
  }, [codeViewItems]);

  const [allCollapsed, setAllCollapsed] = useState(false);

  const handleToggleItemCollapsed = useStableCallback((itemId: string) => {
    const viewer = viewerRef.current;
    const item = viewer?.getItem(itemId);
    if (!viewer || !item) {
      return;
    }

    viewer.updateItem({
      ...item,
      collapsed: !item.collapsed,
      version: item.version != null ? item.version + 1 : 1,
    });

    // Keep the allCollapsed flag in sync after a single-item toggle.
    // Expanding any file means not-all-collapsed; only scan when collapsing.
    setAllCollapsed(item.collapsed ? false : computeAllCollapsed());
  });

  const handleCollapseAll = useCallback(() => {
    if (!codeViewItems) {
      return;
    }

    for (const item of codeViewItems.items) {
      setItemCollapsed(item.id, true);
    }

    setAllCollapsed(computeAllCollapsed());
  }, [codeViewItems, computeAllCollapsed, setItemCollapsed, setAllCollapsed]);

  const handleExpandAll = useCallback(() => {
    if (!codeViewItems) {
      return;
    }

    for (const item of codeViewItems.items) {
      setItemCollapsed(item.id, false);
    }

    setAllCollapsed(computeAllCollapsed());
  }, [codeViewItems, computeAllCollapsed, setItemCollapsed, setAllCollapsed]);

  const handleToggleViewed = useCallback(
    (path: string, next: boolean) => {
      viewedFiles.toggleViewed(path, next);

      if (codeViewItems) {
        const file = codeViewItems.fileByPath.get(path);
        if (file) {
          setItemCollapsed(getCodeViewItemIdForFile(file, codeViewItems.diffPathSet), next);
        }
      }

      setAllCollapsed(computeAllCollapsed());
    },
    [codeViewItems, computeAllCollapsed, setItemCollapsed, setAllCollapsed, viewedFiles],
  );

  const viewedCollapseGeneration = useRef<number | null>(null);
  useEffect(() => {
    if (
      viewedCollapseGeneration.current === refreshGeneration ||
      !isCodeViewMounted ||
      !codeViewItems ||
      !viewedFiles.isReady
    ) {
      return;
    }

    viewedCollapseGeneration.current = refreshGeneration;
    for (const [path, state] of viewedFiles.viewedByPath) {
      if (state !== 'VIEWED') {
        continue;
      }
      const file = codeViewItems.fileByPath.get(path);
      if (file) {
        setItemCollapsed(getCodeViewItemIdForFile(file, codeViewItems.diffPathSet), true);
      }
    }

    setAllCollapsed(computeAllCollapsed());
  }, [
    isCodeViewMounted,
    refreshGeneration,
    codeViewItems,
    viewedFiles.isReady,
    viewedFiles.viewedByPath,
    setItemCollapsed,
    computeAllCollapsed,
    setAllCollapsed,
  ]);

  const handleJumpToNextUnviewed = useCallback(() => {
    const next = viewedFiles.nextUnviewedPath(selectedPath);
    if (next) {
      handleTreeSelect(next);
    }
  }, [handleTreeSelect, selectedPath, viewedFiles]);

  const codeViewStyle = useMemo(
    () => ({
      height: '100%',
      colorScheme,
      ...annotationThemeStyle,
    }),
    [colorScheme, annotationThemeStyle],
  );

  const updateDisplayPrefs = useCallback((partial: Partial<CodeViewDisplayPrefs>) => {
    setDisplayPrefs((current) => {
      const next = { ...current, ...partial };
      void writeCodeViewDisplayPrefs(next);
      return next;
    });
  }, []);

  const stopGitHubKeybindings = useCallback((event: ReactKeyboardEvent) => {
    event.stopPropagation();
  }, []);

  const handleExpandImage = useCallback((path: string) => {
    setLightboxImagePath(path);
  }, []);

  const handleNavigateImage = useCallback(
    (path: string) => {
      const file = imageFiles.find((candidate) => candidate.filename === path);
      if (file) {
        bumpImageDiffPriority(data.ref, data.pullRequest, file);
      }
      setLightboxImagePath(path);
    },
    [data.pullRequest, data.ref, imageFiles],
  );

  const renderReviewAnnotation = useCallback(
    (...[annotation, fileOrDiff, item]: CodeViewAnnotationArgs<ReviewAnnotationMetadata>) => {
      const metadata = annotation.metadata;
      if (!metadata) {
        return null;
      }

      // Displayed file. `item` may already hold a replacement that is still being highlighted.
      const path = fileOrDiff.name;

      if (metadata.kind === 'media-image' || metadata.kind === 'media-binary') {
        const file = codeViewItems?.fileByPath.get(path);
        if (!file) {
          return null;
        }

        if (metadata.kind === 'media-image') {
          return (
            <div
              className='gprv-media-annotation'
              data-media-pane={metadata.pane}
            >
              <ImageDiffViewer
                file={file}
                pullRequest={data.pullRequest}
                pullRequestRef={data.ref}
                pane={metadata.pane}
                checkerboard={displayPrefs.imageCheckerboard}
                onExpand={handleExpandImage}
              />
            </div>
          );
        }

        return (
          <div className='gprv-media-annotation'>
            <BinaryFilePanel
              file={file}
              owner={data.ref.owner}
              repo={data.ref.repo}
              baseSha={data.pullRequest.base.sha}
              headSha={data.pullRequest.head.sha}
            />
          </div>
        );
      }

      if (metadata.kind === 'draft') {
        const draft = getReviewDraft(data.ref, metadata.draftId);
        return (
          <ReviewCommentComposer
            key={metadata.draftId}
            path={path}
            range={metadata.range}
            suggestionOriginal={
              'hunks' in fileOrDiff ? getSelectedCode(fileOrDiff, metadata.range) : undefined
            }
            isBatchMode={isBatchMode}
            initialBody={draft?.body}
            initiallyClosed={draft?.closed}
            draftHeadSha={draft?.headSha}
            onClosedChange={(closed) =>
              handleDraftVisibility(item.id, metadata.draftId, metadata.range, closed)
            }
            onBodyChange={(body) => updateReviewDraftBody(data.ref, metadata.draftId, body)}
            onCancel={() => handleCancelDraft(item.id, metadata.draftId, metadata.range)}
            onSuccess={(comment) =>
              handleImmediateCommentSuccess(item.id, comment, metadata.draftId, metadata.range)
            }
            onQueue={(body) =>
              handleQueueComment(item.id, path, metadata.draftId, metadata.range, body)
            }
          />
        );
      }

      if (metadata.kind === 'queued') {
        return (
          <QueuedCommentCard
            key={metadata.queuedId}
            queuedId={metadata.queuedId}
            itemId={item.id}
            body={metadata.body}
            range={metadata.range}
          />
        );
      }

      return (
        <ReviewCommentThread
          annotation={annotation}
          itemId={item.id}
        />
      );
    },
    [
      codeViewItems,
      data.pullRequest,
      data.ref,
      displayPrefs.imageCheckerboard,
      handleCancelDraft,
      handleDraftVisibility,
      handleExpandImage,
      handleImmediateCommentSuccess,
      handleQueueComment,
      isBatchMode,
    ],
  );

  const renderReviewHeaderMetadata = useCallback(
    (item: NonNullable<typeof codeViewItems>['items'][number]) => {
      const orphanedThreads = orphanedThreadsByItemIdRef.current?.get(item.id);
      const path = getItemPath(item);

      return (
        <span className='inline-flex items-center gap-2.5'>
          {orphanedThreads?.length ? (
            <OrphanedReviewCommentsBadge
              threads={orphanedThreads}
              itemId={item.id}
            />
          ) : null}
          {viewedFiles.hasToken ? (
            <FileViewedCheckbox
              state={viewedFiles.viewedByPath.get(path)}
              disabled={!viewedFiles.isReady}
              onToggle={(next) => handleToggleViewed(path, next)}
            />
          ) : null}
        </span>
      );
    },
    [handleToggleViewed, viewedFiles.hasToken, viewedFiles.isReady, viewedFiles.viewedByPath],
  );

  const renderHeaderPrefix = useStableCallback((item: CodeViewItem<ReviewAnnotationMetadata>) => {
    const isMediaItem = item.id.startsWith('media:');
    return (
      <>
        {isMediaItem ? (
          <span
            className='gprv-media-file-marker'
            hidden
          />
        ) : null}
        <CollapseDiffButton
          collapsed={item.collapsed}
          onToggle={() => handleToggleItemCollapsed(item.id)}
        />
      </>
    );
  });

  return (
    <>
      <div
        className='gprv-backdrop'
        onClick={handleCloseOverlay}
      />
      <section
        ref={handleModalRef}
        className={cn('gprv-modal', colorScheme === 'dark' && 'dark')}
        style={modalStyle}
        role='dialog'
        aria-modal='true'
        aria-label='Pull request diff'
        onKeyDown={stopGitHubKeybindings}
        onKeyUp={stopGitHubKeybindings}
      >
        <OverlayPortalProvider container={portalContainer}>
          <ReviewQueueProvider value={reviewQueueContextValue}>
            <DiffOverlayHeader
              pullRequest={data.pullRequest}
              diffLayout={diffLayout}
              displayPrefs={displayPrefs}
              reviewCommentsLoadError={data.reviewCommentsLoadError}
              rateLimit={rateLimit}
              viewedFilesError={
                viewedFiles.hasToken && viewedFiles.error
                  ? formatViewedFilesError(viewedFiles.error)
                  : null
              }
              canReview={viewedFiles.hasToken}
              onDiffLayoutChange={updateDiffLayout}
              onDisplayPrefsChange={updateDisplayPrefs}
              collapsePrefs={collapsePrefs}
              onSaveCollapsePrefs={saveCollapsePrefs}
              onRefresh={handleRefresh}
              isRefreshing={isRefreshing}
              onClose={handleCloseOverlay}
              allCollapsed={allCollapsed}
              onExpandAll={handleExpandAll}
              onCollapseAll={handleCollapseAll}
            />

            {lightboxFile ? (
              <ImageDiffLightbox
                key={lightboxFile.filename}
                file={lightboxFile}
                imageFiles={imageFiles}
                pullRequest={data.pullRequest}
                pullRequestRef={data.ref}
                mode={displayPrefs.imageCompareMode}
                checkerboard={displayPrefs.imageCheckerboard}
                onModeChange={(imageCompareMode) => updateDisplayPrefs({ imageCompareMode })}
                onCheckerboardChange={(imageCheckerboard) =>
                  updateDisplayPrefs({ imageCheckerboard })
                }
                onNavigate={handleNavigateImage}
                onClose={() => setLightboxImagePath(null)}
              />
            ) : null}

            <div className='flex min-h-0 flex-1 flex-col overflow-hidden'>
              <ReviewDraftRecovery
                pullRequestRef={data.ref}
                headSha={data.pullRequest.head.sha}
              />
              <GitHubAuthProvider>
                <ReviewProvider value={reviewContextValue}>
                  {notificationError ? (
                    <NotificationErrorBar
                      message={notificationError}
                      onDismiss={() => setNotificationError(null)}
                    />
                  ) : null}
                  <div
                    ref={layoutGridRef}
                    className='relative flex min-h-0 flex-1 overflow-hidden'
                  >
                    <button
                      type='button'
                      className={cn(
                        'pointer-events-none absolute inset-0 z-20 hidden border-0 bg-background/60 opacity-0 backdrop-blur-[2px] transition-opacity duration-300 max-md:block',
                        !isSidebarCollapsed && 'pointer-events-auto opacity-100',
                      )}
                      aria-hidden={isSidebarCollapsed}
                      aria-label='Close file list'
                      tabIndex={isSidebarCollapsed ? -1 : 0}
                      onClick={closeSidebar}
                    />
                    <aside
                      className={cn(
                        'relative z-10 grid min-h-0 shrink-0 grid-rows-[minmax(0,1fr)] overflow-hidden bg-sidebar',
                        !isSidebarCollapsed && 'md:border-r md:transition-colors md:duration-100',
                        !isSidebarCollapsed &&
                          (isResizingSidebar
                            ? 'md:border-ring'
                            : 'md:border-border md:has-[[data-sidebar-resize]:hover]:border-ring md:has-[[data-sidebar-resize]:focus-visible]:border-ring'),
                        isSidebarCollapsed ? 'md:hidden' : 'md:grid',
                        'max-md:fixed max-md:inset-0 max-md:z-30 max-md:w-auto max-md:grid max-md:rounded-t-xl max-md:border max-md:border-border max-md:shadow-lg max-md:transition-transform max-md:duration-300 max-md:ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:max-md:transition-none',
                        isSidebarCollapsed
                          ? 'max-md:pointer-events-none max-md:translate-y-[calc(100%+1.5rem)]'
                          : 'max-md:pointer-events-auto max-md:translate-y-0',
                      )}
                      style={
                        isSidebarCollapsed || isMobileSidebarViewport
                          ? undefined
                          : { width: activeSidebarWidth }
                      }
                      aria-hidden={isSidebarCollapsed}
                    >
                      {data.files.length > 0 && codeViewItems ? (
                        <FileTreePanel
                          files={data.files}
                          selectedPath={selectedPath}
                          reviewCommentCountByPath={reviewCommentCountByPath}
                          onSelectPath={handleTreeSelect}
                          pullRequest={data.pullRequest}
                          reviewCommentCount={data.reviewComments.length}
                          isReviewProgressLoading={!viewedFiles.isReady}
                          reviewProgress={
                            viewedFiles.isReady && viewedFiles.hasToken
                              ? viewedFiles.progress
                              : null
                          }
                          onJumpToNextUnviewed={handleJumpToNextUnviewed}
                        />
                      ) : (
                        <div className='flex h-full items-center justify-center p-6 text-center text-muted-foreground'>
                          {isBuilding ? 'Building file list…' : 'No changed files found.'}
                        </div>
                      )}
                      {!isSidebarCollapsed ? (
                        <div
                          role='separator'
                          data-sidebar-resize=''
                          aria-orientation='vertical'
                          aria-label='Resize sidebar'
                          aria-valuemin={MIN_SIDEBAR_WIDTH}
                          aria-valuemax={MAX_SIDEBAR_WIDTH}
                          aria-valuenow={activeSidebarWidth}
                          tabIndex={0}
                          className={cn(
                            'absolute inset-y-0 -right-1 z-20 hidden w-2 cursor-ew-resize touch-none border-0 bg-transparent p-0 md:block',
                            'before:pointer-events-none before:absolute before:inset-y-0 before:left-1/2 before:w-px before:-translate-x-1/2 before:bg-transparent before:transition-[background-color,width,opacity] before:duration-100',
                            'hover:before:w-0.5 hover:before:bg-ring',
                            'focus-visible:before:w-0.5 focus-visible:before:bg-ring focus-visible:outline-none',
                            isResizingSidebar && 'before:w-0.5 before:bg-ring',
                          )}
                          onPointerDown={handleSidebarResizePointerDown}
                          onPointerMove={handleSidebarResizePointerMove}
                          onPointerUp={handleSidebarResizePointerUp}
                          onPointerCancel={handleSidebarResizePointerUp}
                          onKeyDown={handleSidebarResizeKeyDown}
                        />
                      ) : null}
                    </aside>

                    <div className='flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden'>
                      <div
                        ref={codeViewHostRef}
                        className='gprv-code-view-host relative min-h-0 min-w-0 flex-1 overflow-hidden'
                      >
                        {codeViewBuildError ? (
                          <div className='flex h-full items-center justify-center p-6 text-center text-destructive'>
                            {codeViewBuildError}
                          </div>
                        ) : codeViewItems && codeViewItems.items.length === 0 ? (
                          <div className='flex h-full items-center justify-center p-6 text-center'>
                            <div className='flex max-w-sm flex-col items-center gap-3'>
                              <IconXSquircle
                                size={48}
                                className='text-muted-foreground'
                              />
                              <p className='text-sm font-medium text-foreground'>
                                This pull request has no code changes.
                              </p>
                              <p className='text-sm text-muted-foreground'>
                                The diff viewer requires at least one changed file.
                              </p>
                            </div>
                          </div>
                        ) : isCodeViewMounted && codeViewItems ? (
                          <ThemedCodeView<ReviewAnnotationMetadata>
                            key={`codeview-${refreshGeneration}`}
                            ref={viewerRef}
                            initialItems={initialItems}
                            className='gprv-code-view'
                            style={codeViewStyle}
                            renderAnnotation={renderReviewAnnotation}
                            renderHeaderPrefix={renderHeaderPrefix}
                            renderHeaderMetadata={renderReviewHeaderMetadata}
                            options={codeViewOptionsWithInteractions ?? codeViewOptions}
                            selectedLines={hoveredThreadSelection ?? selectedLines}
                            onSelectedLinesChange={handleSelectedLinesChange}
                          />
                        ) : (
                          <div className='flex h-full items-center justify-center p-6 text-center text-muted-foreground'>
                            {isBuilding ? (
                              'Building diff…'
                            ) : (
                              <div
                                className='flex flex-col items-center gap-3'
                                role='status'
                                aria-live='polite'
                                aria-label='Preparing diff viewer'
                              >
                                <IconSpinner
                                  width={48}
                                  height={48}
                                  className='animate-spin text-muted-foreground'
                                />
                                <p className='text-sm font-medium text-foreground'>
                                  Preparing diff viewer…
                                </p>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                      {isBatchMode ? <ReviewDock /> : null}
                    </div>
                  </div>
                </ReviewProvider>
              </GitHubAuthProvider>
            </div>
          </ReviewQueueProvider>
        </OverlayPortalProvider>
      </section>
    </>
  );
}

function CollapseDiffButton({
  collapsed = false,
  onToggle,
}: {
  collapsed?: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type='button'
      aria-expanded={!collapsed}
      aria-label={collapsed ? 'Expand file' : 'Collapse file'}
      className='gprv-code-view-collapse-btn'
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onToggle();
      }}
    >
      <IconChevronDown
        size={12}
        aria-hidden='true'
        className={`gprv-code-view-collapse-icon${collapsed ? ' gprv-code-view-collapse-icon-collapsed' : ''}`}
      />
    </button>
  );
}
