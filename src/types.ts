import type { CSSProperties, ReactNode } from 'react';

export type DrawerPosition = 'bottom' | 'top' | 'left' | 'right';
export type SnapPoint = number;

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
  /** Snap points as fractions of viewport size (0 to 1) */
  snapPoints?: number[];
  /** Controlled snap point fraction (0 to 1) matching `snapPoints` */
  activeSnapPoint?: number | null;
  /** Uncontrolled initial snap point fraction (0 to 1); takes precedence over `verticalRatio` */
  defaultSnapPoint?: number;
  /** Render as modal dialog with backdrop, scroll lock, focus trap, and `aria-modal` (default: true) */
  modal?: boolean;
  /** Open/close animation duration in milliseconds (default: 300) */
  animationDuration?: number;
  /** Show backdrop overlay (defaults to `modal`, which is `true`) */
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
  /** Lock document.body scroll while drawer is open (defaults to `modal`, which is `true`) */
  lockScroll?: boolean;
  /** Fraction of viewport size below which dragging dismisses the drawer (default: 0.25) */
  dismissThreshold?: number;
  /** Base z-index for backdrop and drawer panel (default: 1000) */
  zIndex?: number;
  /** Optional portal container element (renders inline when omitted) */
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
  /** Called when dragging snaps to a snap point */
  onSnapPointChange?: (snapPoint: number, index: number) => void;
  /** Called after the closing transition completes */
  onCloseComplete?: () => void;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  /** @deprecated No longer needed; retained for backward compatibility */
  unstable_useFormStatus?: boolean;
  /** @deprecated No longer needed; retained for backward compatibility */
  unstable_useFormState?: boolean;
}

export interface DrawerRef {
  open: boolean;
  setHeight: (size: number) => void;
  snapTo: (index: number) => void;
  close: () => void;
  element: HTMLDivElement | null;
}

export interface DrawerState {
  isOpen: boolean;
  currentHeight: number;
  isDragging: boolean;
}
