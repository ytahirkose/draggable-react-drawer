# draggable-react-drawer

[![npm version](https://badge.fury.io/js/draggable-react-drawer.svg)](https://badge.fury.io/js/draggable-react-drawer)
[![Live Demo](https://img.shields.io/badge/demo-live-0284c7)](https://ytahirkose.github.io/draggable-react-drawer/)
[![CI](https://github.com/ytahirkose/draggable-react-drawer/workflows/CI/badge.svg)](https://github.com/ytahirkose/draggable-react-drawer/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-Ready-3178c6)](https://www.typescriptlang.org/)

Zero-dependency, accessible draggable drawer and bottom sheet component for React 18 & React 19 with snap points (fractions, `px`, `rem`), nested drawer coordination, iOS-style background scaling, nested scroll handoff, velocity-preserving spring physics, multi-edge positioning, `modal="trap-focus"`, an `unstyled` mode for Tailwind, `data-*` attributes, and SSR support.

**[Live Demo →](https://ytahirkose.github.io/draggable-react-drawer/)** · **[Full Guide →](https://github.com/ytahirkose/draggable-react-drawer/blob/main/docs/GUIDE.md)** · **[llms.txt →](https://github.com/ytahirkose/draggable-react-drawer/blob/main/llms.txt)**

## Features

- **Nested drawers (`NestedDrawerContext`)** — Automatic 2+ level coordination: sets `data-nested-open="true"`, applies reversible parent depth scale/offset (reduced-motion safe), and yields drag, `Escape`, `Tab` trap, and ref-counted scroll lock to the topmost open drawer
- **iOS-style background scaling** — Opt-in `shouldScaleBackground` + `backgroundScaleTarget` (default `'[data-drawer-wrapper]'`) with ref-counted inline-style snapshot & restore across stacked drawers
- **Nested scroll handoff** — Scrollable lists scroll cleanly until reaching their edge (`scrollTop <= 0`, symmetric for all edges)
- **Spring physics animation** — Optional `spring` (`stiffness`, `damping`, `mass`) preserves release velocity on `requestAnimationFrame`
- **Multi-position & ref API** — `bottom`, `top`, `left`, `right` plus `snapTo(index)`, `setHeight(px)`, `close()`
- **Snap points in fractions, `px` or `rem`** — `snapPoints={[0, '148px', 0.5, 1]}`; fixed sizes stay fixed when the keyboard resizes the viewport. Fast flicks step one snap point at a time (`fastSwipeDismiss`)
- **Familiar API for vaul / Base UI / shadcn users** — `onOpenChange`, `onOpenChangeComplete`, `dismissible`, `handleOnly`, `modal="trap-focus"`, `onDragStart` / `onDragEnd`, `initialFocus`
- **`unstyled` for Tailwind** — drop the built-in look and style the panel, backdrop and handle with classes
- **Flexible modality & Tailwind `data-*` hooks** — `modal?: boolean | 'trap-focus'`, zero-JS `data-*` attributes, and a ready-to-use `registry/draggable-drawer.json` shadcn block
- **Zero runtime dependencies** — React 18/19 & SSR safe with `"use client"` at byte 0 and zero Node-only declaration leaks

## Comparison vs `vaul` and Base UI Drawer

`vaul`'s README marks it as unmaintained (latest release 1.1.2, December 2024). shadcn/ui's Drawer now uses [Base UI](https://base-ui.com/react/components/drawer), a larger unstyled component library. Pick Base UI if you already use it or want its compound parts, swipe-to-open area and virtual-keyboard provider; pick this package for one dependency-free component with an imperative ref. Migration tables: [from vaul](https://github.com/ytahirkose/draggable-react-drawer/blob/main/docs/GUIDE.md#migrating-from-vaul), [from Base UI](https://github.com/ytahirkose/draggable-react-drawer/blob/main/docs/GUIDE.md#coming-from-base-ui-drawer).

| Feature | `draggable-react-drawer` v2.7 | `vaul` 1.1.2 | Base UI Drawer |
| --- | --- | --- | --- |
| Runtime dependencies | **0** | `@radix-ui/react-dialog` | part of `@base-ui/react` |
| API shape | one `<Drawer>` + ref | compound parts | compound parts |
| `onOpenChange` / `onOpenChangeComplete` | Yes / Yes | Yes / `onAnimationEnd` | Yes / Yes |
| Snap points in `px` / `rem` | Yes (strings) | `px` strings | Yes (strings; numbers > 1 = px) |
| One snap point per fast flick | Yes (`fastSwipeDismiss`) | Not checked | Optional (`snapToSequentialPoints`) |
| All 4 edges | Yes | Yes | Yes |
| Nested drawers | Yes (automatic context) | Yes (`NestedRoot`) | Yes |
| Background scaling | Yes (`shouldScaleBackground`) | Yes | Yes (`Indent`) |
| `modal="trap-focus"` | Yes | No | Yes |
| Spring physics with release velocity | Yes (`SpringConfig`) | No (CSS easing) | Not documented |
| Imperative `ref` (`snapTo`, `setHeight`, `close`) | Yes | No | `actionsRef` (`close`, `unmount`) |
| Unstyled mode | `unstyled` prop | Unstyled by default | Unstyled by default |
| Swipe-to-open area / virtual keyboard provider | No / `keyboardAware` resize | No / `repositionInputs` | Yes / Yes |
| `llms.txt` / agent skill / shadcn registry block | Yes | No | Not checked |

Base UI details come from its Drawer docs (checked 2026-12-22); "Not documented" / "Not checked" mean we could not confirm either way.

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
| `open` / `setOpen` | `boolean` / `(open: boolean) => void` | — | Controlled visibility state (`open` is required; pass `setOpen` and/or `onOpenChange`) |
| `onOpenChange` | `(open: boolean) => void` | — | Radix / vaul / shadcn-style alias of `setOpen` |
| `position` | `'bottom' \| 'top' \| 'left' \| 'right'` | `'bottom'` | Edge from which the drawer slides in |
| `verticalRatio` | `number` | `100` | Initial size percentage (`1`–`100`) |
| `snapPoints` | `readonly SnapPointInput[]` | `[0, 0.25, 0.5, 0.75, 1]` | Viewport fractions and/or `'148px'` / `'20rem'` strings (include `0` for swipe-to-dismiss; indices refer to your array). Numbers above `1` are clamped, not pixels |
| `activeSnapPoint` | `SnapPointInput \| null` | — | Controlled snap point; drags report via `onSnapPointChange(fraction, index)` and settle to this value |
| `defaultSnapPoint` | `SnapPointInput` | — | Uncontrolled initial snap point (overrides `verticalRatio`) |
| `fastSwipeDismiss` | `'lowest' \| 'any'` | `'lowest'` | A fast flick moves one snap point and only dismisses from the lowest; a slow release below `dismissThreshold` must also travel down by a minimum that grows with a small lowest snap point (a `'148px'` peek: 74px on viewports ≥ 444px tall; exact rule in the guide); `'any'` = 2.6 rules |
| `modal` | `boolean \| 'trap-focus'` | `true` | `true`: full modal; `'trap-focus'`: focus trap only (no `aria-modal`, backdrop, or scroll lock by default); `false`: non-modal |
| `shouldScaleBackground` | `boolean` | `false` | Scale/translate/round background wrapper (iOS-style, ref-counted restore) |
| `backgroundScaleTarget` | `string` | `'[data-drawer-wrapper]'` | Selector for background scaling target |
| `nestedScroll` | `boolean` | `true` | Hand off nested scrollable content at edges |
| `spring` | `boolean \| SpringConfig` | `false` | Velocity-preserving spring settle (`rAF`) |
| `draggable` | `boolean` | `true` | Enable drag resize & swipe-to-dismiss |
| `dragHandle` / `showHandle` | `boolean` | `true` | Toggle built-in pill handle |
| `backdrop` / `lockScroll` | `boolean` | `modal === true` | Backdrop overlay & body scroll lock (explicit overrides always respected) |
| `closeOnEscape` | `boolean` | `true` | Dismiss drawer on `Escape` key (topmost open drawer only) |
| `dismissible` | `boolean` | `true` | `false` disables Escape, backdrop click and swipe-to-dismiss (programmatic close still works) |
| `handleOnly` | `boolean` | `false` | Drag only from the handle so body text stays selectable |
| `unstyled` | `boolean` | `false` | Drop the cosmetic inline styles so classes (Tailwind) apply |
| `container` | `Element \| null` | — (inline) | Portal target; use `mounted ? document.body : null` inside transformed layouts |
| `initialFocus` | `RefObject<HTMLElement \| null>` | — | Element focused on open (a child's `autoFocus` is also respected) |
| `onDragStart` / `onDragEnd` | callbacks | — | Gesture lifecycle; `onDragEnd({ size, velocity, snapPoint, snapIndex, dismissed })` |
| `onHeightChange` / `onSnapPointChange` | callbacks | — | Live size (`px`) & snap settle callbacks |
| `onOpenChangeComplete` / `onCloseComplete` | callbacks | — | After the open / close animation settles |

See the **[Full Guide](https://github.com/ytahirkose/draggable-react-drawer/blob/main/docs/GUIDE.md)** for the complete prop reference, `SpringConfig`, nested scroll boundaries, `DrawerRef`, and accessibility details.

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
