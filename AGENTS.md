# AGENTS.md

Instructions and invariants for AI coding agents working in `draggable-react-drawer`.

## Commands

Run inside `draggable-react-drawer/`:

- `npm run type-check` — TypeScript check (`tsc --noEmit`)
- `npm run lint` — ESLint across `src/` and `scripts/`
- `npm test` — Jest unit & SSR tests (`jest-environment-jsdom`), including `docsDrift.test.ts`, which fails when a `DrawerProps` key is missing from `docs/GUIDE.md` / `llms.txt` or a version string is stale
- `npm run test:dist` — Smoke-test built bundles (exports, `"use client"` banner, no source maps in the build, d.ts contents, gzip sizes); run after `npm run build`
- `npm run build` — Build ESM (`dist/index.js`), CJS (`dist/index.cjs`), `.d.ts` and `.d.cts` via `tsup` (no source maps in the published build; `npm run build:dev` adds them)
- `npm pack --dry-run --json --cache /tmp/npm-cache` — Verify published tarball contents and size

## Architecture

- `src/index.ts` — Public entry point (re-exports `Drawer`, `NestedDrawerContext`, and public types)
- `src/types.ts` — Public TypeScript interfaces and prop JSDoc
- `src/Drawer.tsx` — Main component: drag/touch/mouse engine, nested scroll handoff, velocity-preserving Euler spring physics, focus trap, Escape/open-stack coordination, ARIA & `data-*` attributes
- `src/nestedContext.ts` — `NestedDrawerContext` for multi-level nested drawer coordination (depth tracking, parent scale, drag/Escape/Tab yield)
- `src/sharedState.ts` — Page-wide state (`globalThis[Symbol.for('draggable-react-drawer.shared-state.v1')]`) shared by every copy of the library: scroll-lock count, open-drawer stack, drawer ids, background-scale registry. Bump the key suffix if its shape changes
- `src/backgroundScale.ts` — Ref-counted inline-style snapshot/restore manager for `shouldScaleBackground` & `backgroundScaleTarget`
- `registry/draggable-drawer.json` — shadcn/ui-compatible registry block
- `src/__tests__/Drawer.test.tsx` — Jest + Testing Library + SSR test suite
- `src/__tests__/deepPass.test.tsx` — v2.6 regression tests (hydration, focus, IME Escape, `dismissible`, `handleOnly`, drag callbacks, scroll lock)
- `src/__tests__/secondPass.test.tsx` — v2.7 regression tests (panel-scoped drag filters, StrictMode focus, snap index sync, background-scale queries, `unstyled`, `onOpenChangeComplete`, `fastSwipeDismiss`)
- `src/__tests__/reviewFixes.test.tsx` — v2.7 review regressions (portaled children, px/rem hydration, release rules for both `fastSwipeDismiss` modes, rem cache, `<Activity>` focus restore, replaced background wrapper, snap point typing / warnings)
- `src/__tests__/thirdPass.test.tsx` — v2.7.1 regressions (two library copies: scroll lock / Escape / background scale; focus trap skips non-rendered tabbables; non-modal focus return)
- `src/__tests__/fourthPass.test.tsx` — v2.7.2 regressions (multi-touch drags follow the starting finger; closing the drawer during a drag ends the gesture)
- `src/__tests__/lastReview.test.tsx` / `src/__tests__/lastReview2.test.tsx` — Final review regressions
- `src/__tests__/snapUnits.test.tsx` — `px` / `rem` snap points (resolution, clamping, resize, controlled, invalid values, SSR + hydration)
- `scripts/smoke-dist.mjs` — dist smoke test (`npm run test:dist`)
- CI (`.github/workflows/ci.yml`) runs Node 18/20/22/24/26 × React 18/19 (`engines` says `>=18`, so 18 and 20 stay in the matrix although they are end-of-life; the dev toolchain needs Node >= 22.18, so those two legs only type-check, build with Node 24 and smoke-test / server-render the bundles on their own Node, while lint and Jest run on 22+) plus a package job (publint, attw, `npm audit --omit=dev`); `release.yml` is manual-dispatch only, dry-runs by default, and publishes the tarball packed by its credential-free `verify` job from the `npm-publish` environment with `npm publish --ignore-scripts` via npm trusted publishing (skips versions already on npm, requires the commit to be on `origin/main`) (see CONTRIBUTING.md → Releasing)
- `tsup.config.ts` — Bundler config; prepends `"use client";` at byte 0 of `dist/index.js` and `dist/index.cjs` after Rollup tree-shaking (and shifts dev-build source maps by one line)

## Non-Negotiable Invariants

1. **Zero runtime dependencies.** `dependencies` must stay absent/empty; only `react` and `react-dom` (`>=18`) are `peerDependencies`.
2. **100% backwards compatibility.** Do not rename, remove, or break defaults of existing props (`shouldScaleBackground` defaults to `false`, `modal` defaults to `true`, `container` defaults to inline).
3. **`"use client";` at byte 0.** Both `dist/index.js` and `dist/index.cjs` must start with `"use client";` verbatim.
4. **No Node-only declaration leaks.** Published `.d.ts` and `.d.cts` must contain zero references to `Buffer`, `BufferEncoding`, or `NodeJS.*` (use `ReturnType<typeof setTimeout>`).
5. **SSR safety.** Never touch `window` or `document` unconditionally during initial render; guard `matchMedia` and `querySelectorAll` (catch invalid selectors).
6. **Clean global state restoration.** Shared state in `src/sharedState.ts` on `globalThis` (`scrollLock`, `openStack`, `scaledElements`) must always clean up symmetrically on close, rapid reopen, StrictMode double-mount, and abrupt unmount.
7. **Original `snapPoints` indices.** `snapTo(index)`, `onSnapPointChange`, and `data-snap-index` always map back to the caller's unsorted array indices. `px` / `rem` snap points are resolved per viewport through `getSnapEntries()` (cached per viewport size); never read computed styles on drag frames.
8. **Close requests go through `setOpenRef.current(false)`**, which calls both `setOpen` and `onOpenChange`. User-initiated closes (Escape, backdrop, swipe) must also respect `dismissible`.
9. **Hydration parity.** The first client render while hydrating must match server markup (size `0`, no reduced-motion, `px` / `rem` snap points resolved against the 800px fallback viewport and 16px root font size); use `useIsHydrated()`.
10. **Touch isolation.** Touch drags are tracked strictly via `touchmove` / `touchend` / `touchcancel` (never hijacked by `pointermove` / `pointercancel`).
11. **Callback signatures are frozen.** Do not add arguments to `onSnapPointChange` or fields to `DrawerDragEndInfo` casually: consumers' `toHaveBeenCalledWith(...)` assertions break on extra arguments.
12. **Default look stays inline; `unstyled` removes only cosmetic styles.** Functional styles (position, size, transitions, z-index, pointer events, touch-action, backdrop opacity, handle padding) must remain in `unstyled` mode.
