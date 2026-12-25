# AGENTS.md

For coding agents that change this repository. To use the package in an app, read [llms.txt](https://github.com/ytahirkose/draggable-react-drawer/blob/main/llms.txt) instead.

## Commands

Run from the repository root:

- `npm run type-check` — TypeScript check (`tsc --noEmit`)
- `npm run lint` — ESLint across `src/` and `scripts/`
- `npm test` — Jest unit & SSR tests (`jest-environment-jsdom`), including `docsDrift.test.ts`, which fails when a `DrawerProps` key is missing from `docs/GUIDE.md` / `llms.txt` or a version string is stale
- `npm run test:dist` — Smoke-test built bundles (exports, `"use client"` banner, no source maps in the build, d.ts contents, gzip sizes); run after `npm run build`
- `npm run build` — Build ESM (`dist/index.js`), CJS (`dist/index.cjs`), `.d.ts` and `.d.cts` via `tsup` (no source maps in the published build; `npm run build:dev` adds them)
- `npm pack --dry-run` — Verify published tarball contents and size

## Architecture

- `src/index.ts` — Public entry point (re-exports `Drawer`, `NestedDrawerContext`, and public types)
- `src/types.ts` — Public TypeScript interfaces and prop JSDoc
- `src/Drawer.tsx` — Main component: drag/touch/mouse engine, nested scroll handoff, velocity-preserving Euler spring physics, focus trap, Escape/open-stack coordination, ARIA & `data-*` attributes
- `src/nestedContext.ts` — `NestedDrawerContext` for multi-level nested drawer coordination (depth tracking, parent scale, drag/Escape/Tab yield)
- `src/sharedState.ts` — Page-wide state (`globalThis[Symbol.for('draggable-react-drawer.shared-state.v1')]`) shared by every copy of the library: scroll-lock count, open-drawer stack, drawer ids, background-scale registry. Bump the key suffix if its shape changes
- `src/backgroundScale.ts` — Ref-counted inline-style snapshot/restore manager for `shouldScaleBackground` & `backgroundScaleTarget`
- `registry/draggable-drawer.json` — shadcn/ui-compatible registry block
- `src/__tests__/` — Jest + Testing Library tests. `Drawer.test.tsx` is the main suite, `snapUnits.test.tsx` covers `px` / `rem`, `docsDrift.test.ts` checks the docs. The other files hold regression tests from one review or release each; `browserPass.test.tsx` has the bugs found in real Chromium and WebKit
- `scripts/smoke-dist.mjs` — dist smoke test (`npm run test:dist`)
- `.github/workflows/ci.yml` — Full suite on Node 22/24/26 with React 18 and 19. Node 18 and 20 only type-check, build with Node 24 and load / server-render the bundles, because the dev tools need Node >= 22.18. A package job runs publint, attw and `npm audit --omit=dev`
- `.github/workflows/release.yml` — Publishes on a pushed `v*.*.*` tag, or by hand (dry run by default), through npm trusted publishing in the `npm` environment. See `RELEASING.md`
- `tsup.config.ts` — Bundler config; prepends `"use client";` at byte 0 of `dist/index.js` and `dist/index.cjs` after Rollup tree-shaking (and shifts dev-build source maps by one line)

## Rules

1. **Zero runtime dependencies.** `dependencies` must stay absent/empty; only `react` and `react-dom` (`>=18`) are `peerDependencies`.
2. **Backwards compatibility.** Do not rename, remove, or break defaults of existing props (`shouldScaleBackground` defaults to `false`, `modal` defaults to `true`, `container` defaults to inline).
3. **`"use client";` at byte 0.** Both `dist/index.js` and `dist/index.cjs` must start with `"use client";` verbatim.
4. **No Node-only declaration leaks.** Published `.d.ts` and `.d.cts` must contain zero references to `Buffer`, `BufferEncoding`, or `NodeJS.*` (use `ReturnType<typeof setTimeout>`).
5. **SSR safety.** Never touch `window` or `document` unconditionally during initial render; guard `matchMedia` and `querySelectorAll` (catch invalid selectors).
6. **Clean global state restoration.** Shared state in `src/sharedState.ts` on `globalThis` (`scrollLock`, `rootScrollLock`, `openDrawers`, `scaledElements`) must be cleaned up on close, rapid reopen, StrictMode double mount and unmount. Older copies on the page share it: new fields must be optional, or bump the key.
7. **Original `snapPoints` indices.** `snapTo(index)`, `onSnapPointChange`, and `data-snap-index` always map back to the caller's unsorted array indices. `px` / `rem` snap points are resolved per viewport through `getSnapEntries()` (cached per viewport size); never read computed styles on drag frames.
8. **Close requests go through `setOpenRef.current(false)`**, which calls both `setOpen` and `onOpenChange`. User-initiated closes (Escape, backdrop, swipe) must also respect `dismissible`.
9. **Hydration parity.** The first client render while hydrating must match server markup (size `0`, no reduced-motion, `px` / `rem` snap points resolved against the 800px fallback viewport and 16px root font size); use `useIsHydrated()`.
10. **Touch isolation.** Touch drags are tracked strictly via `touchmove` / `touchend` / `touchcancel` (`pointermove` / `pointercancel` are ignored). A sideways swipe that starts in horizontally scrollable content must stay native: do not `preventDefault()` it.
11. **Callback signatures are frozen.** Do not add arguments to `onSnapPointChange` or fields to `DrawerDragEndInfo` casually: consumers' `toHaveBeenCalledWith(...)` assertions break on extra arguments.
12. **Default look stays inline; `unstyled` removes only cosmetic styles.** Functional styles (position, size, transitions, z-index, pointer events, touch-action, backdrop opacity, handle padding) must remain in `unstyled` mode.
13. **Focus code must work in shadow roots.** `document.activeElement` stops at the shadow host. Use `getDeepActiveElement()`, `getActiveElementFor()` and `containsDeep()`.
