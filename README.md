# draggable-react-drawer

A drawer and bottom sheet component for React 18 and 19. It slides in from any edge, follows the finger or mouse, rests at the snap points you choose, and closes on a swipe. It has no runtime dependencies.

[![npm](https://img.shields.io/npm/v/draggable-react-drawer.svg)](https://www.npmjs.com/package/draggable-react-drawer)
[![CI](https://github.com/ytahirkose/draggable-react-drawer/actions/workflows/ci.yml/badge.svg)](https://github.com/ytahirkose/draggable-react-drawer/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-MIT-yellow.svg)](https://github.com/ytahirkose/draggable-react-drawer/blob/main/LICENSE)

[Live demo](https://ytahirkose.github.io/draggable-react-drawer/) · [Guide](https://github.com/ytahirkose/draggable-react-drawer/blob/main/docs/GUIDE.md) · [Changelog](https://github.com/ytahirkose/draggable-react-drawer/blob/main/CHANGELOG.md)

## Install

```bash
npm install draggable-react-drawer
```

These docs describe `draggable-react-drawer` v2.7.

## Example

```tsx
import { useState } from 'react';
import { Drawer } from 'draggable-react-drawer';

export function App() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button onClick={() => setOpen(true)}>Show details</button>
      <Drawer open={open} onOpenChange={setOpen} snapPoints={[0, '160px', 0.65, 1]} defaultSnapPoint={0.65} aria-label="Details">
        <p>Drag me down to close.</p>
      </Drawer>
    </>
  );
}
```

Numbers in `snapPoints` are fractions of the viewport. Strings are fixed sizes in `px` or `rem`. Keep `0` in the list if a swipe should close the drawer.

## Portals

The drawer renders where you put it. If a parent has a CSS `transform` or `filter`, or if you nest drawers, render it into the body once the component has mounted:

```tsx
const [mounted, setMounted] = useState(false);
useEffect(() => setMounted(true), []);

<Drawer open={open} onOpenChange={setOpen} container={mounted ? document.body : null} aria-label="Details">
  {children}
</Drawer>
```

## Tailwind and shadcn/ui

The drawer has a plain default look, set with inline styles. Pass `unstyled` to remove it and use your own classes:

```tsx
<Drawer
  open={open}
  onOpenChange={setOpen}
  unstyled
  className="rounded-t-2xl bg-white shadow-2xl"
  backdropClassName="bg-black/50"
  handleClassName="[&>.draggable-react-drawer-handle-bar]:h-1 [&>.draggable-react-drawer-handle-bar]:w-9 [&>.draggable-react-drawer-handle-bar]:bg-neutral-300"
  aria-label="Settings"
>
  {children}
</Drawer>
```

You can style states through attributes such as `data-state`, `data-dragging` and `data-expanded`. There is also a ready-made shadcn component:

```bash
npx shadcn@latest add https://raw.githubusercontent.com/ytahirkose/draggable-react-drawer/main/registry/draggable-drawer.json
```

## Main props

| Prop | Default | What it does |
| --- | --- | --- |
| `open`, `onOpenChange` | required, none | Controlled open state. `setOpen` is an alias of `onOpenChange`. |
| `position` | `'bottom'` | Edge: `'bottom'`, `'top'`, `'left'` or `'right'`. |
| `snapPoints` | `[0, 0.25, 0.5, 0.75, 1]` | Sizes the drawer can rest at. |
| `defaultSnapPoint` | none (opens at full size) | Snap point to open at. |
| `activeSnapPoint`, `onSnapPointChange` | none | Control the snap point yourself. |
| `modal` | `true` | `'trap-focus'` keeps focus inside without a backdrop. `false` leaves the page usable. |
| `dismissible` | `true` | With `false`, Escape, the backdrop and swipes do not close it. |
| `handleOnly` | `false` | Drag only from the handle, so text can be selected. |
| `spring` | `false` | Spring animation instead of a CSS transition. |
| `shouldScaleBackground` | `false` | Shrinks the element marked `data-drawer-wrapper` behind the drawer. |

A `ref` gives you `snapTo(index)`, `setHeight(px)` and `close()`. Drawers can be nested, and Escape closes the top one first. The [guide](https://github.com/ytahirkose/draggable-react-drawer/blob/main/docs/GUIDE.md) lists every prop.

## Limits

- `open` is always controlled. There is no `defaultOpen` and no trigger component.
- There is no swipe-to-open area.
- The handle cannot be operated with the keyboard. If size matters in your drawer, add buttons that call `ref.snapTo()`.
- The page behind a modal drawer is not made `inert`. Tab stays inside, and `aria-modal` tells screen readers to do the same.

If you already use `@base-ui/react`, its [Drawer](https://base-ui.com/react/components/drawer) has compound parts and a swipe-to-open area. If you are leaving `vaul`, whose README says it is unmaintained, the guide has a [migration table](https://github.com/ytahirkose/draggable-react-drawer/blob/main/docs/GUIDE.md#migrating-from-vaul).

## More

- [Security policy](https://github.com/ytahirkose/draggable-react-drawer/blob/main/SECURITY.md)
- For coding agents: [llms.txt](https://github.com/ytahirkose/draggable-react-drawer/blob/main/llms.txt) and [SKILL.md](https://github.com/ytahirkose/draggable-react-drawer/blob/main/skills/draggable-react-drawer/SKILL.md)

MIT © [Yaşar Tahir Köse](https://github.com/ytahirkose)
