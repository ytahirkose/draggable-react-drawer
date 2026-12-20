import type { CSSProperties, ReactNode } from 'react';

export type DrawerPosition = 'bottom' | 'top' | 'left' | 'right';
export type DrawerModalMode = boolean | 'trap-focus';
export type SnapPoint = number;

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

export interface DrawerProps {
  /** Content rendered inside the drawer */
  children: ReactNode;
  /** Controls whether the drawer is open */
  open: boolean;
  /** Callback to update the open state */
  setOpen: (open: boolean) => void;
  /** Initial size percentage (1-100) when opened (default: 100) */
  verticalRatio?: number;
  /**
   * Snap points as fractions of viewport size (0 to 1). May be given in any order;
   * indices passed to `snapTo(index)` and reported by `onSnapPointChange` always refer
   * to this array as provided. Include `0` to enable swipe-to-dismiss.
   */
  snapPoints?: number[];
  /**
   * Controlled snap point fraction (0 to 1) matching `snapPoints`. When a finite number is
   * passed the drawer is fully controlled: drag releases and `snapTo` report the target via
   * `onSnapPointChange` and then settle onto whatever `activeSnapPoint` you render next
   * (snapping back if you keep the old value). `null`/`undefined` means uncontrolled.
   */
  activeSnapPoint?: number | null;
  /** Uncontrolled initial snap point fraction (0 to 1); takes precedence over `verticalRatio` */
  defaultSnapPoint?: number;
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
  /** Close drawer when pressing Escape (default: true) */
  closeOnEscape?: boolean;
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
   * Fraction of viewport size below which dragging dismisses the drawer (default: 0.25).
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
   * Called when a drag release or `snapTo` settles on a snap point. `index` refers to the
   * caller's original `snapPoints` array (or the default snap points when none are valid).
   */
  onSnapPointChange?: (snapPoint: number, index: number) => void;
  /** Called after the closing transition completes */
  onCloseComplete?: () => void;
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
