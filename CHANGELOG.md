# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.7.8] - 2026-12-25

### Fixed
- Touch: content that scrolls across the drag direction could not be scrolled. This affected long content in a left or right drawer and carousels in a bottom or top drawer. A swipe along such content now scrolls it instead of dragging the drawer.
- With a mouse, releasing a drag clicked the row, label or checkbox under the pointer. That click is now swallowed when the pointer moved at least 5px.
- If the browser lost the `mouseup` (for example Ctrl+click on macOS opening the context menu), the drawer kept following the pointer with no button pressed. The drag now ends.
- `Tab` could leave a modal drawer whose first or last field is a radio group.
- Inside a shadow root, `Tab` always jumped back to the first control, and closing did not return focus to the opener.
- A drawer that starts open with `container={mounted ? document.body : null}` lost focus to the page when the container changed.
- When one drawer closed while another was mounted already open, focus went to the page behind instead of staying in the new drawer.
- Pinch-zooming the page shrank the drawer.
- The page behind a modal drawer still scrolled when `<html>` has its own `overflow` (such as `overflow-y: scroll`). `<html>` is now locked too, and its inline style restored.
- The page shifted sideways on open with `scrollbar-gutter: stable`.

### Documentation
- README, guide, `SKILL.md`, `CONTRIBUTING.md` and `RELEASING.md` rewritten in shorter, plainer language. `SECURITY.md` now says that provenance starts with 2.7.7 and describes Content Security Policy behaviour.

## [2.7.7] - 2026-12-25

### Release Integrity
- Enable tag-triggered npm OIDC Trusted Publishing (`release.yml`, `environment: npm`) with SLSA provenance attestation.

## [2.7.6] - 2026-12-25

### Documentation
- Streamlined `README.md` for concise scannability.

## [2.7.5] - 2026-12-25

### Fixed
- Return early from `releaseBackgroundScaleElement` when `drawerId` is not active and clear `scaledTargetsRef` immediately on close so stacked/closing drawers do not cancel another drawer's restore timer.
- Support RTL horizontal scroll handoff in `canDragWithScrollableAncestors`.
- Preserve stylesheet `body` `padding-right` when `acquireBodyScrollLock` locks scroll.
- Fixed CI badge URL, `SKILL.md` numbering, `AGENTS.md`, and streamlined `README.md`.

## [2.7.4] - 2026-12-24

### Fixed
- **With `spring`, a viewport resize during the animation (rotation, on-screen keyboard) was lost:** the drawer settled on its old size.
- **Changes that arrive while the panel is pressed are applied on release.** A new `activeSnapPoint`, `ref.snapTo()` or a viewport resize during a press without movement was dropped, and the drawer disagreed with its prop until the next change.
- A new `verticalRatio` set by the same press that touches the panel is no longer lost.

## [2.7.3] - 2026-12-24

### Fixed
- **With `spring`, a tap during an animation left the drawer between two snap points.** Touching or clicking the panel stops a running spring so it can be dragged; a release without movement never started it again, so the panel stayed where it was (for example 321px instead of 400px). The animation now continues to the active snap point. The default CSS-transition mode was not affected.

### Maintenance
- Dev dependencies: TypeScript 6.0.3, `eslint` 10.17.0, `globals` 17.15.0 (the built output is byte-identical).

## [2.7.2] - 2026-12-23

### Fixed
- **Closing the drawer during a drag left the gesture running.** When the drawer was closed while a drag was in progress (`open={false}` from your code, `Escape`, `ref.close()`), later pointer moves kept resizing the closing (`aria-hidden`) panel, the release reported `onSnapPointChange` / `onDragEnd` with a snap point for a closed drawer, and the next open started from the size the aborted drag left behind instead of animating from 0. The gesture now ends when the drawer closes, without snapping. `onDragEnd` still fires once for a gesture that moved (`dismissed: true`, `velocity: 0`), so `onDragStart` / `onDragEnd` stay paired.
- **Multi-touch: the sheet jumped to a second finger.** Touch drags followed `touches[0]`, so with a second finger down, lifting the first one moved the sheet by the distance between the two fingers. Touch drags now follow the finger that started them (`Touch.identifier`) and end when that finger lifts; a second finger no longer restarts the gesture. If the starting finger's `touchend` never arrives (its target was removed from the DOM), the next touch ends that gesture normally and starts a new drag, also when the browser gives the new finger the same `identifier` (a lone finger is often `0`).

### Maintenance
- Dev dependencies, superseding the Dependabot PRs: `eslint` 10.15.0 with `@eslint/js` 10.0.1, `globals` 17.14.0, `@testing-library/jest-dom` 8.0.0, `tsup` 9.0.0 (every resolved version at least 7 days old). tsup 9 changes no JavaScript output: the 2.7.1 source built with tsup 9 is byte-identical to the published 2.7.1 `dist/index.js` / `dist/index.cjs`. The declaration files list the type-only exports in a separate `export type { … }` statement (same names).
- Development now needs Node ≥ 22.18 (tsup 9, ESLint 10, jest-dom 8). The Node 18 and 20 CI legs (still covered by `engines`) no longer run lint or the tests; they type-check, build with Node 24, and smoke-test, server-render and pack-check the bundles on their own Node. The package itself still supports Node ≥ 18 (`engines` unchanged).
- Dependabot ignores TypeScript ≥ 7 (no JavaScript API yet for ts-jest, typescript-eslint and tsup's declaration build) and groups ESLint majors with `@eslint/js`.
- `SECURITY.md`: 2.7.1 was published manually and has no provenance attestation; the CHANGELOG date of 2.7.1 is corrected to its publish date.

## [2.7.1] - 2026-12-23

### Fixed
- **Two copies of the library on one page left the page unscrollable.** With the ESM and CJS builds both loaded (dual-package hazard) or two installed versions, each copy kept its own scroll-lock count: closing the drawers in open order unlocked the body while one was still open and finally restored `overflow: hidden`. The same snapshot problem left the background wrapper scaled, and one `Escape` closed one drawer of each copy. The lock count, open-drawer stack, drawer ids and background-scale registry now live in one page-wide object (`globalThis[Symbol.for('draggable-react-drawer.shared-state.v1')]`) shared by every copy from this version on.
- **Focus trap: hidden tabbables let `Tab` leave the dialog.** A `display: none` or `visibility: hidden` button as the last tabbable meant `Tab` on the last visible control was not intercepted, and `Shift+Tab` on the first control "wrapped" to the hidden element (browsers ignore `focus()` on it) so focus did not move. The trap now wraps to the first / last rendered tabbable (`checkVisibility()` where available, computed styles otherwise).

### Behaviour changes
- **`modal={false}` drawers return focus to the opener when they close with focus inside.** Previously focus stayed on an element inside the `aria-hidden` closing panel and then fell back to `<body>` when the panel unmounted. Focus moves with `preventScroll`, so a page scrolled while the drawer was open stays where it is (it does not jump back to the opener). Focus that is elsewhere on the page when the drawer closes is not touched, and focus is still not moved when a non-modal drawer opens.

### Security / maintenance
- Release workflow: the credential-free `verify` job now also checks that the commit is on `origin/main` (for `main` and tag runs) and ends the run successfully, without a publish job, when the version is already on npm; `publish` runs `npm publish --ignore-scripts`, re-checks the tarball name / version and requires npm ≥ 11.5.1 for trusted publishing. Trusted publishing (OIDC) is the documented path; `NPM_TOKEN` is a fallback only. `publishConfig` sets `access: public` (provenance comes from the workflow's `--provenance`, so a manual `npm publish` outside CI keeps working).
- GitHub Actions moved to node24-runtime releases pinned by SHA (checkout v7.0.1, setup-node v7.2.0, upload-artifact v7.0.2, download-artifact v8.0.2, configure-pages v6.0.0, upload-pages-artifact v5.0.1, deploy-pages v5.0.1); the demo deployment was unpinned on Node 20 with workflow-wide `pages` / `id-token` write. `persist-credentials: false`, job timeouts, `npm ci --ignore-scripts`, no dependency cache in release / Pages jobs, `npm audit signatures` in CI, exact `publint` / `@arethetypeswrong/cli` versions. The demo deployment is split into a read-only build job and a deploy-only job that alone holds `pages` / `id-token` write.
- CI adds Node 26 (active LTS since 2026-10-28). Node 18 and 20 are end-of-life upstream but stay in CI because `engines` remains `>=18`.
- Dependabot for npm and GitHub Actions (grouped, 7-day cooldown).
- Dev dependencies (every resolved version at least 7 days old, lockfile re-resolved with `npm install --before=2026-12-16`): `@testing-library/user-event` 14.6.15, `@types/react` 19.3.4, `typescript-eslint` 8.76.0. Scoped `overrides` move the dev-only `glob` (→ 14.0.9), `minimatch` (→ 11.0.13) and `esbuild` (→ 0.28.2) past GHSA-3g3m-2fjr-6pw4, GHSA-qxr8-q827-836c, GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4 and GHSA-g7r4-m6w7-qqqr; the built `dist` is byte-identical. The only remaining `npm audit` finding is dev-only and not reachable (no runtime dependencies): `parse5` < 8.1.1 via `jsdom` 26 (GHSA-wp8c-jm64-5g84; parse5 8.1.1 is ESM-only and `jsdom` ≥ 27 drops Node 18).
- `SECURITY.md`: supported versions `2.7.x`, private vulnerability reporting, release / supply-chain notes.

## [2.7.0] - 2026-12-22

### Behaviour changes
- **Fast flicks now step to the adjacent snap point instead of dismissing from anywhere.** In 2.6 a quick 40–60px downward flick on a fully open sheet with `snapPoints={[0, 0.5, 1]}` closed it, skipping `0.5`, and upward flicks were ignored. A flick (faster than 0.5 px/ms) now moves to the next snap point beyond the release position in the flick direction, up or down, and only dismisses when no non-zero snap point lies below (same idea as vaul and Base UI). **To keep the 2.6 behaviour pass `fastSwipeDismiss="any"`** (it reproduces the 2.6 release rules exactly).
- **Slow releases need a minimum downward drag when the lowest snap point is small** (default `fastSwipeDismiss="lowest"` only). In 2.6 any slow release at or below `dismissThreshold` (T, 25% of the viewport) closed the drawer, even a few pixels' drag, or a drag *up*, from a `'148px'` / `0.185` peek. Now, with L the lowest non-zero snap point (viewport fractions), the release must also have moved the drawer down by D = L/2 when L ≤ 4T/3, D = 2T − L when 4T/3 < L < 2T. When L ≥ 2T nothing changes: such arrays behave exactly as in 2.6 (checked against the 2.6 source on 6,000 slow and medium-speed releases). Consequences:
  - A `'148px'` peek needs a 74px slow drag to close on any viewport at least 444px tall, and an upward drag never closes it.
  - The default `[0, 0.25, 0.5, 0.75, 1]` (L = T) needs a downward drag of at least 12.5% of the viewport: unchanged for releases that start at `0.5` or above, but a release that starts at `0.25` (or from a free size below 37.5%) must end at or below 12.5% instead of 25%.
  - `fastSwipeDismiss="any"` keeps the 2.6 rule.
- Window / `visualViewport` resize handling is batched into one update per animation frame (it used to run synchronously for every event).
- `onHeightChange` is no longer called again with an unchanged size (resize events without a viewport change, drags clamped at the largest snap point).

### Added
- **px / rem snap points:** `snapPoints`, `activeSnapPoint` and `defaultSnapPoint` accept `'148px'` / `'20rem'` strings next to fractions, e.g. `snapPoints={[0, '148px', 0.5, 1]}`. They are clamped to the viewport and keep their pixel size when the viewport (or virtual keyboard) resizes. Numbers are still fractions; values above `1` are clamped to `1` (they do not mean pixels). New exported types `SnapPointValue` and `SnapPointInput` (what the props accept: `SnapPointValue` or any string, so `const snaps = [0, '148px', 1]` and `as const` arrays type-check); `snapPoints` is now `readonly SnapPointInput[]`. Code that reads `DrawerProps['activeSnapPoint']` as a `number` needs a type guard. Invalid strings (`'-10px'`, `'50%'`, `'1e2px'`) are ignored as before, now with a development warning; numbers outside `0`–`1` (usually pixels meant as `'400px'`) are still clamped and also warn in development. `SnapPointInput` accepts any string, so mistakes like `'50%'` are caught by that warning rather than by TypeScript. `SnapPoint` is unchanged. `onSnapPointChange(snapPoint, index)` still reports the resolved fraction, so use `snapPoints[index]` for the value as written.
- **`unstyled`** (default `false`): drops the cosmetic inline styles (panel background, shadow, corner radius and `outline: none`, backdrop colour, handle bar size/colour) so Tailwind or other classes apply without `!important`. Position, size, transitions, z-index, pointer events, `touch-action`, backdrop opacity and the handle's hit area are kept. The handle bar now has the `draggable-react-drawer-handle-bar` class.
- **`onOpenChangeComplete(open)`** (Base UI naming): `true` once the opening transition or spring settles (or as soon as a drag, `snapTo`, `setHeight` or a controlled snap change takes over), `false` right after `onCloseComplete`.
- **`fastSwipeDismiss`**: `'lowest'` (default) or `'any'` (2.6 behaviour). New exported type `DrawerFastSwipeDismiss`.
- `./registry/draggable-drawer.json` subpath export.
- Docs: Base UI Drawer comparison and prop mapping, a "Do / Don't" list for AI coding agents in `llms.txt`, and a test that fails when a `DrawerProps` key is missing from `docs/GUIDE.md` or `llms.txt` or when version strings drift.

### Fixed
- **StrictMode stole focus from `autoFocus` children** in development (Next.js App Router dev runs StrictMode): the simulated unmount ran the "restore focus on unmount" cleanup while the panel was still mounted, and the panel then took focus. The 2.6 `autoFocus` fix now also holds under StrictMode.
- **Inline drawers inside a link, `[data-no-drag]` region or `.drawer-handle` element** could not be dragged by their body (or treated every target as a handle): the interactive/handle checks walked past the panel. Ancestors that contain the panel are now ignored; interactive children portaled out of the panel (popovers, selects) still never start a drag.
- **The shadcn registry block's Tailwind classes never applied** (`dark:bg-…`, `rounded-none`, `bg-black/50`) because inline styles always win. The block now uses `unstyled` and styles everything with classes.
- **`data-snap-index` went stale** when `snapPoints` changed while open, or when the viewport resized after `setHeight()` with `px` / `rem` snap points.
- **Background scaling re-queried the DOM on every drag frame** (`querySelectorAll` and five style writes per pointer move with `shouldScaleBackground`). Elements are now reused for the duration of a gesture and unchanged frames are skipped.
- **Source maps are no longer published.** They pointed at `src/`, which is not in the package, and were off by one line because of the `"use client"` banner. The tarball shrinks from about 103 kB to 52 kB (374 kB to 159 kB unpacked). `npm run build:dev` still builds correctly offset maps for local debugging.
- The test suite failed on Node 18 (a `matchMedia` mock was not restored on Node 18's vm context). CI now also runs Node 18, which `engines` (`>=18`) claims.

### Maintenance
- CI: Node 18/20/22/24 × React 18/19, plus `publint`, `@arethetypeswrong/cli` and `npm audit --omit=dev`.
- Optional `release.yml` workflow (setup in CONTRIBUTING.md → Releasing): manual dispatch only, dry run by default. A `verify` job runs the full gate without credentials and packs the tarball once; the `publish` job runs in the `npm-publish` environment (required reviewers are configured there), is the only job with `id-token: write` and `NPM_TOKEN`, checks out, installs and builds nothing, and publishes the tested tarball with provenance. It refuses a real publish outside `main` or a matching `v*` tag, fails if the version is already on npm, and uses the `latest` dist-tag only for a stable version greater than the current `latest` (otherwise the `dist_tag` input is required). Actions in CI and release are pinned by commit SHA.
- Bundle size: about 10.5 kB gzip (ESM, was 8.6 kB in 2.6), mostly for `px` / `rem` snap points.

## [2.6.0] - 2026-12-21

### Added
- **`onOpenChange`** — Radix / vaul / shadcn-style alias of `setOpen`. `setOpen` is now optional; when both are passed both are called.
- **`dismissible`** (default `true`) — `false` ignores Escape, backdrop click and swipe-to-dismiss (a low release settles on the smallest non-zero snap point). `open={false}`, `ref.close()`, `snapTo` and a custom `onBackdropClick` still work.
- **`handleOnly`** (default `false`) — drags start only from the built-in handle or `.drawer-handle` / `.draggable-react-drawer-handle` elements, so body text stays selectable (chat transcripts, code).
- **`initialFocus`** — ref of the element to focus when a focus-trapping drawer opens.
- **`onDragStart` / `onDragEnd`** — gesture lifecycle callbacks; `onDragEnd` receives `DrawerDragEndInfo` (`size`, `velocity` in px/s, `snapPoint`, `snapIndex`, `dismissed`). New exported type `DrawerDragEndInfo`.
- Development-only `console.warn` when the dialog has no `aria-label` / `aria-labelledby`, or when an open drawer has neither `setOpen` nor `onOpenChange`.
- `npm run test:dist` smoke test for the built bundles; CI now runs Node 20/22/24 × React 18/19 and `npm pack --dry-run`.
- Docs: AI assistant / streaming chat recipe and a vaul migration table (GUIDE, llms.txt, SKILL.md).

### Fixed
- **SSR hydration mismatch:** drawers rendered with `open={true}` on the server caused a `style` attribute mismatch on hydration (server size `0` vs measured client size; also the reduced-motion transition). The hydration render now matches the server markup and animates afterwards.
- **`autoFocus` children lost focus:** opening a focus-trapping drawer moved focus from a child's `autoFocus` element to the panel, and closing restored focus to that child instead of the opener. Focus now stays on the child and returns to the real opener.
- **Focus trap wrap-around:** elements with a negative `tabIndex` (e.g. `<a href tabIndex={-1}>`) and controls inside a disabled `<fieldset>` were treated as first/last tabbable, letting `Tab` escape the drawer. `iframe`, `summary`, `audio`/`video[controls]` and `contenteditable` are now recognised as tabbable.
- **Escape during IME composition** (Chinese / Japanese / Korean input) closed the drawer; it is now ignored while composing.
- **Layout shift on scroll lock:** locking body scroll removed the scrollbar and shifted the page; `padding-right` now compensates for the scrollbar width and is restored on unlock.

## [2.5.0] - 2026-12-20

### Added
- **Nested drawers coordination (`NestedDrawerContext`):** Drawers rendered inside another `<Drawer>` now coordinate automatically across 2+ levels: setting `data-nested-open="true"` on ancestors, applying subtle reversible depth scale/offset (respecting `prefers-reduced-motion: reduce`), auto-incrementing default `zIndex` by `+10` per level when omitted, isolating nested pointer/touch/backdrop events, and yielding drag, `Escape`, and `Tab` focus-trap ownership to the topmost open drawer (even when root and child mount open simultaneously). Exported `NestedDrawerContext` and `NestedDrawerContextValue`.
- **iOS-style background scaling (`shouldScaleBackground` & `backgroundScaleTarget`):** Opt-in background wrapper scaling (`shouldScaleBackground = false`, `backgroundScaleTarget = '[data-drawer-wrapper]'`) that smoothly scales, translates, and rounds corners while open or dragging, with ref-counted inline-style snapshot/restore across stacked drawers, synchronous cleanup on unmount, invalid CSS selector protection, and `prefers-reduced-motion` support.
- **`modal="trap-focus"` (`DrawerModalMode`):** Extended `modal` to accept `'trap-focus'`, which captures/restores focus and traps `Tab` inside the drawer without setting `aria-modal` or defaulting `backdrop` / `lockScroll` to `true`. Existing `true`/`false` semantics are unchanged.
- **Tailwind `data-*` state attributes:** Added `data-state` (`"open" | "closed"`), `data-dragging` (`"true" | "false"`), `data-expanded`, `data-position`, `data-snap-index`, and `data-nested-open` on drawer elements (plus `data-state`, `data-dragging`, `data-position` on backdrop and handle).
- **shadcn/ui registry block & AI discoverability files:** Added `registry/draggable-drawer.json`, `llms.txt` (exported via `"./llms.txt"`), `AGENTS.md`, `SECURITY.md`, and `skills/draggable-react-drawer/SKILL.md`.

### Fixed
- **Focus trap escape paths:** Fixed `Shift+Tab` from the dialog panel itself and `Tab`/`Shift+Tab` when focus escapes outside the panel; skipped `<input type="hidden">`, `[hidden]`, `[inert]`, and `aria-hidden="true"` descendants inside the drawer; checked `isConnected` before restoring focus on close; ensured `wasFocusedOnOpenRef` resets on close even if `modal` changed while open.
- **Stuck drags on window blur / background tab:** Ended active non-touch drags on `window` `blur` and active drags on `document` `visibilitychange` (`hidden`).
- **Open/close race conditions:** Cancelled pending open `requestAnimationFrame` when `snapTo()`, `setHeight()`, or drag starts immediately after opening, and cleared/guarded close-spring `onComplete` so rapid close -> reopen cannot unmount the reopened drawer.
- **Input & DOM safety:** Guarded `document.body` existence in scroll lock, guarded `window.matchMedia` returning `undefined`, sanitized non-finite `animationDuration`, `dismissThreshold`, `zIndex`, and `setHeight()` inputs, excluded `summary` and `contenteditable` from panel drag initiation, set `pointer-events: none` on exiting backdrop/panel, treated `overflow: overlay` as scrollable in `nestedScroll`, and added `aria-hidden="true"` to the decorative drag handle.
- **Nested drawer effect order:** `openDrawerStack` now ranks entries by nesting `depth` before registration order so child drawers always take `Escape` and `Tab` priority over parent drawers when both mount with `open={true}`.

## [2.4.0] - 2026-12-13

### Fixed
- **`"use client"` directive restored in the build output.** tsup's tree-shaking pass dropped the esbuild banner, so published bundles lacked the directive needed by the Next.js App Router. It is now prepended after the build.
- **Touch drags cut short on mobile:** Touch-initiated gestures are now tracked exclusively through `touchmove` / `touchend` / `touchcancel`. Previously the browser's `pointermove` (dispatched before `touchmove`) locked the move channel to `pointer`, so `touchmove` never called `preventDefault()`, the page started panning and the resulting `pointercancel` ended the drag. `pointercancel` / `pointerup` / `mouseup` no longer end touch gestures; mouse gestures are unchanged.
- **Missing `touchcancel` handling:** A cancelled touch (e.g. system gesture, incoming call) now ends the drag instead of leaving the drawer stuck in a tracking state.
- **`snapTo(index)` / `onSnapPointChange` index mismatch:** Indices now refer to the `snapPoints` array exactly as passed (as documented), instead of an internally sorted and filtered copy. Non-finite entries are ignored but keep their slot.
- **Controlled `activeSnapPoint`:** When `activeSnapPoint` is a finite number, drag releases and `snapTo` now report through `onSnapPointChange` and settle onto the next rendered `activeSnapPoint`; re-setting the prop to a value it had before a drag now takes effect.
- **Listener churn with inline `snapPoints`:** Snap points are memoized by value and window drag listeners are attached once per gesture via refs, instead of being re-attached on every drag frame when `snapPoints={[...]}` is written inline.
- **Stacked drawers & `Escape`:** A module-level open-drawer stack ensures only the topmost open drawer handles `Escape` (and stops its propagation); `Escape` events already `preventDefault`-ed by content are ignored. Only the topmost modal drawer traps `Tab`.
- **Focus restoration on unmount:** A modal drawer unmounted while open now restores focus to the previously focused element.
- **Package `exports`:** CommonJS consumers now resolve `./dist/index.d.cts` types (`"type": "module"` package); added the `./package.json` subpath.

### Changed (behaviour)
- With a numeric `activeSnapPoint`, a drag that the parent does not acknowledge (by updating `activeSnapPoint` in `onSnapPointChange`) now springs back to the controlled value, and `ref.snapTo()` to a non-zero snap only notifies `onSnapPointChange`. Use `defaultSnapPoint` (or omit `activeSnapPoint`) for uncontrolled behaviour.
- With unsorted `snapPoints` or non-finite entries, the `index` passed to/reported by `snapTo` / `onSnapPointChange` changes to the original array index. Sorted arrays (including the default) are unaffected.
- With multiple drawers open, `Escape` now closes only the topmost one.
- With `draggable` and `nestedScroll={false}`, the panel now sets `touch-action: none` (overridable via `style`).

### Documentation
- `docs/GUIDE.md`: added `modal`, `activeSnapPoint`, `defaultSnapPoint` to the prop table; `backdrop` / `lockScroll` default to `modal`; `aria-modal` only when `modal`; documented that swipe-to-dismiss and `dismissThreshold` require a `0` snap point (unchanged, intentional: omitting `0` is how to build a non-dismissable sheet); documented that `container` defaults to inline rendering (unchanged for compatibility) and how to portal to `document.body` when transformed ancestors break `position: fixed`; added stacked-drawer and touch sections.
- Marked the unused `DrawerState` type and the inert `unstable_useFormStatus` / `unstable_useFormState` props as `@deprecated` (still exported/accepted).
- Cleaned `.npmignore` of non-existent `rollup.config.js` / `.babelrc` entries (the `files` field controls the published tarball).

## [2.3.0] - 2026-12-07

### Added
- **Controlled & Uncontrolled Snap Point Props:** Added `activeSnapPoint?: number | null` for controlled snap point transitions and `defaultSnapPoint?: number` (takes precedence over `verticalRatio` when provided).
- **Non-Modal Drawer Mode (`modal`):** Added `modal?: boolean` (default `true`). When `false`, omits `aria-modal`, skips focus stealing and Tab focus trapping, and defaults `backdrop` and `lockScroll` to `false` (unless explicitly overridden), while still honoring `closeOnEscape`.

### Fixed
- **Move Channel Velocity Locking:** Locked onto the first active move channel (`pointer` / `mouse` / `touch`) per gesture so browsers firing both `pointermove` and `mousemove` do not double-sample `0` instantaneous velocity on swipe release.
- **`keyboardAware` Snap Ratio Preservation:** Tracked the active snap ratio across `snapTo`, drag settle, `activeSnapPoint`, and `open` so viewport / virtual-keyboard resizes preserve the current snap point instead of resetting to `verticalRatio`.
- **Ref-Counted Body Scroll Lock:** Added module-level `scrollLockCount` and `savedBodyOverflow` tracking so overlapping/nested drawers never prematurely restore `document.body.style.overflow`.
- **Reactive `prefers-reduced-motion`:** Subscribed to `window.matchMedia('(prefers-reduced-motion: reduce)')` `'change'` events with cleanup and SSR safety.

## [2.2.0] - 2026-12-06

### Added
- **Nested Scrollable Content Handoff (`nestedScroll`):** Enabled by default (`true`), walks scrollable ancestors inside the drawer and allows drawer drag only at scroll boundaries (`scrollTop <= 0` for `bottom`, symmetric bounds for `top`, `left`, and `right`) while keeping `.drawer-handle` and non-scrollable headers always draggable.
- **Velocity-Preserving Spring Physics (`spring`):** Added `spring?: boolean | SpringConfig` (`{ stiffness, damping, mass }`) with a zero-dependency semi-implicit Euler spring solver on `requestAnimationFrame`, preserving release velocity and falling back cleanly on `prefers-reduced-motion: reduce` or environments without `requestAnimationFrame`.
- **Exports & Demo:** Exported `SpringConfig` from `src/index.ts` and `src/types.ts`, upgraded `demo/index.html` with a 40-item scrollable release notes list and `spring` toggle, and expanded tests and documentation.

## [2.1.0] - 2026-12-05

### Added
- **Ergonomic Handle Options:** Added `dragHandle?: boolean` (optional alias/override for `showHandle`) and `handleStyle?: CSSProperties`.
- **Panel Drag Fallback:** When `dragHandle={false}` / `showHandle={false}` with `draggable={true}`, non-interactive panel areas remain draggable while interactive controls (`button`, `a`, `input`, `textarea`, `select`, `[data-no-drag]`) stay clickable.
- **GitHub Pages Live Demo & CI:** Replaced legacy Vite stub in `demo/index.html` with a zero-build React 19 + `./dist/index.js` interactive demo and added GitHub Actions CI & Pages workflows.
- **Documentation:** Slimmed `README.md` for npm clarity and added comprehensive `docs/GUIDE.md`.

### Fixed
- **Inline Callback Stability:** Stabilized `onHeightChange`, `onSnapPointChange`, `onCloseComplete`, and `setOpen` refs so inline callbacks never reset `snapTo()` targets, interrupt live drags, or restart closing timers.
- **Dynamic Focus & Restoration:** Fixed focus capture when `open` transitions from `false` to `true` (waiting until panel mounts) and reliable focus restoration on close.
- **Zero-Churn Drag Listeners:** Removed `currentSize` from the window drag listener effect dependencies, avoiding listener re-attachment on every frame.
- **Multi-Position Handle Alignment:** Positioned the drag handle on the exposed inner edge with row/column flex orientation for `bottom`, `top`, `left`, and `right` drawers.

## [2.0.0] - 2026-12-05

### Breaking / Major Changes
- **Zero Runtime Dependencies:** Removed `antd-mobile` `FloatingPanel` dependency (`antd-mobile` and `antd` removed from `peerDependencies`). Dragging, snapping, and animations are now implemented natively with zero external UI dependencies.
- **Standalone Exports:** Updated `package.json` `"exports"` map with `"types"` first, `dist/index.js` (ESM), `dist/index.cjs` (CJS), and `dist/index.d.ts`.

### Added
- **Multi-Position Support:** Added `position?: 'bottom' | 'top' | 'left' | 'right'`.
- **Full Ref API:** Exposed `DrawerRef` via `React.forwardRef` (`open`, `setHeight`, `snapTo`, `close`, `element`).
- **Accessibility & UX:** Body scroll lock (`lockScroll`), focus capture & restoration on close, Tab focus trap inside dialog, `closeOnEscape`, `closeOnBackdropClick`, `prefers-reduced-motion` support, and `visualViewport` resize awareness.
- **Customization & Callbacks:** Added `draggable`, `showHandle`, `dismissThreshold`, `zIndex`, `container` (portal), `handleClassName`, `backdropClassName`, `backdropStyle`, `onHeightChange`, `onSnapPointChange`, and `onCloseComplete`.

### Fixed
- **SSR Safety:** Eliminated direct `window` access during initial render.
- **Exit Animations:** Drawer stays mounted until the closing transition completes before unmounting.
- **Test Suite:** Replaced broken mock tests with real DOM/SSR/drag/keyboard tests.
