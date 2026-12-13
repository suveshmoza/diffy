# Contributing

Thanks for your interest in diffy!

When contributing:

1. Use [Conventional Commits](https://www.conventionalcommits.org/) for commit messages (e.g. `feat: add refresh button`, `fix: expand file when unmarking as viewed`).
2. Keep PR descriptions clear and concise.

## Prerequisites

- [Vite+ CLI](https://viteplus.dev/guide/)
- [Node.js](https://nodejs.org/) >=22.22.1

## Development

```bash
git clone git@github.com:suveshmoza/diffy.git
cd diffy
vp install
vpr dev
```

`vpr dev` watches for changes and rebuilds the extension. Reload the unpacked extension in your browser after each rebuild.

Load the Chrome development build from `dist/chrome-mv3-dev`. The Chrome production build goes to `dist/chrome-mv3`.

Use `vpr` to invoke the WXT scripts for development, builds, and packaging.

```bash
vpr check     # Format, lint, and TypeScript checks
vp test       # Vitest unit suite (WxtVitest + fake-browser)
pnpm build && pnpm test:e2e   # Playwright extension smoke (needs dist/chrome-mv3)
```

Unit tests use [WXT’s Vitest plugin](https://wxt.dev/guide/essentials/unit-testing.html) (`WxtVitest`) so `browser` is the in-memory `@webext-core/fake-browser`. Prefer `fakeBrowser.storage` / `fakeBrowser.reset()` over stubbing the `browser` global.

E2E tests follow [WXT’s Playwright guide](https://wxt.dev/guide/essentials/e2e-testing.html): load the unpacked build from `dist/chrome-mv3` and exercise the popup. Install the browser once with `pnpm exec playwright install chromium`.

Git hooks (Vite+):

- **pre-commit** (`.vite-hooks/pre-commit`) — `vp staged` lint/format on staged files
- **pre-push** (`.vite-hooks/pre-push`) — `vp test` before a push (unit only; e2e runs in CI)

Enable the dispatcher in each clone with `vp hooks enable` (or `vp config`).

Pull requests run GitHub Actions (`.github/workflows/ci.yml`): `pnpm check` + `pnpm test`, and a separate job that builds the extension and runs `pnpm test:e2e`. Workflows are also audited by [zizmor](https://docs.zizmor.sh/) (`.github/workflows/zizmor.yml`).

## Build

```bash
vpr build          # Chrome
vpr build:firefox  # Firefox
vpr build:edge     # Edge
vpr build:safari   # Safari
vpr zip            # Chrome ZIP
vpr zip:firefox    # Firefox ZIP
vpr zip:edge       # Edge ZIP
```

## Load in Chrome

1. Build the extension, or keep `vpr dev` running.

   ```bash
   vpr build
   ```

2. Open `chrome://extensions`.
3. Enable **Developer mode**.
4. Click **Load unpacked**.
5. Select the build output folder:
   - `vpr dev` → `dist/chrome-mv3-dev`
   - `vpr build` → `dist/chrome-mv3`

## Load in Firefox

1. Build for Firefox.

   ```bash
   vpr build:firefox
   ```

2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on…**.
4. Select `dist/firefox-mv2/manifest.json`.

To remove the extension, use **Remove** on the extension card (Chrome) or reload the temporary add-on page (Firefox).

## Project structure

```text
diffy/
├── e2e/                 # Playwright extension smoke tests
├── src/
│   ├── app/             # Overlay React composition root
│   ├── domains/         # Feature slices (code-view, diff, github, review, theming, …)
│   ├── entrypoints/     # background, github-pr.content, overlay, popup
│   ├── modules/         # WXT modules (shiki-pruner)
│   ├── shared/          # Shared UI and utilities
│   ├── test/            # Vitest setup (fakeBrowser.reset)
│   └── types/
├── patches/             # pnpm patchedDependencies (@pierre/trees)
├── playwright.config.ts # Extension e2e runner
├── vite.config.ts       # Vite+ checks, WxtVitest, staged-file rules
└── wxt.config.ts        # Extension entrypoints, manifest, and build hooks
```

## Syntax highlighting languages

Syntax highlighting is powered by [Pierre Diffs](https://diffs.com/docs), which selects one highlighter backend at runtime:

- **[Highlights](https://diffs.com/docs#highlights)** when WebAssembly SIMD is available (the usual case)
- **[Shiki](https://shiki.style/) JS** (`shiki-js`) as a fallback when WASM is unavailable or blocked

Only one backend is active per page. To keep the extension size small, we do not ship every Shiki grammar or theme. Languages and themes are controlled by hand-maintained **allowlists** (preload + pruning unused chunks from production builds).

### Files

| File                                          | Editable? | Role                                                             |
| --------------------------------------------- | --------- | ---------------------------------------------------------------- |
| `src/domains/diff/highlighting/lang-ids.json` | **Yes**   | Allowlist of canonical language ids to load and keep in the zip  |
| `src/domains/diff/highlighting/lang-ids.ts`   | No        | Typed re-export of `lang-ids.json` for app / worker preload code |
| `src/domains/theming/model/theme-ids.json`    | **Yes**   | Allowlist of theme names offered in the UI and kept in the zip   |
| `src/domains/theming/model/theme-ids.ts`      | No        | Typed re-export of `theme-ids.json` for catalog / preload code   |
| `src/modules/shiki-pruner.ts`                 | No        | On `vpr build`, prunes Shiki chunks using the allowlists         |

### Languages

Use [Shiki **canonical** language ids](https://shiki.style/languages) (the **ID** column, not Alias) — e.g. `python`, `typescript`, `shellscript`, `docker`. Aliases like `ts` / `py` / `sh` still work at highlight time; do not list them in `lang-ids.json`.

Edit `src/domains/diff/highlighting/lang-ids.json`, then run `vpr build` and reload the extension.

### Themes

Theme names match Pierre / Shiki theme ids (e.g. `pierre-dark`, `pierre-light`). The default allowlist is the Pierre family only; adding a Shiki theme name (e.g. `catppuccin-mocha`) keeps its grammar chunk and makes it selectable in the UI.

Edit `src/domains/theming/model/theme-ids.json`, then run `vpr build` and reload the extension. Saved themes removed from the allowlist fall back to `pierre-light` or `pierre-dark`.
