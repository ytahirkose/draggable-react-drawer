# draggable-react-drawer — Full Guide

Complete reference for native zero-dependency dragging, snap points, multi-position sheets/sidebars, imperative `DrawerRef` handles, focus trapping, and SSR.

- **[Live Interactive Demo →](https://ytahirkose.github.io/draggable-react-drawer/)**
- **[NPM Package →](https://www.npmjs.com/package/draggable-react-drawer)**
- **[Changelog →](https://github.com/ytahirkose/draggable-react-drawer/blob/main/CHANGELOG.md)**
- **[Security Policy →](https://github.com/ytahirkose/draggable-react-drawer/blob/main/SECURITY.md)**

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
| `snapPoints` | `number[]` | `[0, 0.25, 0.5, 0.75, 1]` | Normalized viewport snap points (`0`–`1`), any order. Indices used by `snapTo` / `onSnapPointChange` refer to this array as passed. Include `0` to allow swipe-to-dismiss |
| `activeSnapPoint` | `number \| null` | — | Controlled snap point fraction (`0`–`1`). See [Controlled snap points](#controlled-snap-points-activesnappoint) |
| `defaultSnapPoint` | `number` | — | Uncontrolled initial snap fraction (`0`–`1`); takes precedence over `verticalRatio` |
| `modal` | `boolean \| 'trap-focus'` | `true` | `true`: full modal dialog (`aria-modal="true"`, focus trap, default `backdrop` & `lockScroll`). `'trap-focus'`: focus capture/restoration and `Tab` trap only (no `aria-modal`, backdrop, or scroll lock unless overridden). `false`: non-modal panel |
| `shouldScaleBackground` | `boolean` | `false` | Scale, translate, and round corners of `backgroundScaleTarget` (iOS-style, ref-counted inline-style snapshot/restore) |
| `backgroundScaleTarget` | `string` | `'[data-drawer-wrapper]'` | CSS selector for the background wrapper scaled when `shouldScaleBackground` is `true` |
| `animationDuration` | `number` | `300` | Open/close transition duration in `ms` |
| `draggable` | `boolean` | `true` | Enable drag-to-resize and swipe-to-dismiss |
| `nestedScroll` | `boolean` | `true` | Hand off nested scrollable lists at boundaries before dragging the drawer |
| `spring` | `boolean \| SpringConfig` | `false` | Enable velocity-preserving `requestAnimationFrame` spring physics (`{ stiffness, damping, mass }`) |
| `showHandle` | `boolean` | `true` | Render the built-in drag handle indicator |
| `dragHandle` | `boolean` | — | Ergonomic alias that overrides `showHandle` when set |
| `dismissThreshold` | `number` | `0.25` | Viewport ratio below which a drag release (or a fast swipe toward the edge) closes the drawer. **Only applies when `0` is in `snapPoints`**; without `0` the drawer cannot be dragged closed |
| `backdrop` | `boolean` | `modal === true` | Show backdrop overlay (`true` when `modal={true}`, `false` otherwise) |
| `onBackdropClick` | `() => void` | — | Custom backdrop click handler |
| `closeOnBackdropClick` | `boolean` | `true` | Close drawer when backdrop is clicked |
| `closeOnEscape` | `boolean` | `true` | Close drawer on `Escape` key (only the topmost open drawer reacts) |
| `keyboardAware` | `boolean` | `true` | Resize with `window` / `visualViewport` (virtual keyboards) |
| `lockScroll` | `boolean` | `modal === true` | Lock `document.body.overflow` while mounted (`true` when `modal={true}`, `false` otherwise) |
| `zIndex` | `number` | `1000` (+10/depth) | Base z-index for backdrop (`zIndex`) and panel (`zIndex + 1`). Nested drawers auto-increment by `+10` per level when omitted |
| `container` | `Element \| null` | — (inline) | Optional `createPortal` target. When omitted the drawer renders inline — see [Portals & `position: fixed`](#portals--position-fixed) |
| `className` | `string` | `''` | Additional CSS class for panel |
| `style` | `CSSProperties` | `{}` | Inline styles for panel |
| `handleClassName` | `string` | `''` | Additional CSS class for drag handle |
| `handleStyle` | `CSSProperties` | `{}` | Inline styles for drag handle wrapper |
| `backdropClassName` | `string` | `''` | Additional CSS class for backdrop |
| `backdropStyle` | `CSSProperties` | `{}` | Inline styles for backdrop |
| `onHeightChange` | `(size: number) => void` | — | Fired whenever drawer height/width (`px`) changes |
| `onSnapPointChange` | `(snapPoint: number, index: number) => void` | — | Fired when a drag release or `snapTo` settles on a snap point; `index` refers to your `snapPoints` array |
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
| `snapTo(index)` | `(index: number) => void` | Snap to `snapPoints[index]` (your array as passed, even if unsorted); closes if snap value is `0`. Invalid/out-of-range indices are ignored |
| `close()` | `() => void` | Trigger drawer close |
| `element` | `HTMLDivElement \| null` | Underlying dialog DOM node |

---

## Controlled snap points (`activeSnapPoint`)

Passing a finite number as `activeSnapPoint` makes the resting snap point fully controlled:

- Drag releases and `snapTo(index)` call `onSnapPointChange(value, index)` and then settle onto whatever `activeSnapPoint` you render next. If you do not update the prop, the drawer springs back to the current value.
- Changing the prop (including back to a value it had before a drag) always moves the drawer.
- Swipe-to-dismiss and `snapTo` of a `0` snap still call `setOpen(false)`.
- `null` / `undefined` keeps the drawer uncontrolled.

```tsx
const [snap, setSnap] = useState(0.5);
<Drawer open={open} setOpen={setOpen} snapPoints={[0, 0.5, 1]} activeSnapPoint={snap} onSnapPointChange={(v) => setSnap(v)} />
```

---

## Stacked & nested drawers

Open drawers are tracked in a module-level stack ordered by nesting depth and open recency. `Escape` is handled only by the topmost open drawer (its `keydown` propagation is stopped), so nested drawers close one at a time. If the topmost drawer has `closeOnEscape={false}`, `Escape` does nothing. `Escape` events already `preventDefault`-ed by your content are ignored. Only the topmost focus-trapping drawer (`modal={true}` or `modal="trap-focus"`) traps `Tab`.

When a `<Drawer>` is rendered inside another `<Drawer>`'s children, `NestedDrawerContext` coordinates them automatically across 2+ levels:
- Parent receives `data-nested-open="true"` and applies a subtle reversible depth scale/offset (disabled when `prefers-reduced-motion: reduce`).
- Parent yields drag handling to the open child and isolates nested backdrop/handle/panel events.
- Pass `container={mounted ? document.body : null}` to nested drawers so `position: fixed` overlays stay viewport-relative instead of being clipped by the parent's `transform`.

---

## iOS-style background scaling (`shouldScaleBackground`)

Add `data-drawer-wrapper=""` to your app root and pass `shouldScaleBackground`:

```tsx
<div data-drawer-wrapper="">
  <Drawer open={open} setOpen={setOpen} shouldScaleBackground>
    {children}
  </Drawer>
</div>
```

- Override the target selector via `backgroundScaleTarget="#app-root"`.
- Original inline styles (`transform`, `transformOrigin`, `borderRadius`, `transition`, `overflow`) are snapshotted once and restored cleanly via ref-counting across stacked drawers (synchronously on unmount).
- Malformed CSS selectors are caught safely and `prefers-reduced-motion: reduce` disables background scaling.

---

## Tailwind `data-*` attributes & shadcn registry block

| Attribute | Elements | Values |
| --- | --- | --- |
| `data-state` | panel, backdrop, handle | `"open"` \| `"closed"` |
| `data-dragging` | panel, backdrop, handle | `"true"` \| `"false"` |
| `data-expanded` | panel | `"true"` \| `"false"` |
| `data-position` | panel, backdrop, handle | `"bottom"` \| `"top"` \| `"left"` \| `"right"` |
| `data-snap-index` | panel | Original `snapPoints` array index (omitted if unaligned) |
| `data-nested-open` | panel | `"true"` \| `"false"` |

Use `registry/draggable-drawer.json` for a ready-made shadcn/ui-compatible Tailwind wrapper component.

---

## Touch dragging

Touch gestures are tracked with `touchstart` / `touchmove` / `touchend` / `touchcancel` only; `pointer*` events are ignored for them, so a `pointercancel` fired by the browser does not end a drag. While dragging, the non-passive `touchmove` listener calls `preventDefault()` so the page does not pan. The handle always has `touch-action: none`; with `nestedScroll={false}` the whole panel gets `touch-action: none` as well (override via `style`). With `nestedScroll` enabled the panel keeps native panning so inner lists can scroll.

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

- Renders with `role="dialog"` and `tabIndex={-1}`; `aria-modal="true"` is set only when `modal` is `true` (the default).
- When `modal`, moves focus into the dialog when opened and restores focus to the previously focused element when closed (or unmounted while open).
- When `modal`, traps `Tab` / `Shift+Tab` inside focusable drawer children.
- Honors `prefers-reduced-motion: reduce` by setting transition duration to `0ms`.
- Locks `document.body.style.overflow` while mounted (`lockScroll`, defaults to `modal`) and restores the prior overflow value on close/unmount (ref-counted across drawers).

---

## SSR & Next.js App Router

- Bundles include the `"use client";` directive banner for React Server Components.
- Safe during server rendering (`renderToString` avoids `window` / `document` access during initial render).
- Supports mounting into a custom DOM node via `container={document.getElementById('modal-root')}`.

### Portals & `position: fixed`

`container` defaults to *no portal*: the drawer renders inline where you place it. This is kept for backward compatibility (CSS scoping, SSR markup and DOM order would all change otherwise). Because the panel and backdrop use `position: fixed`, an ancestor with `transform`, `filter`, `perspective`, `contain: paint` or `will-change: transform` becomes their containing block and the drawer will be clipped/positioned relative to it. In that case portal it to the body after mount:

```tsx
const [mounted, setMounted] = useState(false);
useEffect(() => setMounted(true), []);
<Drawer container={mounted ? document.body : null} open={open} setOpen={setOpen}>…</Drawer>
```
