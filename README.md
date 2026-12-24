# draggable-react-drawer

Draggable drawer and bottom sheet component for React 18 and 19 (`draggable-react-drawer` v2.7). Zero runtime dependencies, snap points in fractions/`px`/`rem`, nested drawers, background scaling, spring physics, and SSR support.

[![npm](https://img.shields.io/npm/v/draggable-react-drawer.svg)](https://www.npmjs.com/package/draggable-react-drawer)
[![CI](https://github.com/ytahirkose/draggable-react-drawer/actions/workflows/ci.yml/badge.svg)](https://github.com/ytahirkose/draggable-react-drawer/actions/workflows/ci.yml)
[![Demo](https://img.shields.io/badge/demo-live-0284c7)](https://ytahirkose.github.io/draggable-react-drawer/)
[![License](https://img.shields.io/badge/license-MIT-yellow.svg)](https://github.com/ytahirkose/draggable-react-drawer/blob/main/LICENSE)

[Demo](https://ytahirkose.github.io/draggable-react-drawer/) · [Guide](https://github.com/ytahirkose/draggable-react-drawer/blob/main/docs/GUIDE.md) · [Changelog](https://github.com/ytahirkose/draggable-react-drawer/blob/main/CHANGELOG.md) · [llms.txt](https://github.com/ytahirkose/draggable-react-drawer/blob/main/llms.txt)

## Install

```bash
npm install draggable-react-drawer
# Optional shadcn block:
npx shadcn@latest add https://raw.githubusercontent.com/ytahirkose/draggable-react-drawer/main/registry/draggable-drawer.json
```

## Quick Start

```tsx
import { useEffect, useState } from 'react';
import { Drawer } from 'draggable-react-drawer';

export function App() {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <div data-drawer-wrapper="">
      <button onClick={() => setOpen(true)}>Open Drawer</button>
      <Drawer
        open={open}
        onOpenChange={setOpen}
        container={mounted ? document.body : null}
        snapPoints={[0, '160px', 0.65, 1]}
        shouldScaleBackground
        aria-label="Details"
      >
        <div style={{ maxHeight: 280, overflowY: 'auto' }}>Content</div>
      </Drawer>
    </div>
  );
}
```

## Styling with Tailwind (`unstyled`)

Pass `unstyled` to remove inline visual styles while keeping layout, transitions, and drag handling. Style states with `data-state`, `data-dragging`, `data-expanded`, `data-position`, `data-snap-index`, and `data-nested-open`:

```tsx
<Drawer open={open} onOpenChange={setOpen} unstyled className="rounded-t-2xl bg-white shadow-2xl" backdropClassName="bg-black/50" aria-label="Settings">
  {children}
</Drawer>
```

## Core Props

| Prop | Type | Default | Purpose |
| --- | --- | --- | --- |
| `open` / `onOpenChange` | `boolean` / `(open: boolean) => void` | — | Controlled state (`setOpen` alias also accepted) |
| `position` | `'bottom' \| 'top' \| 'left' \| 'right'` | `'bottom'` | Slide edge |
| `snapPoints` | `readonly SnapPointInput[]` | `[0, 0.25, 0.5, 0.75, 1]` | Fractions, `'160px'`, or `'20rem'` (`0` enables swipe-to-dismiss) |
| `activeSnapPoint` / `defaultSnapPoint` | `SnapPointInput \| null` | — | Controlled or initial snap point |
| `modal` | `boolean \| 'trap-focus'` | `true` | Full modal, focus trap only, or non-modal |
| `shouldScaleBackground` | `boolean` | `false` | Scales `[data-drawer-wrapper]` behind stacked drawers |
| `spring` | `boolean \| SpringConfig` | `false` | Velocity-preserving spring physics |
| `dismissible` / `handleOnly` | `boolean` | `true` / `false` | Control dismissal and drag region |

Nested drawers coordinate automatically via `NestedDrawerContext`. See the [Guide](https://github.com/ytahirkose/draggable-react-drawer/blob/main/docs/GUIDE.md) for all props, `DrawerRef` (`snapTo`, `setHeight`, `close`), and RTL scroll handoff.

## When to use

`vaul` is marked unmaintained in its README. Pick Base UI Drawer if you already use `@base-ui/react` and want compound parts, a swipe-to-open area, and a keyboard provider. Pick `draggable-react-drawer` when you want a single zero-dependency `<Drawer>` component with an imperative ref, `px`/`rem` snap points, and optional spring physics. Migration tables live in the [Guide](https://github.com/ytahirkose/draggable-react-drawer/blob/main/docs/GUIDE.md).

## Docs

- [Full Guide](https://github.com/ytahirkose/draggable-react-drawer/blob/main/docs/GUIDE.md) · [Changelog](https://github.com/ytahirkose/draggable-react-drawer/blob/main/CHANGELOG.md) · [SECURITY.md](https://github.com/ytahirkose/draggable-react-drawer/blob/main/SECURITY.md)
- [AGENTS.md](https://github.com/ytahirkose/draggable-react-drawer/blob/main/AGENTS.md) · [llms.txt](https://github.com/ytahirkose/draggable-react-drawer/blob/main/llms.txt) · [SKILL.md](https://github.com/ytahirkose/draggable-react-drawer/blob/main/skills/draggable-react-drawer/SKILL.md)

MIT © [Yaşar Tahir Köse](https://github.com/ytahirkose)
