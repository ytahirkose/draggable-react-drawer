# draggable-react-drawer

[![npm version](https://badge.fury.io/js/draggable-react-drawer.svg)](https://badge.fury.io/js/draggable-react-drawer)
[![Live Demo](https://img.shields.io/badge/demo-live-0284c7)](https://ytahirkose.github.io/draggable-react-drawer/)
[![CI](https://github.com/ytahirkose/draggable-react-drawer/actions/workflows/ci.yml/badge.svg)](https://github.com/ytahirkose/draggable-react-drawer/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-Ready-3178c6)](https://www.typescriptlang.org/)

Zero-dependency, accessible draggable drawer and bottom sheet for React 18 & 19 with snap points, nested drawer coordination, background scaling, spring physics, and SSR support.

**[Live Demo →](https://ytahirkose.github.io/draggable-react-drawer/)** · **[Full Guide →](https://github.com/ytahirkose/draggable-react-drawer/blob/main/docs/GUIDE.md)** · **[llms.txt →](https://github.com/ytahirkose/draggable-react-drawer/blob/main/llms.txt)**

## Features

- **Nested drawers** — Automatic coordination via `NestedDrawerContext`: sets `data-nested-open`, applies reversible parent scale/offset (reduced-motion safe), and yields drag, `Escape`, `Tab`, and scroll lock to the topmost drawer
- **Background scaling** — Opt-in `shouldScaleBackground` + `backgroundScaleTarget` (default `'[data-drawer-wrapper]'`) with ref-counted snapshot/restore
- **Snap points & scroll handoff** — Fractions, `px`, or `rem` (`snapPoints={[0, '148px', 0.5, 1]}`); fast flicks step one point at a time (`fastSwipeDismiss`); nested lists scroll before dragging (including RTL horizontal scroll)
- **Spring physics & multi-edge** — Optional `spring` (`stiffness`, `damping`, `mass`) preserving release velocity on `bottom`, `top`, `left`, or `right`
- **Modality, styling & ref API** — `modal?: boolean | 'trap-focus'`, `unstyled` mode with `data-*` hooks, `registry/draggable-drawer.json` shadcn block, and `snapTo`/`setHeight`/`close` ref methods
- **Zero dependencies** — React 18/19 & SSR safe with `"use client"` at byte 0

## Comparison vs `vaul` and Base UI Drawer

`vaul`'s README marks it as unmaintained (latest release 1.1.2, December 2024). shadcn/ui's Drawer now uses [Base UI](https://base-ui.com/react/components/drawer). Pick Base UI for compound parts, swipe-to-open area, and virtual-keyboard provider; pick this package for a single zero-dependency `<Drawer>` with an imperative ref. Migration tables: [from vaul](https://github.com/ytahirkose/draggable-react-drawer/blob/main/docs/GUIDE.md#migrating-from-vaul), [from Base UI](https://github.com/ytahirkose/draggable-react-drawer/blob/main/docs/GUIDE.md#coming-from-base-ui-drawer).

| Feature | `draggable-react-drawer` v2.7 | `vaul` 1.1.2 | Base UI Drawer |
| --- | --- | --- | --- |
| Runtime dependencies | **0** | `@radix-ui/react-dialog` | part of `@base-ui/react` |
| API shape | one `<Drawer>` + ref | compound parts | compound parts |
| `onOpenChange` / `onOpenChangeComplete` | Yes / Yes | Yes / `onAnimationEnd` | Yes / Yes |
| Snap points in `px` / `rem` | Yes (strings) | `px` strings | Yes (strings; numbers > 1 = px) |
| All 4 edges & nested drawers | Yes | Yes | Yes |
| Background scaling | Yes (`shouldScaleBackground`) | Yes | Yes (`Indent`) |
| `modal="trap-focus"` | Yes | No | Yes |
| Imperative `ref` (`snapTo`, `setHeight`, `close`) | Yes | No | `actionsRef` (`close`, `unmount`) |
| Unstyled mode | `unstyled` prop | Unstyled by default | Unstyled by default |
| Swipe-to-open area / virtual keyboard provider | No / `keyboardAware` resize | No / `repositionInputs` | Yes / Yes |

## Install

```bash
npm install draggable-react-drawer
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
        setOpen={setOpen}
        container={mounted ? document.body : null}
        position="bottom"
        verticalRatio={65}
        snapPoints={[0, '160px', 0.65, 1]}
        spring={{ stiffness: 260, damping: 24, mass: 1 }}
        shouldScaleBackground
        aria-label="Activity Drawer"
      >
        <div style={{ maxHeight: 280, overflowY: 'auto' }}>{/* Scrollable list */}</div>
      </Drawer>
    </div>
  );
}
```

## Nested Drawers & `modal="trap-focus"`

```tsx
// Nested drawers coordinate automatically via NestedDrawerContext:
<Drawer open={parentOpen} setOpen={setParentOpen} container={mounted ? document.body : null} aria-label="Parent">
  <button onClick={() => setChildOpen(true)}>Open Child</button>
  <Drawer open={childOpen} setOpen={setChildOpen} container={mounted ? document.body : null} aria-label="Child">
    <p>Parent scales back, sets data-nested-open="true", and yields drag/Escape/Tab.</p>
  </Drawer>
</Drawer>

// Trap keyboard focus without forcing backdrop blocking or scroll lock:
<Drawer open={inspectorOpen} setOpen={setInspectorOpen} modal="trap-focus" aria-label="Inspector">
  <button onClick={() => setInspectorOpen(false)}>Done</button>
</Drawer>
```

## Tailwind (`unstyled`) & `data-*` State Attributes

The default look comes from inline styles, which win over classes. Pass `unstyled` to style the panel, backdrop and handle bar (`.draggable-react-drawer-handle-bar`) with Tailwind; layout, size, transitions and the handle's hit area stay.

| Attribute | Element | Values |
| --- | --- | --- |
| `data-state` | panel, backdrop, handle | `"open"` \| `"closed"` |
| `data-dragging` | panel, backdrop, handle | `"true"` \| `"false"` |
| `data-expanded` | panel | `"true"` \| `"false"` |
| `data-position` | panel, backdrop, handle | `"bottom"` \| `"top"` \| `"left"` \| `"right"` |
| `data-snap-index` | panel | Original `snapPoints` index (omitted if unaligned) |
| `data-nested-open` | panel | `"true"` \| `"false"` |

```tsx
<Drawer
  open={open}
  onOpenChange={setOpen}
  unstyled
  className="bg-white dark:bg-neutral-950 rounded-t-2xl shadow-2xl data-[expanded=true]:rounded-none data-[dragging=true]:shadow-xl data-[nested-open=true]:brightness-95"
  backdropClassName="bg-black/50"
  aria-label="Settings"
>
  {children}
</Drawer>
```

## shadcn/ui Registry Block

The package ships a shadcn/ui-compatible registry JSON at [`registry/draggable-drawer.json`](https://github.com/ytahirkose/draggable-react-drawer/blob/main/registry/draggable-drawer.json) (a wrapper that uses `unstyled` and Tailwind classes only):

```bash
npx shadcn@latest add https://raw.githubusercontent.com/ytahirkose/draggable-react-drawer/main/registry/draggable-drawer.json
```

## Core Props

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `open` / `onOpenChange` | `boolean` / `(open: boolean) => void` | — | Controlled visibility (`setOpen` alias also accepted) |
| `position` | `'bottom' \| 'top' \| 'left' \| 'right'` | `'bottom'` | Edge from which the drawer slides in |
| `snapPoints` | `readonly SnapPointInput[]` | `[0, 0.25, 0.5, 0.75, 1]` | Viewport fractions and/or `'148px'` / `'20rem'` strings (`0` enables swipe-to-dismiss) |
| `activeSnapPoint` / `defaultSnapPoint` | `SnapPointInput \| null` | — | Controlled / uncontrolled snap point |
| `fastSwipeDismiss` | `'lowest' \| 'any'` | `'lowest'` | `'lowest'` steps one snap point per fast flick and dismisses only from the lowest; `'any'` uses legacy rules |
| `modal` | `boolean \| 'trap-focus'` | `true` | Full modal, focus trap only, or non-modal |
| `shouldScaleBackground` | `boolean` | `false` | Scale/translate/round background wrapper (ref-counted restore) |
| `nestedScroll` | `boolean` | `true` | Hand off nested scrollable content at edges |
| `spring` | `boolean \| SpringConfig` | `false` | Velocity-preserving spring animation |
| `dismissible` / `handleOnly` | `boolean` | `true` / `false` | Disable user dismissal / restrict drag to handle |
| `unstyled` | `boolean` | `false` | Drop cosmetic inline styles so classes (Tailwind) apply |
| `container` | `Element \| null` | — (inline) | Portal target (`mounted ? document.body : null` inside transformed layouts) |

See the **[Full Guide](https://github.com/ytahirkose/draggable-react-drawer/blob/main/docs/GUIDE.md)** for the complete prop reference, callbacks, `SpringConfig`, `DrawerRef`, and accessibility details.

## AI Coding Agents

- Package summary & recipes: `draggable-react-drawer/llms.txt` (`./llms.txt` export)
- Repo conventions & invariants: [`AGENTS.md`](https://github.com/ytahirkose/draggable-react-drawer/blob/main/AGENTS.md)
- Agent skill guide: [`skills/draggable-react-drawer/SKILL.md`](https://github.com/ytahirkose/draggable-react-drawer/blob/main/skills/draggable-react-drawer/SKILL.md)

## Links

- [Live Interactive Demo](https://ytahirkose.github.io/draggable-react-drawer/)
- [Full Guide & API Reference](https://github.com/ytahirkose/draggable-react-drawer/blob/main/docs/GUIDE.md)
- [Security Policy](https://github.com/ytahirkose/draggable-react-drawer/blob/main/SECURITY.md)
- [Changelog](https://github.com/ytahirkose/draggable-react-drawer/blob/main/CHANGELOG.md)
- [GitHub Repository](https://github.com/ytahirkose/draggable-react-drawer)

## License

MIT © [Yaşar Tahir Köse](https://github.com/ytahirkose)
