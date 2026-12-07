# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
