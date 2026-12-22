import type { CSSProperties, ReactNode, RefObject } from 'react';

export type DrawerPosition = 'bottom' | 'top' | 'left' | 'right';
export type DrawerModalMode = boolean | 'trap-focus';
/** Behaviour of a fast flick toward the edge; see `DrawerProps.fastSwipeDismiss` */
export type DrawerFastSwipeDismiss = 'lowest' | 'any';
export type SnapPoint = number;
/**
 * A snap point as accepted by `snapPoints`, `activeSnapPoint` and `defaultSnapPoint`:
 * a viewport fraction (`0`–`1`; values outside are clamped) or a fixed size string in
 * `px` / `rem` (`'148px'`, `'20rem'`), clamped to the viewport. Numbers greater than 1 are
 * still fractions (clamped to `1`), not pixels.
 */
export type SnapPointValue = number | `${number}px` | `${number}rem`;
/**
 * What the snap point props accept: a `SnapPointValue`, or any string so arrays declared
 * outside JSX (`const snaps = [0, '148px', 1]`, typed `(string | number)[]`) type-check.
 * Strings that are not `'<n>px'` / `'<n>rem'` are ignored at runtime (with a dev warning).
 */
export type SnapPointInput = SnapPointValue | (string & {});

export interface NestedDrawerContextValue {
  /** Nesting depth of the enclosing drawer (0 for root drawers, 1 for first nested child, etc.) */
  depth: number;
  /** Report the open subtree depth of a descendant drawer (0 when closed or unmounted) */
  reportChildOpenDepth: (childId: number, subtreeDepth: number) => void;
}

export interface SpringConfig {
  /** Spring stiffness constant (default: 260) */
  stiffness?: number;
  /** Spring damping coefficient (default: 26) */
  damping?: number;
  /** Simulated mass (default: 1) */
  mass?: number;
}

/** Payload passed to `onDragEnd` when a drag gesture is released. */
export interface DrawerDragEndInfo {
  /** Drawer size (height or width in px) at the moment of release */
  size: number;
  /** Release velocity in px/s (positive = growing, negative = shrinking toward the edge) */
  velocity: number;
  /** Snap point fraction (0 to 1) the drawer will settle on; `0` when the release dismisses */
  snapPoint: number;
  /** Index of `snapPoint` in your `snapPoints` array (`-1` if not found) */
  snapIndex: number;
  /** `true` when the release dismisses the drawer (swipe-to-dismiss) */
  dismissed: boolean;
}

export interface DrawerProps {
  /** Content rendered inside the drawer */
  children: ReactNode;
  /** Controls whether the drawer is open */
  open: boolean;
  /**
   * Callback to update the open state. Called with `false` on Escape, backdrop click,
   * swipe-to-dismiss, `snapTo` a `0` snap point and `ref.close()`. Pass this and/or
   * `onOpenChange`; when both are given both are called.
   */
  setOpen?: (open: boolean) => void;
  /**
   * Alias of `setOpen` using the Radix / vaul / shadcn naming (`onOpenChange`).
   * Called with the same value as `setOpen`.
   */
  onOpenChange?: (open: boolean) => void;
  /** Initial size percentage (1-100) when opened (default: 100) */
  verticalRatio?: number;
  /**
   * Snap points as fractions of the viewport size (0 to 1) and/or fixed sizes in `px` / `rem`
   * (`'148px'`, `'20rem'`, clamped to the viewport and re-resolved when it resizes). May be
   * given in any order; indices passed to `snapTo(index)` and reported by `onSnapPointChange`
   * always refer to this array as provided. Include `0` to enable swipe-to-dismiss.
   * @example snapPoints={[0, '148px', 0.5, 1]}
   */
  snapPoints?: readonly SnapPointInput[];
  /**
   * Controlled snap point (a fraction 0 to 1, or a `px` / `rem` string) matching an entry of
   * `snapPoints`. When a valid value is passed the drawer is fully controlled: drag releases and `snapTo` report the target via
   * `onSnapPointChange` and then settle onto whatever `activeSnapPoint` you render next
   * (snapping back if you keep the old value). `null`/`undefined` means uncontrolled.
   */
  activeSnapPoint?: SnapPointInput | null;
  /**
   * Uncontrolled initial snap point (a fraction 0 to 1, or a `px` / `rem` string); takes
   * precedence over `verticalRatio`
   */
  defaultSnapPoint?: SnapPointInput;
  /**
   * Controls dialog modality:
   * - `true` (default): full modal dialog (`aria-modal="true"`, focus capture/restoration,
   *   `Tab` trap, and defaults `backdrop` and `lockScroll` to `true`).
   * - `'trap-focus'`: captures/restores focus and traps `Tab` inside the drawer without
   *   setting `aria-modal` or defaulting `backdrop` / `lockScroll` to `true`.
   * - `false`: non-modal panel (no `aria-modal`, no focus trap, defaults `backdrop` and
   *   `lockScroll` to `false`).
   */
  modal?: DrawerModalMode;
  /** Open/close animation duration in milliseconds (default: 300) */
  animationDuration?: number;
  /** Show backdrop overlay (defaults to `modal === true`, which is `true`) */
  backdrop?: boolean;
  /** Custom backdrop click handler */
  onBackdropClick?: () => void;
  /** Close drawer on backdrop click when onBackdropClick is omitted (default: true) */
  closeOnBackdropClick?: boolean;
  /** Close drawer when pressing Escape (default: true). Ignored during IME composition. */
  closeOnEscape?: boolean;
  /**
   * When `false`, user gestures never close the drawer: Escape, backdrop click and
   * swipe-to-dismiss are disabled (a release below the threshold settles on the smallest
   * non-zero snap point). Programmatic `open={false}`, `ref.close()` and `snapTo` still work.
   * A custom `onBackdropClick` is still called. (default: true)
   */
  dismissible?: boolean;
  /**
   * Only start drags from the built-in handle or elements with the `drawer-handle` /
   * `draggable-react-drawer-handle` class; the panel body never drags. Useful for chat
   * transcripts and other content where users select text. (default: false)
   */
  handleOnly?: boolean;
  /**
   * What a fast flick toward the edge does (default: `'lowest'`):
   * - `'lowest'`: a flick moves to the next snap point beyond the release position in the
   *   flick direction (up or down) and only dismisses when no non-zero snap point lies below.
   *   A slow release dismisses only when it ends at or below `dismissThreshold` (T) and the
   *   drag moved the drawer down by at least D (viewport fractions; L = lowest non-zero snap
   *   point): D = L/2 when L <= 4T/3, D = 2T - L when 4T/3 < L < 2T, no minimum when L >= 2T
   *   (the 2.6 rule). A px peek P thus needs a P/2 drag on viewports at least 3P/(4T) tall.
   *   Similar to vaul / Base UI.
   * - `'any'`: exactly the 2.6 rules: a release below `dismissThreshold` or a fast flick toward
   *   the edge dismisses (when `0` is a snap point); anything else settles on the nearest
   *   snap point.
   */
  fastSwipeDismiss?: DrawerFastSwipeDismiss;
  /**
   * Skip the cosmetic inline styles (panel background, shadow, corner radius and focus
   * `outline: none`, backdrop colour, handle bar size/colour) so classes such as Tailwind
   * utilities can style the drawer without `!important`. Functional styles (position, size,
   * transitions, z-index, pointer events, touch-action, backdrop opacity, handle hit area)
   * are kept. The handle bar keeps the `draggable-react-drawer-handle-bar` class. (default: false)
   */
  unstyled?: boolean;
  /**
   * Element to focus when a focus-trapping drawer opens. By default the panel itself is
   * focused, unless a child already took focus (for example via `autoFocus`).
   */
  initialFocus?: RefObject<HTMLElement | null>;
  /** Adjust drawer size when virtual keyboard / viewport resizes (default: true) */
  keyboardAware?: boolean;
  /** Edge from which the drawer slides in (default: 'bottom') */
  position?: DrawerPosition;
  /** Enable pointer/touch drag resizing and swipe-to-dismiss (default: true) */
  draggable?: boolean;
  /** Hand off nested scrollable content before initiating drawer drag at scroll boundaries (default: true) */
  nestedScroll?: boolean;
  /** Enable velocity-preserving spring physics animation on snap/open/close settle (default: false) */
  spring?: boolean | SpringConfig;
  /** Render a drag handle indicator (default: true) */
  showHandle?: boolean;
  /** Ergonomic alias for `showHandle`; overrides `showHandle` when provided */
  dragHandle?: boolean;
  /** Lock document.body scroll while drawer is open (defaults to `modal === true`, which is `true`) */
  lockScroll?: boolean;
  /**
   * Scale, translate, and round the corners of the background app wrapper (iOS-style)
   * while the drawer is open or dragging (default: `false`).
   * Respects `prefers-reduced-motion: reduce` and restores inline styles cleanly
   * across stacked drawers via ref-counting.
   */
  shouldScaleBackground?: boolean;
  /**
   * CSS selector matching the background wrapper element(s) scaled when
   * `shouldScaleBackground` is `true` (default: `'[data-drawer-wrapper]'`).
   */
  backgroundScaleTarget?: string;
  /**
   * Fraction of viewport size below which a slow drag release dismisses the drawer
   * (default: 0.25). With the default `fastSwipeDismiss="lowest"` the release must also have
   * moved the drawer down by a minimum distance when the lowest non-zero snap point is below
   * twice this value; see `fastSwipeDismiss`.
   * Only applies when `snapPoints` contains `0`; without a `0` snap point the drawer cannot
   * be dismissed by dragging (fast swipes and this threshold are ignored).
   */
  dismissThreshold?: number;
  /** Base z-index for backdrop and drawer panel (default: 1000; nested drawers increment by +10 per level when omitted) */
  zIndex?: number;
  /**
   * Optional portal container element. When omitted the drawer renders inline, so a
   * transformed / filtered / `contain`ed ancestor becomes the containing block for its
   * `position: fixed` panel; pass `container={document.body}` (after mount) to avoid that.
   */
  container?: Element | null;
  /** Additional CSS class for the drawer panel */
  className?: string;
  /** Inline styles for the drawer panel */
  style?: CSSProperties;
  /** Additional CSS class for the drag handle */
  handleClassName?: string;
  /** Inline styles for the drag handle wrapper */
  handleStyle?: CSSProperties;
  /** Additional CSS class for the backdrop */
  backdropClassName?: string;
  /** Inline styles for the backdrop */
  backdropStyle?: CSSProperties;
  /** Called whenever drawer size (height or width in px) changes */
  onHeightChange?: (size: number) => void;
  /**
   * Called when a drag release or `snapTo` settles on a snap point. `snapPoint` is the resolved
   * viewport fraction and `index` refers to the caller's original `snapPoints` array (or the
   * default snap points when none are valid). With px / rem snap points, use
   * `snapPoints[index]` to get the value as written (for example `'148px'`) and pass that back
   * as `activeSnapPoint`.
   */
  onSnapPointChange?: (snapPoint: number, index: number) => void;
  /** Called after the closing transition completes */
  onCloseComplete?: () => void;
  /**
   * Called once the drawer finishes opening or closing (Base UI naming): `true` after the
   * opening transition or spring settles (or as soon as a drag, `snapTo`, `setHeight` or a
   * controlled `activeSnapPoint` change takes over), `false` right after `onCloseComplete`.
   * A close that interrupts an opening drawer only reports `false`.
   */
  onOpenChangeComplete?: (open: boolean) => void;
  /** Called once per gesture when a drag actually starts moving the drawer */
  onDragStart?: () => void;
  /** Called when a drag that moved the drawer is released, before it settles */
  onDragEnd?: (info: DrawerDragEndInfo) => void;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  /**
   * @deprecated Inert: ignored by the component. Retained only so existing call sites keep
   * type-checking; will be removed in the next major version.
   */
  unstable_useFormStatus?: boolean;
  /**
   * @deprecated Inert: ignored by the component. Retained only so existing call sites keep
   * type-checking; will be removed in the next major version.
   */
  unstable_useFormState?: boolean;
}

export interface DrawerRef {
  open: boolean;
  setHeight: (size: number) => void;
  /** Snap to `snapPoints[index]` (index into the array as provided, not a sorted copy) */
  snapTo: (index: number) => void;
  close: () => void;
  element: HTMLDivElement | null;
}

/**
 * @deprecated Not used by the component or any of its APIs. Still exported for backward
 * compatibility; will be removed in the next major version.
 */
export interface DrawerState {
  isOpen: boolean;
  currentHeight: number;
  isDragging: boolean;
}
