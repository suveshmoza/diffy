# Changelog

## v1.7.1

### Fixes

- Restore CodeView auto-scroll when selecting a file in the file tree

### Chores & Refactoring

- Configure Dependabot for npm dependency updates
- Update dependencies

## v1.7.0

### Features

- Show the file tree before the diff finishes loading
- Render suggestions as syntax-highlighted inline diffs, including deletion-only suggestions
- Restore unfinished comment and reply drafts after reloads
- Redesign comment composers and threads with suggestion previews and relative timestamps
- Replace the settings dropdown with a modal
- Move refresh to the PR header
- Add support for collapsing files with editable gitignore-style patterns, with defaults for common dependency files
- Add a circular file-view progress indicator that jumps to the next unviewed file

### Fixes

- Hide resolved review threads when a GitHub token is configured and keep the REST fallback for public PRs
- Preserve line breaks in review comment Markdown

### Chores & Refactoring

- Migrate development tooling to Vite+ and tests to Vitest
- Load Geist from Google Fonts
- Update dependencies

## v1.6.0

### Features

- Show View Diff on GitHub’s new PR Overview page, next to Files changed (#31)
- Style review comments like GitHub markdown, with syntax-highlighted code permalinks
- Show themed `+`/`−` line counts and review comment badges on file tree rows
- Keep unsupported binary files collapsed by default in the code view

### Fixes

- Stop the diff view from flashing empty when comments change on large PRs
- Skip the Shiki worker pool when `@pierre/highlights` runs on the main thread
- Wait for the code view to have height before measuring layout
- Cancel outdated async effects when the overlay remounts

### Chores & Refactoring

- Split the app into `src/app`, `src/domains`, and `src/shared`
- Keep only allowlisted themes and languages in the zip
- Remove the `@pierre/trees` patch and bump dependencies
- Add import boundary checks for domain cycles

## v1.5.0

### Features

- Resizable Diff Overlay sidebar with persisted width preference
- Prefer `@pierre/highlights` for diff syntax highlighting, with Shiki fallback
- Redesign the extension popup
- Harden viewed-files review progress and show a loading skeleton while auth/viewed-files load
- Restyle review progress with Progress and a clearer complete state
- Abbreviate huge PR counts in sidebar stats and clarify labels
- Set file tree density to compact

### Fixes

- Hide review progress in the sidebar when there is no GitHub token; show skeleton only while auth/viewed-files are loading

### Chores & Refactoring

- Split `FileTreePanel` into a module folder with an extracted search header
- Split `SidebarPrInfo` into composed property-list modules
- Drop `lucide-react` and unused dialog/dropdown-menu; use `@pierre/icons` in Select
- Replace `clsx` / `tailwind-merge` with `cn`
- Migrate to `@pierre/diffs` v1.6.x and bump other dependencies
- Apply Tailwind canonical class cleanups; drop redundant oxfmt options; misc cleanup

## v1.4.1

### Fixes

- Stop Tailwind Preflight from leaking into GitHub pages by splitting content-script CSS from the overlay stylesheet
- Fix blank overlay on Firefox by authenticating iframe messages by origin instead of `event.source`
- Fix View Diff button not appearing on client-side navigation without a page refresh
- Soften scroll lock so GitHub layout is less disrupted while the overlay is open

## v1.4.0

### Features

- Add Review Dock: docked panel for queued comments, verdict, and publish; replaces the publish dialog (#28)
- Add markdown composer for review comments and summary (#28)
- Compact diff header; move review progress and status strip to the sidebar (#28)
- Replace font size and line-height presets with numeric inputs in display settings (#28)
- Show sidebar open/closed state on the sidebar toggle (#28)
- Drive overlay chrome colors from Pierre themes via shadcn semantic tokens (#28)

### Fixes

- Fix reply trigger visibility on comment threads (#28)

### Chores & Refactoring

- Migrate overlay UI to shadcn/Tailwind and Base UI (#28)
- Replace Tabler icons with `@pierre/icons` (#28)
- Add overlay portal context so popovers, selects, and dialogs render inside the diff overlay (#28)
- Rebuild display settings, header toolbar, sidebar, image diff, and notification UI on shadcn primitives (#28)
- Remove dead code from UI refactors (#28)
- Update dependencies; patch `@pierre/trees` to v1.0.0-beta.6
- Set `dist` as output directory
- Refresh README and extension description

## v1.3.0

### Features

- Add Expand All / Collapse All for diff files (#22)
- Swap repository and branch metadata in the overlay header
- Allow copying branch names from the overlay header
- Make the overlay header responsive on smaller screens (#25)
- Customize code and tree fonts in settings (#26)
- Preview image changes inline in PR diffs with before/after panes (#27)
- Add image lightbox compare modes (2-up, swipe, onion) with zoom, pan, and blink (#27)
- Prefetch and cache image blobs; show a placeholder for non-image binary files (#27)
- Add Images settings for default compare mode and checkerboard background (#27)

### Fixes

- Resolve oxlint `react-hooks/exhaustive-deps` warnings

### Chores & Refactoring

- Reorganize DiffOverlayHeader and DisplaySettings components (#24)

## v1.2.0

### Features

- Add PR review flow with viewed files and batched reviews
- Add standalone tab and context menu support for opening PR diffs, including dynamic tab titles and background open
- Add PR stats and info panels to the sidebar
- Add collapse/expand chevron toggle to diff file headers
- Add refresh button to the diff overlay
- Set default hunk separator to `line-info`
- Integrate `@pierre/theming` as the theme layer (#16)
- Improve overlay header layout and fix popover opacity on Everforest themes (#14)

### Fixes

- Lock GitHub page scroll while Diffy overlay is open
- Render CodeView immediately when opening the overlay iframe
- Propagate upstream GitHub error details to the user
- Keep file tree search focus while filtering (#13)
- Pass `colorScheme` to FileTree host for icon theme switching

### Chores & Refactoring

- Migrate GitHub API client to Octokit (#17)
- Migrate overlay data fetching to TanStack Query
- Extract review logic from DiffOverlay into dedicated hooks
- Store GitHub token in `browser.storage.local`
- Extract query strings and add generated API types
- Warn about fine-grained PAT incompatibility with review flow (#18)
- Extract error strip bar into a separate component
- Update dependencies
- Add CONTRIBUTING.md and refresh README, demo video, and add-on link images

## v1.1.0

### Features

- Redesign the popup with better state handling and token validation (#12)
- Show PR author, state, draft status, date, and labels in overlay header
- Show file fetch progress while loading PR diff
- Add rate-limit warning, empty PR state, and inline error toast
- Add display settings to diff header with browser.storage.sync persistence (#10)
- Replace spinner with progress bar in LoadingOverlay
- Add rate-limit tracking to GitHub API module
- Add Open Sans font for consistent typography across overlay, popup, and web components

### Fixes

- Register .mts/.cts custom extensions for syntax highlighting
- Use portable worker via wxt publicAssets for same-origin dev support
- Prevent indefinite hang on theme resolution failure

### Chores & Refactoring

- Reorganize src/lib into domain-based subdirectories
- Extract context providers, group components by domain
- Remove dead code and unused CSS
- Update dependencies
- Add Edge and Safari build scripts
- Update extension description and simplify autoIcons config
- Rename Markdown import to MarkdownToJsx
- Revert back to 128px logo img
- Fix pnpm-workspace.yaml placeholder values
