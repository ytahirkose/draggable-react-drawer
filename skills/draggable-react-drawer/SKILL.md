---
name: draggable-react-drawer
description: How to use the draggable-react-drawer package (v2.7+) in React 18/19. Use when a task adds or fixes a bottom sheet, drawer, side panel or nested drawer built with this package, or migrates one from vaul.
---

# Using `draggable-react-drawer`

```bash
npm install draggable-react-drawer
```

One component, `<Drawer>`, with controlled `open` state. There are no compound parts such as `Drawer.Root` or `Drawer.Content`.

## Pattern to start from

Works in the Next.js App Router. Leave out `unstyled` and the class names if the project has no Tailwind.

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
    <>
      <button onClick={() => setOpen(true)}>Open sheet</button>
      <Drawer
        ref={ref}
        open={open}
        onOpenChange={setOpen}
        container={mounted ? document.body : null}
        snapPoints={[0, '160px', 0.6, 1]}
        defaultSnapPoint={0.6}
        unstyled
        className="rounded-t-2xl bg-white shadow-2xl outline-none dark:bg-neutral-950"
        backdropClassName="bg-black/50"
        handleClassName="[&>.draggable-react-drawer-handle-bar]:h-1 [&>.draggable-react-drawer-handle-bar]:w-9 [&>.draggable-react-drawer-handle-bar]:rounded-full [&>.draggable-react-drawer-handle-bar]:bg-neutral-300"
        aria-label="Details"
      >
        <div className="p-4">
          <button onClick={() => ref.current?.snapTo(3)}>Expand</button>
          <button onClick={() => ref.current?.close()}>Close</button>
        </div>
      </Drawer>
    </>
  );
}
```

## Rules

1. Always pass `open` and `onOpenChange` (or its alias `setOpen`). There is no `defaultOpen`.
2. Always pass `aria-label` or `aria-labelledby`.
3. Numbers in `snapPoints` are viewport fractions from 0 to 1. Write pixels as `'400px'`, not `400`.
4. Keep `0` in `snapPoints` if a swipe should close the drawer. Leave it out for a sheet that stays.
5. `snapTo(index)` and `onSnapPointChange(fraction, index)` use the index in your array, even if the array is not sorted.
6. With `px` or `rem` snap points in controlled mode, store `snapPoints[index]`. The first callback argument is always a fraction.
7. Tailwind classes for colour, radius and shadow need `unstyled`. Inline defaults win otherwise.
8. Pass `container={mounted ? document.body : null}` for nested drawers and inside parents with `transform`, `filter` or `contain`.

## Which option for which need

| Need | Use |
| --- | --- |
| Normal dialog with backdrop | default (`modal={true}`) |
| Keep focus inside, no backdrop | `modal="trap-focus"` |
| Panel next to a usable page | `modal={false}` |
| User must not close it | `dismissible={false}`, then close it from code |
| Selectable text (chat, code) | `handleOnly` |
| Own widget that must not start a drag | `data-no-drag` on it. Buttons, links and form fields are already excluded. |
| Focus a field on open | `initialFocus={ref}` or `autoFocus` on the field |
| Run code after the animation | `onOpenChangeComplete(open)` |
| Track drags | `onDragStart()`, `onDragEnd({ size, velocity, snapPoint, snapIndex, dismissed })` |
| One flick closes from any height | `fastSwipeDismiss="any"`. By default a flick moves one snap point. |
| Shrink the page behind the drawer | `shouldScaleBackground` and `data-drawer-wrapper=""` on the app root |

## Nested drawers

Render a `<Drawer>` inside another drawer's children. The parent moves back, gets `data-nested-open="true"`, and stops reacting to drags, Escape and Tab until the child closes.

## Styling hooks

- Panel: `data-state`, `data-dragging`, `data-expanded`, `data-position`, `data-snap-index`, `data-nested-open`
- Backdrop and handle: `data-state`, `data-dragging`, `data-position`
- Handle bar: class `draggable-react-drawer-handle-bar`

## Coming from vaul

- `direction` becomes `position`.
- `setActiveSnapPoint` becomes `onSnapPointChange`.
- Add `0` to `snapPoints` to keep swipe-to-dismiss.
- `Drawer.Title` becomes your own heading plus `aria-labelledby`.

The full table is in the [guide](https://github.com/ytahirkose/draggable-react-drawer/blob/main/docs/GUIDE.md#migrating-from-vaul). All props are listed in [llms.txt](https://github.com/ytahirkose/draggable-react-drawer/blob/main/llms.txt).
