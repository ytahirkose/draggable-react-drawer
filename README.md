# draggable-react-drawer

[![npm version](https://badge.fury.io/js/draggable-react-drawer.svg)](https://badge.fury.io/js/draggable-react-drawer)
[![Live Demo](https://img.shields.io/badge/demo-live-0284c7)](https://ytahirkose.github.io/draggable-react-drawer/)
[![CI](https://github.com/ytahirkose/draggable-react-drawer/workflows/CI/badge.svg)](https://github.com/ytahirkose/draggable-react-drawer/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-Ready-3178c6)](https://www.typescriptlang.org/)

Zero-dependency, accessible draggable drawer and bottom sheet component for React 18 & React 19 with nested scroll handoff, velocity-preserving spring physics, multi-edge positioning, snap points, focus trapping, and SSR support.

**[Live Demo →](https://ytahirkose.github.io/draggable-react-drawer/)** · **[Full Guide →](https://github.com/ytahirkose/draggable-react-drawer/blob/main/docs/GUIDE.md)**

## Features

- **Nested scroll handoff** — Scrollable lists scroll cleanly until reaching their edge (`scrollTop <= 0`, symmetric for all edges)
- **Spring physics animation** — Optional `spring` (`stiffness`, `damping`, `mass`) preserves release velocity on `requestAnimationFrame`
- **Multi-position & ref API** — `bottom`, `top`, `left`, `right` plus `snapTo(index)`, `setHeight(px)`, `close()`
- **Accessible by default** — `role="dialog"`, focus trap & restoration, `Escape` dismiss, reduced-motion fallback
- **Zero runtime dependencies** — React 18/19 & SSR safe with `"use client"` banner and portal `container`

## Install

```bash
npm install draggable-react-drawer
```

## Quick Start

```tsx
import { useState } from 'react';
import { Drawer } from 'draggable-react-drawer';

export function App() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button onClick={() => setOpen(true)}>Open Drawer</button>
      <Drawer
        open={open}
        setOpen={setOpen}
        position="bottom"
        verticalRatio={65}
        snapPoints={[0, 0.25, 0.65, 1]}
        spring={{ stiffness: 260, damping: 24, mass: 1 }}
        aria-label="Activity Drawer"
      >
        <div style={{ maxHeight: 280, overflowY: 'auto' }}>{/* Scrollable list */}</div>
      </Drawer>
    </>
  );
}
```

## Core Props

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `open` / `setOpen` | `boolean` / `(open: boolean) => void` | — | **Required.** Controlled visibility state |
| `position` | `'bottom' \| 'top' \| 'left' \| 'right'` | `'bottom'` | Edge from which the drawer slides in |
| `verticalRatio` | `number` | `100` | Initial size percentage (`1`–`100`) |
| `snapPoints` | `number[]` | `[0, 0.25, 0.5, 0.75, 1]` | Viewport fractions for drag snapping (include `0` for swipe-to-dismiss; indices refer to your array) |
| `activeSnapPoint` | `number \| null` | — | Controlled snap point fraction (`0`–`1`); drags report via `onSnapPointChange` and settle to this value |
| `defaultSnapPoint` | `number` | — | Uncontrolled initial snap fraction (`0`–`1`, overrides `verticalRatio`) |
| `modal` | `boolean` | `true` | Modal behavior (`aria-modal`, focus trap, default backdrop & scroll lock) |
| `nestedScroll` | `boolean` | `true` | Hand off nested scrollable content at edges |
| `spring` | `boolean \| SpringConfig` | `false` | Velocity-preserving spring settle (`rAF`) |
| `draggable` | `boolean` | `true` | Enable drag resize & swipe-to-dismiss |
| `dragHandle` / `showHandle` | `boolean` | `true` | Toggle built-in pill handle |
| `backdrop` / `lockScroll` | `boolean` | `modal` | Backdrop overlay & body scroll lock (default `true` when `modal`, `false` when `modal={false}`) |
| `closeOnEscape` | `boolean` | `true` | Dismiss drawer on `Escape` key (topmost open drawer only) |
| `onHeightChange` / `onSnapPointChange` | callbacks | — | Live size (`px`) & snap settle callbacks |

See the **[Full Guide](https://github.com/ytahirkose/draggable-react-drawer/blob/main/docs/GUIDE.md)** for the full prop table, `SpringConfig`, nested scroll boundaries, `DrawerRef`, and accessibility details.

## Links

- [Live Interactive Demo](https://ytahirkose.github.io/draggable-react-drawer/)
- [Full Guide & API Reference](https://github.com/ytahirkose/draggable-react-drawer/blob/main/docs/GUIDE.md)
- [Changelog](https://github.com/ytahirkose/draggable-react-drawer/blob/main/CHANGELOG.md)
- [GitHub Repository](https://github.com/ytahirkose/draggable-react-drawer)

## License

MIT © [Yaşar Tahir Köse](https://github.com/ytahirkose)
