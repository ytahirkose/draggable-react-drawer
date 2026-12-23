---
name: draggable-react-drawer
description: Build accessible, zero-dependency React 18/19 drawers, bottom sheets, sidebars, nested stacked drawers, and iOS-scaled modals using draggable-react-drawer v2.7+.
---

# Using `draggable-react-drawer`

Use this skill when implementing or debugging drawers, bottom sheets, side panels, nested drawers, or focus-trapped overlays with `draggable-react-drawer`.

## Quick Setup

```bash
npm install draggable-react-drawer
```

Always pair `open` with `setOpen` or `onOpenChange` (controlled state; `onOpenChange` matches vaul/shadcn naming), provide an accessible label (`aria-label` or `aria-labelledby`), and prefer an SSR-safe portal (`container={mounted ? document.body : null}`) when the page uses `transform`/`filter`/`contain` or nested drawers.

## Recommended Pattern (Next.js App Router / React 19 / Tailwind)

```tsx
'use client';

import { useEffect, useRef, useState } from 'react';
import { Drawer, type DrawerRef } from 'draggable-react-drawer';

export function SheetExample() {
  const ref = useRef<DrawerRef>(null);
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  return (
    <div data-drawer-wrapper="">
      <button onClick={() => setOpen(true)}>Open Sheet</button>
      <Drawer
        ref={ref}
        open={open}
        setOpen={setOpen}
        container={mounted ? document.body : null}
        position="bottom"
        verticalRatio={60}
        snapPoints={[0, '160px', 0.6, 1]}
        spring={{ stiffness: 260, damping: 24, mass: 1 }}
        shouldScaleBackground
        unstyled
        className="bg-white dark:bg-neutral-950 rounded-t-2xl shadow-2xl outline-none data-[expanded=true]:rounded-none data-[nested-open=true]:brightness-95"
        backdropClassName="bg-black/50"
        aria-label="Details Sheet"
      >
        <div className="p-4">
          <button onClick={() => ref.current?.snapTo(3)}>Expand</button>
          <button onClick={() => ref.current?.close()}>Close</button>
        </div>
      </Drawer>
    </div>
  );
}
```

## Choosing the Right Mode

- **Full modal (default):** `modal={true}` — backdrop, scroll lock, `aria-modal="true"`, focus capture & `Tab` trap.
- **Focus trap only:** `modal="trap-focus"` — captures focus and traps `Tab` without backdrop blocking or body scroll lock.
- **Non-modal panel:** `modal={false}` — no `aria-modal`, no focus trap, no backdrop/scroll lock unless explicitly enabled; closing it with focus inside returns focus to the opener.
- **Swipe-to-dismiss vs persistent:** Include `0` in `snapPoints` to allow swipe-to-dismiss; omit `0` for persistent sheets.
- **Not user-dismissible:** `dismissible={false}` (Escape, backdrop and swipe are ignored; close it from code).
- **Selectable content (chat, code, docs):** `handleOnly` so only the handle drags.
- **Analytics / gesture hooks:** `onDragStart()` and `onDragEnd({ size, velocity, snapPoint, snapIndex, dismissed })`.
- **Initial focus:** `initialFocus={inputRef}` or `autoFocus` on a child.
- **Controlled snap points:** Pass `activeSnapPoint` and update it inside `onSnapPointChange(fraction, index)`; with `px` / `rem` entries store `snapPoints[index]` (the first argument is always the resolved fraction).
- **Fixed-size snap points:** `snapPoints={[0, '148px', 0.5, 1]}` (`px` / `rem` strings). Numbers are fractions; `400` does **not** mean pixels.
- **Fast flicks:** default `fastSwipeDismiss="lowest"` moves one snap point per flick and dismisses only from the lowest; a slow release closes only below `dismissThreshold` (T) after a minimum downward drag that depends on the lowest non-zero snap point L (L/2 up to L = 4T/3, then shrinking to 0 at L = 2T); a `'148px'` peek needs a 74px slow drag on viewports at least 444px tall and never closes on an upward drag. `fastSwipeDismiss="any"` = the 2.6 rules.
- **Tailwind / design-system styling:** pass `unstyled` and style with classes (inline defaults otherwise beat classes); the handle bar is `.draggable-react-drawer-handle-bar`.
- **After the animation:** `onOpenChangeComplete(open)` (e.g. scroll a chat to the bottom once open).

## Nested Drawers

Simply render a child `<Drawer>` inside a parent `<Drawer>`'s children:
- Context coordinates automatically via `NestedDrawerContext` (supports 2+ levels).
- Parent receives `data-nested-open="true"`, applies reversible depth scale/offset (disabled under `prefers-reduced-motion: reduce`), and yields drag, `Escape`, and `Tab` trap to the topmost open child.
- Pass `container={mounted ? document.body : null}` to nested drawers so `position: fixed` is viewport-relative rather than clipped by the parent's `transform`.

## Tailwind `data-*` Selectors

- Panel: `data-state`, `data-dragging`, `data-expanded`, `data-position`, `data-snap-index`, `data-nested-open`
- Combine with `unstyled` so these utilities are not overridden by the inline defaults.
- Backdrop & handle: `data-state`, `data-dragging`, `data-position`

## Common Pitfalls

1. **Passing sorted index when `snapPoints` is unsorted:** `snapTo(index)` and `onSnapPointChange` always use the original array order.
2. **Expecting background scaling without `data-drawer-wrapper`:** Add `data-drawer-wrapper=""` on your app root, or pass `backgroundScaleTarget="#your-root"`.
3. **Forgetting portal inside transformed layouts:** Use `container={mounted ? document.body : null}` to avoid CSS containing-block clipping.
4. **Porting vaul / Base UI code:** `direction` / `swipeDirection="down"` → `position="bottom"`, `setActiveSnapPoint` / `snapPoint` → `activeSnapPoint` + `onSnapPointChange`, add `0` to `snapPoints` for swipe-to-dismiss. `'148px'` strings work; Base UI's numeric pixels (`400`) must become `'400px'`. No compound parts (`Drawer.Root`, `Drawer.Content`): one `<Drawer>`.
6. **Tailwind classes not applying:** add `unstyled`.
5. **Custom controls inside panel triggering drag:** Use `data-no-drag` on custom interactive non-button widgets (`button`, `a`, `input`, `textarea`, `select`, `summary`, and `contenteditable` are already excluded).
