# draggable-react-drawer — Full Guide

Complete reference for native zero-dependency dragging, snap points, multi-position sheets/sidebars, imperative `DrawerRef` handles, focus trapping, and SSR.

- **[Live Interactive Demo →](https://ytahirkose.github.io/draggable-react-drawer/)**
- **[NPM Package →](https://www.npmjs.com/package/draggable-react-drawer)**

---

## Architecture & Zero Dependencies

Since v2.0.0, `draggable-react-drawer` implements pointer/mouse/touch dragging, velocity-based swipe dismissal, nested scrollable content handoff, optional velocity-preserving spring physics, scroll locking, and ARIA focus management natively — with **zero runtime dependencies** (`react` and `react-dom` >= 18 are peer dependencies).

---

## Full Props (`DrawerProps`)

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `open` | `boolean` | — | **Required.** Controls drawer visibility |
| `setOpen` | `(open: boolean) => void` | — | **Required.** Callback to update open state |
| `children` | `ReactNode` | — | **Required.** Drawer content |
| `position` | `'bottom' \| 'top' \| 'left' \| 'right'` | `'bottom'` | Edge from which the drawer slides in |
| `verticalRatio` | `number` | `100` | Initial size percentage (`1`–`100`) when opened |
| `snapPoints` | `number[]` | `[0, 0.25, 0.5, 0.75, 1]` | Normalized viewport snap points (`0`–`1`) |
| `animationDuration` | `number` | `300` | Open/close transition duration in `ms` |
| `draggable` | `boolean` | `true` | Enable drag-to-resize and swipe-to-dismiss |
| `nestedScroll` | `boolean` | `true` | Hand off nested scrollable lists at boundaries before dragging the drawer |
| `spring` | `boolean \| SpringConfig` | `false` | Enable velocity-preserving `requestAnimationFrame` spring physics (`{ stiffness, damping, mass }`) |
| `showHandle` | `boolean` | `true` | Render the built-in drag handle indicator |
| `dragHandle` | `boolean` | — | Ergonomic alias that overrides `showHandle` when set |
| `dismissThreshold` | `number` | `0.25` | Viewport ratio below which drag closes (when `0` is in `snapPoints`) |
| `backdrop` | `boolean` | `true` | Show backdrop overlay |
| `onBackdropClick` | `() => void` | — | Custom backdrop click handler |
| `closeOnBackdropClick` | `boolean` | `true` | Close drawer when backdrop is clicked |
| `closeOnEscape` | `boolean` | `true` | Close drawer on `Escape` key |
| `keyboardAware` | `boolean` | `true` | Resize with `window` / `visualViewport` (virtual keyboards) |
| `lockScroll` | `boolean` | `true` | Lock `document.body.overflow` while mounted |
| `zIndex` | `number` | `1000` | Base z-index for backdrop (`zIndex`) and panel (`zIndex + 1`) |
| `container` | `Element \| null` | — | Optional `createPortal` target container |
| `className` | `string` | `''` | Additional CSS class for panel |
| `style` | `CSSProperties` | `{}` | Inline styles for panel |
| `handleClassName` | `string` | `''` | Additional CSS class for drag handle |
| `handleStyle` | `CSSProperties` | `{}` | Inline styles for drag handle wrapper |
| `backdropClassName` | `string` | `''` | Additional CSS class for backdrop |
| `backdropStyle` | `CSSProperties` | `{}` | Inline styles for backdrop |
| `onHeightChange` | `(size: number) => void` | — | Fired whenever drawer height/width (`px`) changes |
| `onSnapPointChange` | `(snapPoint: number, index: number) => void` | — | Fired when drawer settles on a snap point |
| `onCloseComplete` | `() => void` | — | Fired after closing transition unmounts the drawer |
| `aria-label` / `aria-labelledby` / `aria-describedby` | `string` | — | Standard dialog accessibility attributes |

---

## Imperative Ref API (`DrawerRef`)

Attach a `ref` to programmatically jump to snap points, set pixel sizes, or dismiss the drawer:

```tsx
import { useRef, useState } from 'react';
import { Drawer, type DrawerRef } from 'draggable-react-drawer';

export function SnapSheet() {
  const drawerRef = useRef<DrawerRef>(null);
  const [open, setOpen] = useState(false);

  return (
    <>
      <button onClick={() => setOpen(true)}>Open Sheet</button>
      <Drawer
        ref={drawerRef}
        open={open}
        setOpen={setOpen}
        verticalRatio={50}
        snapPoints={[0, 0.25, 0.5, 0.85, 1]}
      >
        <div style={{ padding: 20 }}>
          <button onClick={() => drawerRef.current?.snapTo(3)}>Expand to 85%</button>
          <button onClick={() => drawerRef.current?.setHeight(320)}>Set 320px</button>
          <button onClick={() => drawerRef.current?.close()}>Close</button>
        </div>
      </Drawer>
    </>
  );
}
```

### `DrawerRef` Members

| Member | Type | Description |
| --- | --- | --- |
| `open` | `boolean` | Current open state |
| `setHeight(size)` | `(size: number) => void` | Imperatively set panel height (or width for `left`/`right`) in `px` |
| `snapTo(index)` | `(index: number) => void` | Snap to `snapPoints[index]`; closes if snap value is `0` |
| `close()` | `() => void` | Trigger drawer close |
| `element` | `HTMLDivElement \| null` | Underlying dialog DOM node |

---

## Multi-Position Drawers (`bottom`, `top`, `left`, `right`)

The drag axis, handle orientation, handle edge placement, and border radius automatically adapt to `position`:

```tsx
<Drawer open={navOpen} setOpen={setNavOpen} position="left" verticalRatio={75} snapPoints={[0, 0.5, 0.75, 1]}>
  <nav>Sidebar Navigation</nav>
</Drawer>
```

When `dragHandle={false}` (or `showHandle={false}`) is passed while `draggable={true}`, non-interactive panel areas remain draggable while clicks on `button`, `a`, `input`, `textarea`, `select`, and `[data-no-drag]` elements behave normally.

---

## Nested Scrollable Content Handoff (`nestedScroll`)

Enabled by default (`nestedScroll={true}`), `Drawer` walks ancestors from `e.target` up to the drawer container to detect scrollable containers (`overflowY: 'auto' | 'scroll'` with `scrollHeight > clientHeight`, or `overflowX` with `scrollWidth > clientWidth`):

- **`bottom`:** Dragging down (`deltaY > 0`) only initiates drawer drag when scrollable Y ancestors have `scrollTop <= 0`; scrolling inside the list (`scrollTop > 0` or dragging up) scrolls the list cleanly.
- **`top`:** Dragging up (`deltaY < 0`) requires `scrollTop + clientHeight >= scrollHeight - 1`.
- **`right`:** Dragging right (`deltaX > 0`) requires `scrollLeft <= 0`.
- **`left`:** Dragging left (`deltaX < 0`) requires `scrollLeft + clientWidth >= scrollWidth - 1`.
- **Handles & Headers:** Dragging on `.draggable-react-drawer-handle`, `.drawer-handle`, or non-scrollable header elements always drags the drawer directly.

---

## Velocity-Preserving Spring Physics (`spring`)

Pass `spring={true}` or `spring={{ stiffness: 260, damping: 26, mass: 1 }}` (`SpringConfig`) to animate open, close, `snapTo`, and drag-release transitions using a zero-dependency semi-implicit Euler damped harmonic oscillator on `requestAnimationFrame`:

```tsx
import { Drawer, type SpringConfig } from 'draggable-react-drawer';

const spring: SpringConfig = { stiffness: 280, damping: 24, mass: 1 };

<Drawer open={open} setOpen={setOpen} spring={spring} verticalRatio={65}>
  <ScrollableReleaseNotes />
</Drawer>
```

- Preserves drag release velocity on snap and swipe-to-dismiss.
- Cancels cleanly via `cancelAnimationFrame` on unmount or when a new drag gesture starts.
- Automatically falls back to standard CSS transitions when `prefers-reduced-motion: reduce` is active or `requestAnimationFrame` is unavailable.

---

## Accessibility & Reduced Motion

- Renders with `role="dialog"`, `aria-modal="true"`, and `tabIndex={-1}`.
- Moves focus into the dialog when opened and restores focus to the previously focused trigger element when closed.
- Traps `Tab` / `Shift+Tab` inside focusable drawer children.
- Honors `prefers-reduced-motion: reduce` by setting transition duration to `0ms`.
- Locks `document.body.style.overflow` while mounted (`lockScroll={true}`) and restores the prior overflow value on close/unmount.

---

## SSR & Next.js App Router

- Bundles include the `"use client";` directive banner for React Server Components.
- Safe during server rendering (`renderToString` avoids `window` / `document` access during initial render).
- Supports mounting into a custom DOM node via `container={document.getElementById('modal-root')}`.
