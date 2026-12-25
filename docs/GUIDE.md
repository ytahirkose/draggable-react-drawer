# draggable-react-drawer guide

All props, the imperative ref, and how dragging, focus and server rendering behave. For a first example see the [README](https://github.com/ytahirkose/draggable-react-drawer#readme).

[Live demo](https://ytahirkose.github.io/draggable-react-drawer/) · [npm](https://www.npmjs.com/package/draggable-react-drawer) · [Changelog](https://github.com/ytahirkose/draggable-react-drawer/blob/main/CHANGELOG.md) · [Security policy](https://github.com/ytahirkose/draggable-react-drawer/blob/main/SECURITY.md)

---

## Full Props (`DrawerProps`)

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `open` | `boolean` | — | **Required.** Controls drawer visibility |
| `setOpen` | `(open: boolean) => void` | — | Callback to update open state (called with `false` on Escape, backdrop click, swipe-to-dismiss, `snapTo` a `0` point, `ref.close()`). Pass `setOpen` and/or `onOpenChange` |
| `onOpenChange` | `(open: boolean) => void` | — | Radix / vaul / shadcn-style alias of `setOpen`; when both are passed both are called |
| `children` | `ReactNode` | — | **Required.** Drawer content |
| `position` | `'bottom' \| 'top' \| 'left' \| 'right'` | `'bottom'` | Edge from which the drawer slides in |
| `verticalRatio` | `number` | `100` | Initial size percentage (`1`–`100`) when opened |
| `snapPoints` | `readonly SnapPointInput[]` | `[0, 0.25, 0.5, 0.75, 1]` | Viewport fractions (`0`–`1`) and/or fixed sizes as `'<n>px'` / `'<n>rem'` strings, any order. See [Snap point units](#snap-point-units-px--rem). Indices used by `snapTo` / `onSnapPointChange` refer to this array as passed. Include `0` to allow swipe-to-dismiss |
| `activeSnapPoint` | `SnapPointInput \| null` | — | Controlled snap point (fraction or `px` / `rem` string). See [Controlled snap points](#controlled-snap-points-activesnappoint) |
| `defaultSnapPoint` | `SnapPointInput` | — | Uncontrolled initial snap point (fraction or `px` / `rem` string); takes precedence over `verticalRatio` |
| `fastSwipeDismiss` | `'lowest' \| 'any'` | `'lowest'` | What a fast flick does. `'lowest'`: move to the next snap point in the flick direction, dismiss only from the lowest non-zero one. `'any'`: 2.6 behaviour (a fast downward flick dismisses from any snap point). See [Fast flicks](#fast-flicks-fastswipedismiss) |
| `modal` | `boolean \| 'trap-focus'` | `true` | `true`: full modal dialog (`aria-modal="true"`, focus trap, default `backdrop` & `lockScroll`). `'trap-focus'`: focus capture/restoration and `Tab` trap only (no `aria-modal`, backdrop, or scroll lock unless overridden). `false`: non-modal panel |
| `shouldScaleBackground` | `boolean` | `false` | Shrink the page behind the drawer and round its corners. See [Background scaling](#ios-style-background-scaling-shouldscalebackground) |
| `backgroundScaleTarget` | `string` | `'[data-drawer-wrapper]'` | CSS selector for the background wrapper scaled when `shouldScaleBackground` is `true` |
| `animationDuration` | `number` | `300` | Open/close transition duration in `ms` |
| `draggable` | `boolean` | `true` | Enable drag-to-resize and swipe-to-dismiss |
| `nestedScroll` | `boolean` | `true` | Scrollable content inside the drawer scrolls first and drags the drawer once it reaches its edge |
| `spring` | `boolean \| SpringConfig` | `false` | Spring animation instead of a CSS transition (`true` or `{ stiffness, damping, mass }`) |
| `showHandle` | `boolean` | `true` | Render the built-in drag handle indicator |
| `dragHandle` | `boolean` | — | Alias that overrides `showHandle` when set |
| `dismissThreshold` | `number` | `0.25` | Viewport ratio below which a slow drag release closes the drawer (fast flicks follow `fastSwipeDismiss`; with the default `'lowest'` the drag must also have moved the drawer down by a minimum distance when the lowest non-zero snap point is below twice this value, see [Fast flicks](#fast-flicks-fastswipedismiss)). **Only applies when `0` is in `snapPoints`**; without `0` the drawer cannot be dragged closed |
| `backdrop` | `boolean` | `modal === true` | Show backdrop overlay (`true` when `modal={true}`, `false` otherwise) |
| `onBackdropClick` | `() => void` | — | Custom backdrop click handler |
| `closeOnBackdropClick` | `boolean` | `true` | Close drawer when backdrop is clicked |
| `closeOnEscape` | `boolean` | `true` | Close drawer on `Escape` key (only the topmost open drawer reacts; ignored during IME composition) |
| `dismissible` | `boolean` | `true` | When `false`, Escape, backdrop click and swipe-to-dismiss never close the drawer (a low release settles on the smallest non-zero snap point). `open={false}`, `ref.close()`, `snapTo` and a custom `onBackdropClick` still work |
| `handleOnly` | `boolean` | `false` | Start drags only from the built-in handle or elements with the `drawer-handle` / `draggable-react-drawer-handle` class, so body text stays selectable |
| `unstyled` | `boolean` | `false` | Drop the cosmetic inline styles (panel background, shadow, radius and `outline: none`, backdrop colour, handle bar size/colour) so your classes apply. See [Tailwind & `unstyled`](#tailwind-data--attributes-unstyled--shadcn-registry-block) |
| `initialFocus` | `RefObject<HTMLElement \| null>` | — | Element focused when a focus-trapping drawer opens. Default: the panel, unless a child already took focus (e.g. `autoFocus`) |
| `keyboardAware` | `boolean` | `true` | Resize with `window` / `visualViewport` (virtual keyboards) |
| `lockScroll` | `boolean` | `modal === true` | Stop the page behind from scrolling while the drawer is mounted (`true` when `modal={true}`, `false` otherwise) |
| `zIndex` | `number` | `1000` (+10/depth) | Base z-index for backdrop (`zIndex`) and panel (`zIndex + 1`). Nested drawers auto-increment by `+10` per level when omitted |
| `container` | `Element \| null` | — (inline) | Optional `createPortal` target. When omitted the drawer renders inline — see [Portals & `position: fixed`](#portals--position-fixed) |
| `className` | `string` | `''` | Additional CSS class for panel |
| `style` | `CSSProperties` | `{}` | Inline styles for panel |
| `handleClassName` | `string` | `''` | Additional CSS class for the drag handle wrapper (the bar inside has class `draggable-react-drawer-handle-bar`) |
| `handleStyle` | `CSSProperties` | `{}` | Inline styles for drag handle wrapper |
| `backdropClassName` | `string` | `''` | Additional CSS class for backdrop |
| `backdropStyle` | `CSSProperties` | `{}` | Inline styles for backdrop |
| `onHeightChange` | `(size: number) => void` | — | Fired whenever drawer height/width (`px`) changes |
| `onSnapPointChange` | `(snapPoint: number, index: number) => void` | — | Fired when a drag release or `snapTo` settles on a snap point. `snapPoint` is the resolved fraction; `index` refers to your `snapPoints` array (`snapPoints[index]` is the value as written, e.g. `'148px'`) |
| `onCloseComplete` | `() => void` | — | Fired after closing transition unmounts the drawer |
| `onOpenChangeComplete` | `(open: boolean) => void` | — | `true` once the opening transition or spring settles (or a drag / `snapTo` / `setHeight` / controlled snap change takes over first); `false` right after `onCloseComplete`. A close during opening only reports `false` |
| `onDragStart` | `() => void` | — | Fired once per gesture when the pointer first moves (also when the size is already clamped at the largest snap point) |
| `onDragEnd` | `(info: DrawerDragEndInfo) => void` | — | Fired on release of a drag that moved the drawer: `{ size, velocity /* px/s */, snapPoint, snapIndex, dismissed }` |
| `aria-label` / `aria-labelledby` / `aria-describedby` | `string` | — | Standard dialog accessibility attributes |

---

## Imperative Ref API (`DrawerRef`)

Use a `ref` to move to a snap point, set a size in pixels, or close the drawer:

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
<Drawer open={open} setOpen={setOpen} snapPoints={[0, 0.5, 1]} activeSnapPoint={snap} onSnapPointChange={(v) => setSnap(v)}>
  {children}
</Drawer>

// With px / rem snap points, store the value as written (the callback's first argument is a fraction):
const points = [0, '240px', 1]; // plain arrays and `as const` arrays type-check (`readonly SnapPointInput[]`)
const [snap2, setSnap2] = useState<SnapPointInput>('240px');
<Drawer open={open} setOpen={setOpen} snapPoints={points} activeSnapPoint={snap2} onSnapPointChange={(_, i) => setSnap2(points[i])}>
  {children}
</Drawer>
```

---

## Snap point units (`px` / `rem`)

`snapPoints`, `activeSnapPoint` and `defaultSnapPoint` accept fixed sizes next to fractions:

```tsx
<Drawer open={open} onOpenChange={setOpen} snapPoints={[0, '148px', 0.5, 1]} defaultSnapPoint="148px" aria-label="Player">
  {children}
</Drawer>
```

- Numbers are viewport fractions. Values above `1` are clamped to `1` — they are **not** pixels (Base UI treats them as pixels; write `'400px'` here).
- `'<n>px'` and `'<n>rem'` (`rem` uses the root font size, `16px` on the server) are clamped to the viewport. Invalid strings (`'10%'`, `'-5px'`, `'5 px'`) are ignored like `NaN`, and indices of the remaining entries are unchanged.
- When the window or `visualViewport` resizes (virtual keyboard), a drawer resting on a `px` / `rem` snap point keeps that pixel size (clamped), while a fraction keeps its ratio. Resize bursts are applied once per animation frame.
- The order of mixed entries is decided per viewport (`'500px'` is above `0.5` on an 800px screen and below it on a 1200px one).
- `onSnapPointChange(snapPoint, index)` and `onDragEnd({ snapPoint })` report the resolved fraction; `snapPoints[index]` is the value as written.
- Server rendering and hydration resolve them against an 800px fallback viewport, so the server markup matches; the measured size is applied after hydration.

## Fast flicks (`fastSwipeDismiss`)

A release faster than 0.5 px/ms is a flick. Anything slower is a slow release.

With the default `fastSwipeDismiss="lowest"`:

- A flick moves to the next snap point in its direction. A quick flick down on a fully open `[0, 0.5, 1]` sheet stops at `0.5`.
- A flick down closes the drawer only when there is no lower snap point left except `0`.
- A slow release goes to the nearest snap point.
- A slow release closes the drawer when it ends at or below `dismissThreshold` and the drag moved the drawer down far enough.

"Far enough" depends on the lowest non-zero snap point. Call it L and the threshold T, both as fractions of the viewport:

| Lowest snap point | Minimum downward drag |
| --- | --- |
| L ≤ 4T/3 | L/2 |
| 4T/3 < L < 2T | 2T − L |
| L ≥ 2T | none |

So a `'148px'` peek with the default threshold needs a slow drag of 74px on any viewport at least 444px tall, and dragging it up never closes it.

With `fastSwipeDismiss="any"` (the 2.6 behaviour), a release below `dismissThreshold` or any fast flick toward the edge closes the drawer. Everything else goes to the nearest snap point.

## Dismissal, handle-only dragging & drag callbacks

```tsx
<Drawer
  open={open}
  onOpenChange={setOpen}            // or setOpen={setOpen}; both are supported
  dismissible={false}               // Escape / backdrop / swipe never close it
  handleOnly                        // body text stays selectable (chat transcripts, code)
  onDragStart={() => pauseAutoScroll()}
  onDragEnd={({ snapPoint, snapIndex, velocity, dismissed }) =>
    track('sheet_release', { snapPoint, snapIndex, velocity, dismissed })
  }
  aria-label="Assistant"
>
  …
</Drawer>
```

- `onDragStart` / `onDragEnd` fire only for gestures where the pointer moved (a tap on the handle fires neither).
- `onDragEnd` runs before the drawer settles; `onSnapPointChange` still fires when it settles.
- If the drawer is closed while a drag is in progress (`open={false}`, `Escape`, `ref.close()`), the gesture ends there: `onDragEnd` fires once with `dismissed: true` and `velocity: 0`, and `onSnapPointChange` does not fire for it.
- Touch drags follow the finger that started them; a second finger neither restarts nor takes over the gesture, and lifting the starting finger ends it.
- With `dismissible={false}` the drawer is still closed by your own code: `open={false}`, `ref.close()`, or `snapTo(<index of 0>)`.

## Recipe: AI assistant / streaming chat sheet

```tsx
'use client';
import { useEffect, useRef, useState } from 'react';
import { Drawer } from 'draggable-react-drawer';

export function AssistantSheet({ messages, streaming }: { messages: string[]; streaming: boolean }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => setMounted(true), []);

  // Keep the newest tokens visible while the response streams in
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages]);

  return (
    <>
      <button onClick={() => setOpen(true)}>Ask AI</button>
      <Drawer
        open={open}
        onOpenChange={setOpen}
        container={mounted ? document.body : null}
        snapPoints={[0, 0.5, 0.92]}
        defaultSnapPoint={0.5}
        handleOnly                 // users can select and copy answers
        dismissible={!streaming}   // do not lose a response mid-stream
        initialFocus={inputRef}
        aria-label="AI assistant"
      >
        <div ref={listRef} style={{ maxHeight: '60vh', overflowY: 'auto' }} aria-live="polite" aria-busy={streaming}>
          {messages.map((m, i) => <p key={i}>{m}</p>)}
        </div>
        <textarea ref={inputRef} aria-label="Message" />
      </Drawer>
    </>
  );
}
```

## Migrating from `vaul`

`vaul`'s README marks the project as unmaintained. Most props map directly:

| `vaul` | `draggable-react-drawer` |
| --- | --- |
| `<Drawer.Root open onOpenChange>` | `<Drawer open onOpenChange>` (or `setOpen`) |
| `direction="bottom \| top \| left \| right"` | `position` |
| `snapPoints={[0.25, 0.5, 1]}` (fractions) | `snapPoints={[0, 0.25, 0.5, 1]}` — add `0` to keep swipe-to-dismiss |
| `snapPoints={['148px', 1]}` (px strings) | same (`px` and `rem` strings are supported) |
| `activeSnapPoint` + `setActiveSnapPoint` | `activeSnapPoint` + `onSnapPointChange={(value) => …}` |
| `dismissible`, `handleOnly`, `modal` | same names |
| `shouldScaleBackground` + `vaul-drawer-wrapper` attribute | `shouldScaleBackground` + `data-drawer-wrapper` (or `backgroundScaleTarget="[vaul-drawer-wrapper]"`) |
| `onDrag` / `onRelease` | `onHeightChange(px)` / `onDragEnd(info)` |
| `onAnimationEnd(open)` | `onOpenChangeComplete(open)` |
| `Drawer.NestedRoot` | render a `<Drawer>` inside another `<Drawer>` |
| `Drawer.Portal` | `container={mounted ? document.body : null}` |
| `Drawer.Overlay` | built-in backdrop (`backdrop`, `backdropClassName`, `backdropStyle`) |
| `Drawer.Handle` | built-in handle (`showHandle`) or any element with class `drawer-handle` |
| `Drawer.Title` / `Drawer.Description` | your own heading + `aria-labelledby` / `aria-describedby` |
| `snapToSequentialPoint` | default behaviour (`fastSwipeDismiss="lowest"`: one snap point per flick) |
| `fadeFromIndex`, `repositionInputs` | not available |

## Coming from Base UI Drawer

shadcn/ui's Drawer is built on [Base UI](https://base-ui.com/react/components/drawer) (its default library since July 2026). Base UI is a larger toolkit of unstyled compound parts; this package is a single styled-or-`unstyled` component with an imperative ref and no dependencies. Prop names below were checked against the Base UI Drawer docs on 2026-12-22.

| Base UI | `draggable-react-drawer` |
| --- | --- |
| `<Drawer.Root open onOpenChange>` + `Portal` / `Backdrop` / `Popup` / `Content` | one `<Drawer open onOpenChange>` (built-in backdrop, `container` for the portal) |
| `Drawer.Trigger`, `Drawer.Close`, `Drawer.createHandle()` | your own buttons calling `setOpen`, or `ref.close()` |
| `swipeDirection` (`'down'` default; the dismiss direction) | `position` (the edge): `down` → `'bottom'`, `up` → `'top'`, `left` → `'left'`, `right` → `'right'` |
| `snapPoints`, `snapPoint`, `defaultSnapPoint`, `onSnapPointChange` | `snapPoints`, `activeSnapPoint`, `defaultSnapPoint`, `onSnapPointChange(fraction, index)`. Base UI reads numbers above `1` as pixels; here use `'400px'` |
| `snapToSequentialPoints` | closest: default `fastSwipeDismiss="lowest"` (one snap point per flick) |
| `modal` (`true` / `false` / `'trap-focus'`) | same values |
| `onOpenChangeComplete(open)` | same |
| `disablePointerDismissal` | `closeOnBackdropClick={false}` (or `dismissible={false}` to also block Escape and swipe) |
| `Popup` `initialFocus` (ref, boolean or function) | `initialFocus` (ref only) |
| `data-base-ui-swipe-ignore` | `data-no-drag` |
| `Drawer.Provider` + `Drawer.Indent` / `IndentBackground` | `shouldScaleBackground` + `data-drawer-wrapper` |
| `Drawer.SwipeArea` (swipe to open), `Drawer.VirtualKeyboardProvider`, `keepMounted` | not available (`keyboardAware` resizes with the visual viewport) |
| unstyled by default | pass `unstyled` |

## Stacked & nested drawers

`Escape` closes only the topmost open drawer, so stacked drawers close one at a time. The topmost one is the most deeply nested, or the last opened among equals. This also works when two copies of the library are on the page. If the topmost drawer has `closeOnEscape={false}`, `Escape` does nothing. `Escape` events already `preventDefault`-ed by your content are ignored. Only the topmost focus-trapping drawer (`modal={true}` or `modal="trap-focus"`) traps `Tab`.

A `<Drawer>` rendered inside another drawer's children works together with it, at any depth:
- Parent receives `data-nested-open="true"` and moves back a little (not with `prefers-reduced-motion: reduce`).
- The parent cannot be dragged while the child is open.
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
- The element's own inline styles are restored when the last drawer that scales it closes.
- An invalid selector is ignored. `prefers-reduced-motion: reduce` turns the effect off.
- Matching elements are looked up when the drawer opens and reused while a drag is in progress (no DOM query per pointer move).

---

## Tailwind, `data-*` attributes, `unstyled` & shadcn registry block

By default the panel, backdrop and handle bar carry inline cosmetic styles (white background, 16px corner radius, shadow, `outline: none`, `rgba(0, 0, 0, 0.5)` backdrop, grey bar). Inline styles beat classes, so for Tailwind pass `unstyled` and style everything with classes:

```tsx
<Drawer
  open={open}
  onOpenChange={setOpen}
  unstyled
  className="bg-white dark:bg-neutral-950 rounded-t-2xl shadow-2xl outline-none focus-visible:ring-2 data-[expanded=true]:rounded-none"
  backdropClassName="bg-black/50"
  handleClassName="[&>.draggable-react-drawer-handle-bar]:h-1 [&>.draggable-react-drawer-handle-bar]:w-9 [&>.draggable-react-drawer-handle-bar]:rounded-full [&>.draggable-react-drawer-handle-bar]:bg-neutral-300"
  aria-label="Settings"
>
  {children}
</Drawer>
```

`unstyled` keeps everything the drawer needs to work: fixed positioning, size and its transition (`0ms` under `prefers-reduced-motion`), z-index, pointer events, `touch-action`, backdrop opacity and the handle's padded hit area. The handle bar keeps its class but has no size until you style it.

| Attribute | Elements | Values |
| --- | --- | --- |
| `data-state` | panel, backdrop, handle | `"open"` \| `"closed"` |
| `data-dragging` | panel, backdrop, handle | `"true"` \| `"false"` |
| `data-expanded` | panel | `"true"` \| `"false"` |
| `data-position` | panel, backdrop, handle | `"bottom"` \| `"top"` \| `"left"` \| `"right"` |
| `data-snap-index` | panel | Original `snapPoints` array index (omitted if unaligned) |
| `data-nested-open` | panel | `"true"` \| `"false"` |

Use `registry/draggable-drawer.json` (also exported as `draggable-react-drawer/registry/draggable-drawer.json`) for a ready-made shadcn/ui-compatible wrapper that uses `unstyled` and Tailwind classes only.

---

## Touch dragging

Touch gestures are tracked with `touchstart` / `touchmove` / `touchend` / `touchcancel` only; `pointer*` events are ignored for them, so a `pointercancel` fired by the browser does not end a drag. While dragging, the non-passive `touchmove` listener calls `preventDefault()` so the page does not pan. The handle always has `touch-action: none`; with `nestedScroll={false}` the whole panel gets `touch-action: none` as well (override via `style`). With `nestedScroll` enabled the panel keeps native panning so inner lists can scroll. A touch that starts in horizontally scrollable content (a carousel in a bottom sheet) and moves mostly sideways scrolls that content and does not drag the drawer.

---

## Multi-Position Drawers (`bottom`, `top`, `left`, `right`)

The drag direction, the handle and the rounded corners follow `position`:

```tsx
<Drawer open={navOpen} setOpen={setNavOpen} position="left" verticalRatio={75} snapPoints={[0, 0.5, 0.75, 1]}>
  <nav>Sidebar Navigation</nav>
</Drawer>
```

When `dragHandle={false}` (or `showHandle={false}`) is passed while `draggable={true}`, non-interactive panel areas remain draggable while clicks on `button`, `a`, `input`, `textarea`, `select`, `summary`, `contenteditable` and `[data-no-drag]` elements behave normally. Only elements inside the panel count: a drawer rendered inline inside a link or a `[data-no-drag]` region stays draggable.

---

## Nested Scrollable Content Handoff (`nestedScroll`)

With `nestedScroll` (on by default), a drag that starts inside scrollable content scrolls that content first. The drawer moves only when the content cannot scroll further in that direction:

- **`bottom`:** Dragging down moves the drawer when the list is at the top. Otherwise the list scrolls.
- **`top`:** Dragging up moves the drawer when the list is at the end.
- **`right`:** Dragging right moves the drawer when the content is scrolled fully left.
- **`left`:** Dragging left moves the drawer when the content is scrolled fully right.

This works the same in right-to-left content. Dragging the handle, an element with the `drawer-handle` class, or content that does not scroll always moves the drawer.

If the content is taller than a half-open sheet, dragging up on it scrolls the content. The sheet itself is expanded with the handle.

With a mouse, the click that browsers send at the end of a drag is swallowed, so a list row under the pointer is not activated. A press that moves less than 5px still clicks.

---

## Spring animation (`spring`)

Pass `spring={true}` or `spring={{ stiffness: 260, damping: 26, mass: 1 }}` (`SpringConfig`) to animate opening, closing, `snapTo` and drag releases with a spring:

```tsx
import { Drawer, type SpringConfig } from 'draggable-react-drawer';

const spring: SpringConfig = { stiffness: 280, damping: 24, mass: 1 };

<Drawer open={open} setOpen={setOpen} spring={spring} verticalRatio={65}>
  <ScrollableReleaseNotes />
</Drawer>
```

- The animation continues with the speed of the release.
- Touching the drawer stops the animation so it can be dragged.
- With `prefers-reduced-motion: reduce` there is no spring and no transition: the size changes at once.

---

## Accessibility & Reduced Motion

- Renders with `role="dialog"` and `tabIndex={-1}`; `aria-modal="true"` is set only when `modal` is `true` (the default).
- When `modal` (or `'trap-focus'`), moves focus into the dialog when opened (to `initialFocus`, or keeps a child's `autoFocus`, otherwise the panel) and restores focus to the element that opened it when closed (or unmounted while open). This also holds under `React.StrictMode`'s development double mount.
- With `unstyled`, the panel no longer has `outline: none`, so add your own focus style (for example `outline-none focus-visible:ring-2`).
- When `modal`, traps `Tab` / `Shift+Tab` inside tabbable drawer children (negative `tabIndex`, disabled controls, disabled `fieldset` contents, `hidden` / `inert` / `aria-hidden` subtrees and elements that are not rendered — `display: none`, `visibility: hidden` — are skipped).
- When `modal={false}`, focus is not moved on open; if focus is inside the drawer when it closes, it returns to the element that opened it (focus elsewhere on the page is left alone).
- A radio group counts as one tab stop, as in the browser.
- Focus handling also works when the drawer is rendered inside a shadow root.
- Safari does not focus a button when it is clicked, so there may be no opener to return focus to. Move focus yourself in `onCloseComplete` if you need it there.
- The handle is hidden from assistive technology and has no keyboard control. If the size matters, add buttons that call `ref.snapTo(index)`.
- The `Tab` trap is keyboard-only: background content is not made `inert`. `aria-modal="true"` (full modal) tells assistive technology to stay in the dialog.
- `Escape` is ignored while an IME composition is active, so CJK users can cancel a composition without closing the drawer.
- In development, logs a one-time `console.warn` when the dialog has neither `aria-label` nor `aria-labelledby`.
- Honors `prefers-reduced-motion: reduce` by setting transition duration to `0ms` (with or without `unstyled`).
- Sets `overflow: hidden` on `<body>` while mounted (`lockScroll`, defaults to `modal`), and on `<html>` when that element has its own `overflow`. Adds `padding-right` equal to the removed scrollbar width so the page does not shift (not needed with `scrollbar-gutter: stable`), and restores everything on close/unmount (ref-counted across drawers).

---

## SSR & Next.js App Router

- The bundles start with `"use client";`, so you can import the package from a Server Component. The component that holds the `open` state has to be a Client Component.
- Rendering on the server does not touch `window` or `document`.
- A drawer rendered open on the server has inline `style` attributes. A strict `style-src` policy blocks them and hydration does not bring them back, so open the drawer in an effect instead. See [SECURITY.md](https://github.com/ytahirkose/draggable-react-drawer/blob/main/SECURITY.md#content-security-policy).
- Drawers rendered with `open={true}` on the server hydrate without attribute mismatches: the hydration render uses size `0` like the server markup, then animates to the measured size.
- Supports mounting into a custom DOM node via `container={document.getElementById('modal-root')}`.

### Portals & `position: fixed`

`container` defaults to *no portal*: the drawer renders inline where you place it. This is kept for backward compatibility (CSS scoping, SSR markup and DOM order would all change otherwise). Because the panel and backdrop use `position: fixed`, an ancestor with `transform`, `filter`, `perspective`, `contain: paint` or `will-change: transform` becomes their containing block and the drawer will be clipped/positioned relative to it. In that case portal it to the body after mount:

```tsx
const [mounted, setMounted] = useState(false);
useEffect(() => setMounted(true), []);
<Drawer container={mounted ? document.body : null} open={open} setOpen={setOpen}>…</Drawer>
```
