# AGENTS.md

Instructions and invariants for AI coding agents working in `draggable-react-drawer`.

## Commands

Run inside `draggable-react-drawer/`:

- `npm run type-check` — TypeScript check (`tsc --noEmit`)
- `npm run lint` — ESLint across `src/`
- `npm test` — Jest unit & SSR tests (`jest-environment-jsdom`)
- `npm run test:dist` — Smoke-test built bundles (exports, `"use client"` banner, d.ts contents, gzip sizes); run after `npm run build`
- `npm run build` — Build ESM (`dist/index.js`), CJS (`dist/index.cjs`), `.d.ts`, `.d.cts`, and sourcemaps via `tsup`
- `npm pack --dry-run --json --cache /tmp/npm-cache` — Verify published tarball contents and size

## Architecture

- `src/index.ts` — Public entry point (re-exports `Drawer`, `NestedDrawerContext`, and public types)
- `src/types.ts` — Public TypeScript interfaces and prop JSDoc
- `src/Drawer.tsx` — Main component: drag/touch/mouse engine, nested scroll handoff, velocity-preserving Euler spring physics, focus trap, Escape/open-stack coordination, ARIA & `data-*` attributes
- `src/nestedContext.ts` — `NestedDrawerContext` for multi-level nested drawer coordination (depth tracking, parent scale, drag/Escape/Tab yield)
- `src/backgroundScale.ts` — Ref-counted inline-style snapshot/restore manager for `shouldScaleBackground` & `backgroundScaleTarget`
- `registry/draggable-drawer.json` — shadcn/ui-compatible registry block
- `src/__tests__/Drawer.test.tsx` — Jest + Testing Library + SSR test suite
- `src/__tests__/deepPass.test.tsx` — v2.6 regression tests (hydration, focus, IME Escape, `dismissible`, `handleOnly`, drag callbacks, scroll lock)
- `scripts/smoke-dist.mjs` — dist smoke test (`npm run test:dist`)
- CI (`.github/workflows/ci.yml`) runs Node 20/22/24 × React 18/19
- `tsup.config.ts` — Bundler config; prepends `"use client";` at byte 0 of `dist/index.js` and `dist/index.cjs` after Rollup tree-shaking

## Non-Negotiable Invariants

1. **Zero runtime dependencies.** `dependencies` must stay absent/empty; only `react` and `react-dom` (`>=18`) are `peerDependencies`.
2. **100% backwards compatibility.** Do not rename, remove, or break defaults of existing props (`shouldScaleBackground` defaults to `false`, `modal` defaults to `true`, `container` defaults to inline).
3. **`"use client";` at byte 0.** Both `dist/index.js` and `dist/index.cjs` must start with `"use client";` verbatim.
4. **No Node-only declaration leaks.** Published `.d.ts` and `.d.cts` must contain zero references to `Buffer`, `BufferEncoding`, or `NodeJS.*` (use `ReturnType<typeof setTimeout>`).
5. **SSR safety.** Never touch `window` or `document` unconditionally during initial render; guard `matchMedia` and `querySelectorAll` (catch invalid selectors).
6. **Clean global state restoration.** Module-level state (`scrollLockCount`, `openDrawerStack`, `scaledElements`) must always clean up symmetrically on close, rapid reopen, StrictMode double-mount, and abrupt unmount.
7. **Original `snapPoints` indices.** `snapTo(index)`, `onSnapPointChange`, and `data-snap-index` always map back to the caller's unsorted array indices.
8. **Close requests go through `setOpenRef.current(false)`**, which calls both `setOpen` and `onOpenChange`. User-initiated closes (Escape, backdrop, swipe) must also respect `dismissible`.
9. **Hydration parity.** The first client render while hydrating must match server markup (size `0`, no reduced-motion); use `useIsHydrated()`.
10. **Touch isolation.** Touch drags are tracked strictly via `touchmove` / `touchend` / `touchcancel` (never hijacked by `pointermove` / `pointercancel`).
