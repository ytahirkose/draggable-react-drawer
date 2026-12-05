# draggable-react-drawer

[![npm version](https://badge.fury.io/js/draggable-react-drawer.svg)](https://badge.fury.io/js/draggable-react-drawer)
[![Live Demo](https://img.shields.io/badge/demo-live-0284c7)](https://ytahirkose.github.io/draggable-react-drawer/)
[![CI](https://github.com/ytahirkose/draggable-react-drawer/workflows/CI/badge.svg)](https://github.com/ytahirkose/draggable-react-drawer/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-Ready-3178c6)](https://www.typescriptlang.org/)

Zero-dependency, accessible draggable drawer and bottom sheet component (~3.1 KB gzipped) for React 18 & React 19 with multi-edge positioning, snap points, focus trapping, and SSR support.

**[Live Demo →](https://ytahirkose.github.io/draggable-react-drawer/)** · **[Full Guide →](https://github.com/ytahirkose/draggable-react-drawer/blob/main/docs/GUIDE.md)**

## Features

- **Zero runtime dependencies** — Native pointer/touch/mouse drag physics & velocity swipe-to-dismiss
- **Multi-position** — Slides smoothly from `bottom`, `top`, `left`, or `right`
- **Imperative ref API** — `snapTo(index)`, `setHeight(px)`, `close()`, and `element`
- **Accessible by default** — `role="dialog"`, focus trap, focus restoration, `Escape` dismiss, reduced motion
- **React 18/19 & SSR ready** — `visualViewport` keyboard awareness, `"use client"` banner, portal `container`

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
        verticalRatio={60}
        snapPoints={[0, 0.25, 0.6, 1]}
        aria-label="Filter Panel"
      >
        <div style={{ padding: 20 }}>Drag the pill handle or press Escape to close.</div>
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
| `snapPoints` | `number[]` | `[0, 0.25, 0.5, 0.75, 1]` | Viewport fractions for drag snapping |
| `draggable` | `boolean` | `true` | Enable drag resize & swipe-to-dismiss |
| `dragHandle` / `showHandle` | `boolean` | `true` | Toggle built-in pill handle |
| `backdrop` | `boolean` | `true` | Render modal backdrop overlay |
| `closeOnEscape` | `boolean` | `true` | Close on `Escape` key |
| `onHeightChange` | `(size: number) => void` | — | Size change callback (`px`) |
| `onSnapPointChange` | `(snap: number, idx: number) => void` | — | Snap settle callback |

See the **[Full Guide](https://github.com/ytahirkose/draggable-react-drawer/blob/main/docs/GUIDE.md)** for the full 27-prop table, `DrawerRef` imperative controls, portal usage, and accessibility details.

## Links

- [Live Interactive Demo](https://ytahirkose.github.io/draggable-react-drawer/)
- [Full Guide & API Reference](https://github.com/ytahirkose/draggable-react-drawer/blob/main/docs/GUIDE.md)
- [Changelog](https://github.com/ytahirkose/draggable-react-drawer/blob/main/CHANGELOG.md)
- [GitHub Repository](https://github.com/ytahirkose/draggable-react-drawer)

## License

MIT © [Yaşar Tahir Köse](https://github.com/ytahirkose)
