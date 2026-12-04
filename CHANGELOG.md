# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
