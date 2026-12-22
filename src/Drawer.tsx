import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition
} from 'react';
import { createPortal } from 'react-dom';
import { releaseBackgroundScale, updateBackgroundScale } from './backgroundScale';
import { NestedDrawerContext, useNestedDrawerContext } from './nestedContext';
import type {
  DrawerDragEndInfo,
  DrawerPosition,
  DrawerProps,
  DrawerRef,
  NestedDrawerContextValue,
  SpringConfig
} from './types';

const DEFAULT_SNAP_POINTS = [0, 0.25, 0.5, 0.75, 1];
const DEFAULT_SSR_VIEWPORT = 800;
const DEFAULT_SPRING: Required<SpringConfig> = {
  stiffness: 260,
  damping: 26,
  mass: 1
};
const MAX_SPRING_VELOCITY = 4000;
/** Release speed (px/ms) above which a drag counts as a flick */
const FLICK_VELOCITY_PX_PER_MS = 0.5;
/** Tolerance when comparing a release ratio with a snap point */
const SNAP_EPSILON = 0.001;

interface ResolvedSpringConfig {
  stiffness: number;
  damping: number;
  mass: number;
}

type GesturePhase = 'idle' | 'pending' | 'dragging' | 'blocked';
type MoveChannel = 'pointer' | 'mouse' | 'touch';
type GestureSource = 'mouse' | 'touch';

interface SnapEntry {
  /** Normalized (clamped 0..1) snap value */
  value: number;
  /** Index into the user's original `snapPoints` array (or DEFAULT_SNAP_POINTS) */
  index: number;
}

interface DragGestureState {
  phase: GesturePhase;
  /** Input that started the gesture; touch gestures only follow `touchmove`/`touchend` */
  source: GestureSource;
  activeMoveChannel: MoveChannel | null;
  startCoord: number;
  startSize: number;
  latestSize: number;
  startTime: number;
  lastSampleTime: number;
  lastSampleSize: number;
  velocityPxPerMs: number;
  hasMoved: boolean;
  scrollableAncestors: HTMLElement[];
}

interface OpenDrawerEntry {
  id: number;
  depth: number;
  trapsFocus: () => boolean;
}

/**
 * Module-level stack of currently open drawers (in open order). Only the topmost
 * drawer handles `Escape`, and only the topmost focus-trapping drawer traps `Tab`.
 * Nested depth takes precedence over registration order so React's bottom-up
 * effect execution still gives child drawers priority when mounted together.
 */
const openDrawerStack: OpenDrawerEntry[] = [];
let drawerIdCounter = 0;

function isTopmostDrawer(id: number): boolean {
  let winner: OpenDrawerEntry | null = null;
  for (let i = 0; i < openDrawerStack.length; i++) {
    const candidate = openDrawerStack[i];
    if (!winner || candidate.depth >= winner.depth) {
      winner = candidate;
    }
  }
  return winner !== null && winner.id === id;
}

function isTopmostModalDrawer(id: number): boolean {
  let winner: OpenDrawerEntry | null = null;
  for (let i = 0; i < openDrawerStack.length; i++) {
    const candidate = openDrawerStack[i];
    if (!candidate.trapsFocus()) {
      continue;
    }
    if (!winner || candidate.depth >= winner.depth) {
      winner = candidate;
    }
  }
  return winner !== null && winner.id === id;
}

function buildSnapEntries(snapPoints: readonly number[] | undefined): SnapEntry[] {
  const source = Array.isArray(snapPoints) ? snapPoints : DEFAULT_SNAP_POINTS;
  const entries: SnapEntry[] = [];
  source.forEach((p, index) => {
    if (typeof p === 'number' && Number.isFinite(p)) {
      entries.push({ value: Math.min(1, Math.max(0, p)), index });
    }
  });
  const effective =
    entries.length > 0 ? entries : DEFAULT_SNAP_POINTS.map((value, index) => ({ value, index }));
  // Stable sort by value, ties resolved by original index
  return effective.slice().sort((a, b) => a.value - b.value || a.index - b.index);
}

let scrollLockCount = 0;
let savedBodyOverflow: string | null = null;
let savedBodyPaddingRight: string | null = null;

function getScrollbarWidth(): number {
  if (typeof window === 'undefined' || !document.documentElement) {
    return 0;
  }
  const width = window.innerWidth - document.documentElement.clientWidth;
  return Number.isFinite(width) && width > 0 ? width : 0;
}

function acquireBodyScrollLock(): void {
  if (typeof document === 'undefined' || !document.body) {
    return;
  }
  if (scrollLockCount === 0) {
    const body = document.body;
    // Measure before hiding overflow: the classic scrollbar disappears once overflow is hidden
    const scrollbarWidth = getScrollbarWidth();
    savedBodyOverflow = body.style.overflow;
    savedBodyPaddingRight = body.style.paddingRight;
    body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      // Compensate for the removed scrollbar so page content does not shift horizontally
      const base = savedBodyPaddingRight || '0px';
      body.style.paddingRight = `calc(${base} + ${scrollbarWidth}px)`;
    }
  }
  scrollLockCount += 1;
}

function releaseBodyScrollLock(): void {
  if (typeof document === 'undefined' || !document.body || scrollLockCount === 0) {
    return;
  }
  scrollLockCount -= 1;
  if (scrollLockCount === 0) {
    document.body.style.overflow = savedBodyOverflow ?? '';
    document.body.style.paddingRight = savedBodyPaddingRight ?? '';
    savedBodyOverflow = null;
    savedBodyPaddingRight = null;
  }
}

const noopSubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

/**
 * `false` during SSR and while hydrating, `true` afterwards and for client-only renders.
 * Lets the first client render match the server markup (which cannot measure the viewport).
 */
function useIsHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, getClientSnapshot, getServerSnapshot);
}

function isDevEnvironment(): boolean {
  try {
    // Written as the literal `process.env.NODE_ENV` so bundlers (Vite, webpack, esbuild) can
    // statically replace it; in a raw browser ESM context the ReferenceError is caught.
    return process.env.NODE_ENV !== 'production';
  } catch {
    return false;
  }
}

function getViewportSize(position: DrawerPosition): number {
  if (typeof window === 'undefined') {
    return DEFAULT_SSR_VIEWPORT;
  }
  if (position === 'left' || position === 'right') {
    return window.innerWidth || DEFAULT_SSR_VIEWPORT;
  }
  return window.visualViewport?.height || window.innerHeight || DEFAULT_SSR_VIEWPORT;
}

function clampRatio(verticalRatio: number): number {
  if (!Number.isFinite(verticalRatio)) return 1;
  if (verticalRatio > 100) return 1;
  if (verticalRatio < 1) return 0.01;
  return verticalRatio / 100;
}

function clampFraction(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(1, Math.max(0, value));
}

function resolveTargetRatio(
  activeSnapPoint: number | null | undefined,
  defaultSnapPoint: number | undefined,
  verticalRatio: number
): number {
  if (typeof activeSnapPoint === 'number' && Number.isFinite(activeSnapPoint)) {
    return clampFraction(activeSnapPoint);
  }
  if (typeof defaultSnapPoint === 'number' && Number.isFinite(defaultSnapPoint)) {
    return clampFraction(defaultSnapPoint);
  }
  return clampRatio(verticalRatio);
}

function getPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)')?.matches);
}

function usePrefersReducedMotion(): boolean {
  const [reducedMotion, setReducedMotion] = useState<boolean>(getPrefersReducedMotion);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (!mediaQuery) {
      return;
    }
    setReducedMotion(Boolean(mediaQuery.matches));

    const handleChange = (event: MediaQueryListEvent) => {
      setReducedMotion(event.matches);
    };

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }
    if (typeof mediaQuery.addListener === 'function') {
      mediaQuery.addListener(handleChange);
      return () => mediaQuery.removeListener(handleChange);
    }
    return undefined;
  }, []);

  return reducedMotion;
}

function resolveSpringConfig(spring?: boolean | SpringConfig): ResolvedSpringConfig | null {
  if (!spring) {
    return null;
  }
  if (spring === true) {
    return DEFAULT_SPRING;
  }
  return {
    stiffness: Number.isFinite(spring.stiffness) ? Math.max(1, spring.stiffness!) : DEFAULT_SPRING.stiffness,
    damping: Number.isFinite(spring.damping) ? Math.max(0.1, spring.damping!) : DEFAULT_SPRING.damping,
    mass: Number.isFinite(spring.mass) ? Math.max(0.1, spring.mass!) : DEFAULT_SPRING.mass
  };
}

function isHiddenWithinContainer(el: HTMLElement, container: HTMLElement): boolean {
  let current: HTMLElement | null = el;
  while (current && current !== container) {
    if (
      current.hasAttribute('hidden') ||
      current.hasAttribute('inert') ||
      current.getAttribute('aria-hidden') === 'true'
    ) {
      return true;
    }
    current = current.parentElement;
  }
  return false;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button',
  'input',
  'select',
  'textarea',
  'iframe',
  'audio[controls]',
  'video[controls]',
  'summary',
  '[contenteditable]:not([contenteditable="false"])',
  '[tabindex]'
].join(', ');

function isInDisabledFieldset(el: HTMLElement, container: HTMLElement): boolean {
  let current: HTMLElement | null = el.parentElement;
  while (current && current !== container) {
    if (current.tagName === 'FIELDSET' && current.hasAttribute('disabled')) {
      // Controls inside the fieldset's first <legend> stay enabled
      const legend = current.querySelector(':scope > legend');
      return !(legend && legend.contains(el));
    }
    current = current.parentElement;
  }
  return false;
}

/** Tabbable descendants in DOM order (negative `tabIndex`, disabled and hidden elements excluded). */
function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => {
    if (el.tabIndex < 0) return false;
    if (el.hasAttribute('disabled')) return false;
    if (el.tagName === 'INPUT' && (el as HTMLInputElement).type === 'hidden') return false;
    if (isInDisabledFieldset(el, container)) return false;
    return !isHiddenWithinContainer(el, container);
  });
}

/**
 * `target.closest(selector)`, but only when the match lies inside `boundary` (the panel).
 * Ancestors outside the panel (for example an inline drawer rendered inside a link or a
 * `[data-no-drag]` region of a parent drawer) must not change how this drawer drags.
 */
function closestWithin(
  target: EventTarget | null,
  selector: string,
  boundary: HTMLElement | null
): Element | null {
  if (typeof Element === 'undefined' || !(target instanceof Element)) {
    return null;
  }
  const match = target.closest(selector);
  if (!match || (boundary && !boundary.contains(match))) {
    return null;
  }
  return match;
}

const INTERACTIVE_SELECTOR =
  'button, a, input, textarea, select, summary, [contenteditable="true"], [contenteditable=""], [data-no-drag]';
const HANDLE_SELECTOR = '.draggable-react-drawer-handle, .drawer-handle';

function isInteractiveTarget(target: EventTarget | null, boundary: HTMLElement | null): boolean {
  return closestWithin(target, INTERACTIVE_SELECTOR, boundary) !== null;
}

function isHandleTarget(target: EventTarget | null, boundary: HTMLElement | null): boolean {
  return closestWithin(target, HANDLE_SELECTOR, boundary) !== null;
}

function getAxisOverflow(el: HTMLElement, axis: 'x' | 'y'): string {
  const computed =
    typeof window !== 'undefined' && typeof window.getComputedStyle === 'function'
      ? window.getComputedStyle(el)
      : null;

  if (axis === 'y') {
    const specific = computed?.overflowY || el.style.overflowY;
    if (specific) return specific;
    return computed?.overflow || el.style.overflow;
  }

  const specific = computed?.overflowX || el.style.overflowX;
  if (specific) return specific;
  return computed?.overflow || el.style.overflow;
}

function getScrollableAncestors(
  target: EventTarget | null,
  boundary: HTMLElement | null,
  axis: 'x' | 'y'
): HTMLElement[] {
  if (typeof Element === 'undefined' || !(target instanceof Element) || !boundary) {
    return [];
  }

  const ancestors: HTMLElement[] = [];
  let current: Element | null = target;

  while (current && current !== boundary) {
    if (current instanceof HTMLElement) {
      const overflow = getAxisOverflow(current, axis);
      const isScrollMode = overflow === 'auto' || overflow === 'scroll' || overflow === 'overlay';
      if (isScrollMode) {
        if (axis === 'y' && current.scrollHeight > current.clientHeight) {
          ancestors.push(current);
        } else if (axis === 'x' && current.scrollWidth > current.clientWidth) {
          ancestors.push(current);
        }
      }
    }
    current = current.parentElement;
  }

  return ancestors;
}

function canDragWithScrollableAncestors(
  position: DrawerPosition,
  rawDelta: number,
  ancestors: HTMLElement[]
): boolean {
  if (ancestors.length === 0) {
    return true;
  }

  if (position === 'bottom') {
    return rawDelta > 0 && ancestors.every((el) => el.scrollTop <= 0);
  }
  if (position === 'top') {
    return rawDelta < 0 && ancestors.every((el) => el.scrollTop + el.clientHeight >= el.scrollHeight - 1);
  }
  if (position === 'right') {
    return rawDelta > 0 && ancestors.every((el) => el.scrollLeft <= 0);
  }
  // position === 'left'
  return rawDelta < 0 && ancestors.every((el) => el.scrollLeft + el.clientWidth >= el.scrollWidth - 1);
}

function findSnapIndexForValue(entries: readonly SnapEntry[], value: number): number | null {
  if (!Number.isFinite(value)) {
    return null;
  }
  let match: SnapEntry | null = null;
  let bestDiff = 0.005;
  for (let i = 0; i < entries.length; i++) {
    const diff = Math.abs(entries[i].value - value);
    if (diff <= bestDiff) {
      if (!match || diff < bestDiff || entries[i].index < match.index) {
        bestDiff = diff;
        match = entries[i];
      }
    }
  }
  return match ? match.index : null;
}

function getNestedPanelStyle(
  position: DrawerPosition,
  nestedOpenDepth: number,
  reducedMotion: boolean
): { transform?: string; transformOrigin?: string } {
  if (nestedOpenDepth <= 0 || reducedMotion) {
    return {};
  }
  const scale = Math.max(0.85, 1 - nestedOpenDepth * 0.04);
  const offset = Math.min(48, nestedOpenDepth * 14);
  if (position === 'bottom') {
    return {
      transform: `translate3d(0, -${offset}px, 0) scale(${scale.toFixed(4)})`,
      transformOrigin: 'top center'
    };
  }
  if (position === 'top') {
    return {
      transform: `translate3d(0, ${offset}px, 0) scale(${scale.toFixed(4)})`,
      transformOrigin: 'bottom center'
    };
  }
  if (position === 'left') {
    return {
      transform: `translate3d(${offset}px, 0, 0) scale(${scale.toFixed(4)})`,
      transformOrigin: 'right center'
    };
  }
  return {
    transform: `translate3d(-${offset}px, 0, 0) scale(${scale.toFixed(4)})`,
    transformOrigin: 'left center'
  };
}

const Drawer = forwardRef<DrawerRef, DrawerProps>(
  (
    {
      children,
      open,
      setOpen,
      onOpenChange,
      verticalRatio = 100,
      snapPoints = DEFAULT_SNAP_POINTS,
      activeSnapPoint,
      defaultSnapPoint,
      modal = true,
      animationDuration = 300,
      backdrop,
      onBackdropClick,
      closeOnBackdropClick = true,
      closeOnEscape = true,
      dismissible = true,
      handleOnly = false,
      fastSwipeDismiss = 'lowest',
      unstyled = false,
      initialFocus,
      keyboardAware = true,
      position = 'bottom',
      draggable = true,
      nestedScroll = true,
      spring = false,
      showHandle = true,
      dragHandle,
      lockScroll,
      shouldScaleBackground = false,
      backgroundScaleTarget = '[data-drawer-wrapper]',
      dismissThreshold = 0.25,
      zIndex,
      container,
      className = '',
      style = {},
      handleClassName = '',
      handleStyle = {},
      backdropClassName = '',
      backdropStyle = {},
      onHeightChange,
      onSnapPointChange,
      onCloseComplete,
      onOpenChangeComplete,
      onDragStart,
      onDragEnd,
      'aria-label': ariaLabel,
      'aria-labelledby': ariaLabelledBy,
      'aria-describedby': ariaDescribedBy
    },
    forwardedRef
  ) => {
    const panelRef = useRef<HTMLDivElement | null>(null);
    const handleRef = useRef<HTMLDivElement | null>(null);
    const previousActiveElementRef = useRef<HTMLElement | null>(null);
    const wasFocusedOnOpenRef = useRef(false);
    /** Panel node that received focus management on open (survives StrictMode ref detaching) */
    const focusedPanelRef = useRef<HTMLDivElement | null>(null);
    const drawerIdRef = useRef<number | null>(null);
    if (drawerIdRef.current === null) {
      drawerIdCounter += 1;
      drawerIdRef.current = drawerIdCounter;
    }
    const drawerId = drawerIdRef.current;
    const parentNestedContext = useNestedDrawerContext();
    const nestedDepth = parentNestedContext ? parentNestedContext.depth + 1 : 0;
    const childOpenDepthsRef = useRef<Map<number, number>>(new Map());
    const [nestedOpenDepth, setNestedOpenDepth] = useState(0);
    const hasNestedOpen = nestedOpenDepth > 0;
    const hasNestedOpenRef = useRef(hasNestedOpen);
    hasNestedOpenRef.current = hasNestedOpen;

    const modalRef = useRef(modal);
    modalRef.current = modal;
    const openRef = useRef(open);
    openRef.current = open;

    const setOpenPropRef = useRef(setOpen);
    const onOpenChangeRef = useRef(onOpenChange);
    const onHeightChangeRef = useRef(onHeightChange);
    const onSnapPointChangeRef = useRef(onSnapPointChange);
    const onCloseCompleteRef = useRef(onCloseComplete);
    const onOpenChangeCompleteRef = useRef(onOpenChangeComplete);
    const onDragStartRef = useRef(onDragStart);
    const onDragEndRef = useRef(onDragEnd);
    const initialFocusRef = useRef(initialFocus);
    setOpenPropRef.current = setOpen;
    onOpenChangeRef.current = onOpenChange;
    onHeightChangeRef.current = onHeightChange;
    onSnapPointChangeRef.current = onSnapPointChange;
    onCloseCompleteRef.current = onCloseComplete;
    onOpenChangeCompleteRef.current = onOpenChangeComplete;
    onDragStartRef.current = onDragStart;
    onDragEndRef.current = onDragEnd;
    initialFocusRef.current = initialFocus;
    // Stable dispatcher: calls `setOpen` and/or `onOpenChange` (Radix/vaul-style alias)
    const setOpenRef = useRef((next: boolean) => {
      setOpenPropRef.current?.(next);
      onOpenChangeRef.current?.(next);
    });

    // Capture the element that had focus *before* this render opened the drawer. Children
    // with `autoFocus` move focus during commit, before any effect of this component runs.
    const openerElementRef = useRef<HTMLElement | null>(null);
    const openerCapturedRef = useRef(false);
    if (open && !openerCapturedRef.current && typeof document !== 'undefined') {
      openerCapturedRef.current = true;
      openerElementRef.current = document.activeElement as HTMLElement | null;
    } else if (!open && openerCapturedRef.current) {
      openerCapturedRef.current = false;
    }

    const isHydrated = useIsHydrated();
    const dismissibleRef = useRef(dismissible);
    dismissibleRef.current = dismissible;
    const fastSwipeDismissRef = useRef(fastSwipeDismiss);
    fastSwipeDismissRef.current = fastSwipeDismiss;

    const hasAccessibleName = Boolean(ariaLabel || ariaLabelledBy);
    const warnedMissingLabelRef = useRef(false);
    useEffect(() => {
      if (!open || hasAccessibleName || warnedMissingLabelRef.current || !isDevEnvironment()) {
        return;
      }
      warnedMissingLabelRef.current = true;
      console.warn(
        '[draggable-react-drawer] <Drawer> renders role="dialog" without an accessible name. ' +
          'Pass `aria-label` or `aria-labelledby` so screen readers can announce it.'
      );
    }, [open, hasAccessibleName]);

    const hasOpenHandler = Boolean(setOpen || onOpenChange);
    const warnedMissingHandlerRef = useRef(false);
    useEffect(() => {
      if (!open || hasOpenHandler || warnedMissingHandlerRef.current || !isDevEnvironment()) {
        return;
      }
      warnedMissingHandlerRef.current = true;
      console.warn(
        '[draggable-react-drawer] <Drawer open> has neither `setOpen` nor `onOpenChange`, so ' +
          'Escape, backdrop clicks and swipe-to-dismiss cannot close it. Pass `onOpenChange={setOpen}`.'
      );
    }, [open, hasOpenHandler]);

    const [, startTransition] = useTransition();
    const [shouldRender, setShouldRender] = useState(open);
    const shouldRenderRef = useRef(open);
    const [isTracking, setIsTracking] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const [isSpringAnimating, setIsSpringAnimating] = useState(false);

    const activeSnapPointRef = useRef(activeSnapPoint);
    const defaultSnapPointRef = useRef(defaultSnapPoint);
    activeSnapPointRef.current = activeSnapPoint;
    defaultSnapPointRef.current = defaultSnapPoint;

    const initialRatio = resolveTargetRatio(activeSnapPoint, defaultSnapPoint, verticalRatio);
    const activeRatioRef = useRef<number>(initialRatio);
    const prevActiveSnapRef = useRef<number | null | undefined>(activeSnapPoint);
    // Controlled mode: a finite numeric `activeSnapPoint` owns the resting snap point.
    const isSnapControlled =
      typeof activeSnapPoint === 'number' && Number.isFinite(activeSnapPoint);
    const isSnapControlledRef = useRef(isSnapControlled);
    isSnapControlledRef.current = isSnapControlled;
    // Bumped after a drag release / snapTo in controlled mode so the drawer settles
    // onto whatever `activeSnapPoint` the parent renders next.
    const [snapSettleRequest, setSnapSettleRequest] = useState(0);
    const prevSnapSettleRequestRef = useRef(0);
    const settleVelocityRef = useRef(0);

    const [currentSize, setCurrentSize] = useState<number>(() =>
      open && typeof window !== 'undefined'
        ? Math.round(getViewportSize(position) * initialRatio)
        : 0
    );
    const currentSizeRef = useRef(currentSize);
    currentSizeRef.current = currentSize;

    const springRafRef = useRef<number | null>(null);
    const openRafRef = useRef<number | null>(null);
    const springTargetRef = useRef<number | null>(null);
    const springOnCompleteRef = useRef<(() => void) | null>(null);
    const pendingCloseVelocityRef = useRef(0);
    const scaledTargetsRef = useRef<HTMLElement[]>([]);

    const dragStateRef = useRef<DragGestureState>({
      phase: 'idle',
      source: 'mouse',
      activeMoveChannel: null,
      startCoord: 0,
      startSize: 0,
      latestSize: 0,
      startTime: 0,
      lastSampleTime: 0,
      lastSampleSize: 0,
      velocityPxPerMs: 0,
      hasMoved: false,
      scrollableAncestors: []
    });

    const isHorizontal = position === 'left' || position === 'right';
    const shouldShowHandle = dragHandle ?? showHandle;
    const isFullModal = modal === true;
    const shouldTrapFocus = modal === true || modal === 'trap-focus';
    const effectiveBackdrop = backdrop ?? isFullModal;
    const effectiveLockScroll = lockScroll ?? isFullModal;
    const effectiveZIndex =
      typeof zIndex === 'number' && Number.isFinite(zIndex) ? zIndex : 1000 + nestedDepth * 10;
    const effectiveDismissThreshold = Number.isFinite(dismissThreshold)
      ? Math.min(1, Math.max(0, dismissThreshold))
      : 0.25;
    // Before hydration completes, behave like the server (no media query) to avoid mismatches
    const reducedMotion = usePrefersReducedMotion() && isHydrated;
    const reducedMotionRef = useRef(reducedMotion);
    reducedMotionRef.current = reducedMotion;
    const effectiveDuration = reducedMotion
      ? 0
      : Number.isFinite(animationDuration)
        ? Math.max(0, animationDuration)
        : 300;
    const hasSpring = Boolean(spring);
    const springStiffness =
      typeof spring === 'object' && spring !== null ? spring.stiffness : undefined;
    const springDamping =
      typeof spring === 'object' && spring !== null ? spring.damping : undefined;
    const springMass =
      typeof spring === 'object' && spring !== null ? spring.mass : undefined;
    const springConfig = useMemo(
      () =>
        resolveSpringConfig(
          hasSpring
            ? { stiffness: springStiffness, damping: springDamping, mass: springMass }
            : false
        ),
      [hasSpring, springStiffness, springDamping, springMass]
    );
    const springConfigRef = useRef(springConfig);
    springConfigRef.current = springConfig;
    const effectiveDurationRef = useRef(effectiveDuration);
    effectiveDurationRef.current = effectiveDuration;

    // Memoize by value so inline `snapPoints={[...]}` arrays do not rebuild callbacks every render
    const snapKey = Array.isArray(snapPoints) ? snapPoints.map(String).join('|') : '';
    const snapPointsRef = useRef(snapPoints);
    snapPointsRef.current = snapPoints;
    // Intentionally keyed by value (snapKey) rather than array identity
    const snapEntries = useMemo(() => buildSnapEntries(snapPointsRef.current), [snapKey]);
    const snapEntriesRef = useRef(snapEntries);
    snapEntriesRef.current = snapEntries;
    const normalizedSnaps = useMemo(() => snapEntries.map((e) => e.value), [snapEntries]);
    const [activeSnapIndex, setActiveSnapIndex] = useState<number | null>(() =>
      findSnapIndexForValue(buildSnapEntries(snapPointsRef.current), initialRatio)
    );
    // Keep `data-snap-index` / `activeSnapIndex` in sync when `snapPoints` change while open
    // (the drawer keeps its size; only the index mapping is recomputed).
    const prevSnapEntriesRef = useRef(snapEntries);
    useEffect(() => {
      if (prevSnapEntriesRef.current === snapEntries) {
        return;
      }
      prevSnapEntriesRef.current = snapEntries;
      if (openRef.current) {
        setActiveSnapIndex(findSnapIndexForValue(snapEntries, activeRatioRef.current));
      }
    }, [snapEntries]);
    const originalIndexOf = useCallback(
      (value: number): number => {
        const entry = snapEntries.find((e) => e.value === value);
        return entry ? entry.index : -1;
      },
      [snapEntries]
    );

    const reportChildOpenDepth = useCallback((childId: number, subtreeDepth: number) => {
      const map = childOpenDepthsRef.current;
      if (subtreeDepth <= 0) {
        map.delete(childId);
      } else {
        map.set(childId, subtreeDepth);
      }
      let maxDepth = 0;
      map.forEach((d) => {
        if (d > maxDepth) {
          maxDepth = d;
        }
      });
      setNestedOpenDepth((prev) => (prev === maxDepth ? prev : maxDepth));
    }, []);

    const nestedContextValue = useMemo<NestedDrawerContextValue>(
      () => ({
        depth: nestedDepth,
        reportChildOpenDepth
      }),
      [nestedDepth, reportChildOpenDepth]
    );

    // Keep parent drawer informed of this drawer's open subtree depth (supports 2+ nesting levels)
    useEffect(() => {
      if (!parentNestedContext) {
        return;
      }
      parentNestedContext.reportChildOpenDepth(drawerId, open ? 1 + nestedOpenDepth : 0);
    }, [parentNestedContext, drawerId, open, nestedOpenDepth]);

    useEffect(() => {
      if (!parentNestedContext) {
        return;
      }
      return () => {
        parentNestedContext.reportChildOpenDepth(drawerId, 0);
      };
    }, [parentNestedContext, drawerId]);

    // Briefly retain `transform` in CSS transition while scaling back after a child drawer closes
    const [isNestedTransitioning, setIsNestedTransitioning] = useState(false);
    const prevHasNestedOpenRef = useRef(hasNestedOpen);
    useEffect(() => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      if (hasNestedOpen) {
        setIsNestedTransitioning(true);
      } else if (prevHasNestedOpenRef.current) {
        if (effectiveDurationRef.current > 0) {
          setIsNestedTransitioning(true);
          timer = setTimeout(() => {
            setIsNestedTransitioning(false);
          }, effectiveDurationRef.current);
        } else {
          setIsNestedTransitioning(false);
        }
      }
      prevHasNestedOpenRef.current = hasNestedOpen;
      return () => {
        if (timer !== undefined) {
          clearTimeout(timer);
        }
      };
    }, [hasNestedOpen]);

    const cancelOpenRaf = useCallback(() => {
      if (openRafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(openRafRef.current);
      }
      openRafRef.current = null;
    }, []);

    // Last size passed to `onHeightChange`, so unchanged sizes (resize events without a
    // viewport change, drags clamped at the maximum snap) are not reported again.
    const lastReportedSizeRef = useRef<number | null>(null);
    // `onOpenChangeComplete(true)` bookkeeping: one call per open cycle, once the opening
    // transition or spring settles (or a drag / snapTo / setHeight takes over before that).
    const openCycleActiveRef = useRef(false);
    const openCompletePendingRef = useRef(false);
    const openCompleteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const clearOpenCompleteTimer = useCallback(() => {
      if (openCompleteTimerRef.current !== null) {
        clearTimeout(openCompleteTimerRef.current);
        openCompleteTimerRef.current = null;
      }
    }, []);
    const flushOpenComplete = useCallback(() => {
      clearOpenCompleteTimer();
      if (!openCompletePendingRef.current || !openRef.current) {
        return;
      }
      openCompletePendingRef.current = false;
      onOpenChangeCompleteRef.current?.(true);
    }, [clearOpenCompleteTimer]);

    const updateSize = useCallback((nextSize: number) => {
      if (!Number.isFinite(nextSize)) {
        return;
      }
      const clamped = Math.max(0, Math.round(nextSize));
      currentSizeRef.current = clamped;
      setCurrentSize(clamped);
      if (lastReportedSizeRef.current !== clamped) {
        lastReportedSizeRef.current = clamped;
        onHeightChangeRef.current?.(clamped);
      }
    }, []);

    const stopSpringAnimation = useCallback(() => {
      if (springRafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(springRafRef.current);
      }
      springRafRef.current = null;
      springTargetRef.current = null;
      springOnCompleteRef.current = null;
      setIsSpringAnimating(false);
    }, []);

    const canAnimateWithSpring = useCallback((): boolean => {
      return (
        springConfigRef.current !== null &&
        !reducedMotionRef.current &&
        typeof requestAnimationFrame === 'function'
      );
    }, []);

    const startSpringAnimation = useCallback(
      (targetSize: number, initialVelocityPxPerSec = 0, onComplete?: () => void) => {
        if (!Number.isFinite(targetSize)) {
          return;
        }
        const clampedTarget = Math.max(0, Math.round(targetSize));
        const activeSpring = springConfigRef.current;

        if (!activeSpring || reducedMotionRef.current || typeof requestAnimationFrame !== 'function') {
          stopSpringAnimation();
          updateSize(clampedTarget);
          onComplete?.();
          return;
        }

        if (springRafRef.current !== null && typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(springRafRef.current);
          springRafRef.current = null;
        }

        let positionPx = currentSizeRef.current;
        let velocityPx = Number.isFinite(initialVelocityPxPerSec)
          ? Math.max(-MAX_SPRING_VELOCITY, Math.min(MAX_SPRING_VELOCITY, initialVelocityPxPerSec))
          : 0;

        if (clampedTarget === 0 && positionPx === 0 && velocityPx <= 0) {
          velocityPx = 0;
        }

        if (Math.abs(positionPx - clampedTarget) < 0.5 && Math.abs(velocityPx) < 5) {
          springTargetRef.current = null;
          springOnCompleteRef.current = null;
          setIsSpringAnimating(false);
          updateSize(clampedTarget);
          onComplete?.();
          return;
        }

        springTargetRef.current = clampedTarget;
        springOnCompleteRef.current = onComplete ?? null;
        setIsSpringAnimating(true);

        let lastTime: number | null = null;
        let elapsedTotal = 0;

        const step = (timestamp: number) => {
          const now =
            typeof timestamp === 'number' && Number.isFinite(timestamp)
              ? timestamp
              : Date.now();
          const rawDt = lastTime === null ? 1 / 60 : (now - lastTime) / 1000;
          lastTime = now;
          const dt = rawDt > 0 ? Math.min(0.032, rawDt) : 1 / 60;
          elapsedTotal += dt;

          // Sub-step semi-implicit Euler integration for stability across stiffness values
          const subSteps = Math.max(1, Math.ceil(dt / 0.008));
          const subDt = dt / subSteps;
          for (let i = 0; i < subSteps; i++) {
            const displacement = positionPx - clampedTarget;
            const force =
              -activeSpring.stiffness * displacement - activeSpring.damping * velocityPx;
            const accel = force / activeSpring.mass;
            velocityPx += accel * subDt;
            positionPx += velocityPx * subDt;
            if (positionPx <= 0) {
              positionPx = 0;
              if (velocityPx < 0) velocityPx = 0;
            }
          }

          const settled =
            (Math.abs(positionPx - clampedTarget) < 0.5 && Math.abs(velocityPx) < 5) ||
            elapsedTotal >= 5;

          if (settled) {
            springRafRef.current = null;
            springTargetRef.current = null;
            const cb = springOnCompleteRef.current;
            springOnCompleteRef.current = null;
            updateSize(clampedTarget);
            setIsSpringAnimating(false);
            cb?.();
            return;
          }

          updateSize(positionPx);
          springRafRef.current = requestAnimationFrame(step);
        };

        springRafRef.current = requestAnimationFrame(step);
      },
      [stopSpringAnimation, updateSize]
    );

    useEffect(() => {
      return () => {
        cancelOpenRaf();
        stopSpringAnimation();
      };
    }, [cancelOpenRaf, stopSpringAnimation]);

    const snapTo = useCallback(
      (index: number) => {
        // `index` refers to the user's original `snapPoints` array (not the sorted copy)
        const entry = snapEntries.find((e) => e.index === index);
        if (!entry) {
          return;
        }
        cancelOpenRaf();
        flushOpenComplete();
        const snap = entry.value;
        if (isSnapControlledRef.current && snap !== 0) {
          // Controlled: notify the parent and settle onto the next `activeSnapPoint` it renders
          onSnapPointChangeRef.current?.(snap, index);
          settleVelocityRef.current = 0;
          setSnapSettleRequest((n) => n + 1);
          return;
        }
        activeRatioRef.current = snap;
        setActiveSnapIndex(index);
        const viewport = getViewportSize(position);
        const target = Math.round(viewport * snap);
        if (canAnimateWithSpring()) {
          startSpringAnimation(target, 0);
        } else {
          updateSize(target);
        }
        onSnapPointChangeRef.current?.(snap, index);
        if (snap === 0) {
          setOpenRef.current(false);
        }
      },
      [
        snapEntries,
        position,
        cancelOpenRaf,
        flushOpenComplete,
        canAnimateWithSpring,
        startSpringAnimation,
        updateSize
      ]
    );

    useImperativeHandle(
      forwardedRef,
      () => ({
        get open() {
          return open;
        },
        setHeight: (size: number) => {
          if (!Number.isFinite(size)) {
            return;
          }
          cancelOpenRaf();
          flushOpenComplete();
          stopSpringAnimation();
          const viewport = getViewportSize(position);
          if (viewport > 0) {
            const nextRatio = clampFraction(size / viewport);
            activeRatioRef.current = nextRatio;
            setActiveSnapIndex(findSnapIndexForValue(snapEntries, nextRatio));
          }
          updateSize(size);
        },
        snapTo,
        close: () => setOpenRef.current(false),
        get element() {
          return panelRef.current;
        }
      }),
      [
        open,
        position,
        snapEntries,
        cancelOpenRaf,
        flushOpenComplete,
        stopSpringAnimation,
        updateSize,
        snapTo
      ]
    );

    // Handle open/close lifecycle & exit animation
    useEffect(() => {
      let closeTimer: ReturnType<typeof setTimeout> | undefined;

      const finalizeClose = () => {
        if (openRef.current) {
          return;
        }
        shouldRenderRef.current = false;
        setShouldRender(false);
        onCloseCompleteRef.current?.();
        onOpenChangeCompleteRef.current?.(false);
      };

      if (open) {
        shouldRenderRef.current = true;
        setShouldRender(true);
        pendingCloseVelocityRef.current = 0;
        if (!openCycleActiveRef.current) {
          openCycleActiveRef.current = true;
          openCompletePendingRef.current = true;
        }
        // Cancel any in-flight close spring callback so rapid close -> reopen cannot unmount the panel
        if (springTargetRef.current === 0) {
          stopSpringAnimation();
        } else {
          springOnCompleteRef.current = null;
        }
        const targetRatio = resolveTargetRatio(
          activeSnapPointRef.current,
          defaultSnapPointRef.current,
          verticalRatio
        );
        activeRatioRef.current = targetRatio;
        setActiveSnapIndex(findSnapIndexForValue(snapEntriesRef.current, targetRatio));
        const target = Math.round(getViewportSize(position) * targetRatio);
        const applyOpenTarget = () => {
          openRafRef.current = null;
          if (!openRef.current) {
            return;
          }
          const springOpen = canAnimateWithSpring();
          if (!springOpen && openCompletePendingRef.current) {
            clearOpenCompleteTimer();
            openCompleteTimerRef.current = setTimeout(flushOpenComplete, effectiveDurationRef.current);
          }
          startTransition(() => {
            if (springOpen) {
              startSpringAnimation(target, 0, flushOpenComplete);
            } else {
              updateSize(target);
            }
          });
        };
        cancelOpenRaf();
        if (typeof requestAnimationFrame === 'function') {
          openRafRef.current = requestAnimationFrame(applyOpenTarget);
        } else {
          applyOpenTarget();
        }
      } else if (shouldRenderRef.current) {
        cancelOpenRaf();
        openCycleActiveRef.current = false;
        openCompletePendingRef.current = false;
        clearOpenCompleteTimer();
        setActiveSnapIndex(findSnapIndexForValue(snapEntriesRef.current, 0));
        if (canAnimateWithSpring()) {
          if (springRafRef.current !== null && springTargetRef.current === 0) {
            springOnCompleteRef.current = finalizeClose;
          } else {
            const releaseVelocity = pendingCloseVelocityRef.current;
            pendingCloseVelocityRef.current = 0;
            startSpringAnimation(0, releaseVelocity, finalizeClose);
          }
        } else {
          stopSpringAnimation();
          updateSize(0);
          closeTimer = setTimeout(finalizeClose, effectiveDurationRef.current);
        }
      }

      return () => {
        cancelOpenRaf();
        clearOpenCompleteTimer();
        if (closeTimer !== undefined) clearTimeout(closeTimer);
      };
    }, [
      open,
      verticalRatio,
      position,
      cancelOpenRaf,
      clearOpenCompleteTimer,
      flushOpenComplete,
      canAnimateWithSpring,
      startSpringAnimation,
      stopSpringAnimation,
      updateSize
    ]);

    // Controlled activeSnapPoint transitions while open. Runs when the prop changes or
    // when a drag release / snapTo requested a settle, and compares against the drawer's
    // current internal size (not the previous prop) so the prop always wins.
    useEffect(() => {
      const prevProp = prevActiveSnapRef.current;
      prevActiveSnapRef.current = activeSnapPoint;
      const settleRequested = snapSettleRequest !== prevSnapSettleRequestRef.current;
      prevSnapSettleRequestRef.current = snapSettleRequest;
      const velocity = settleVelocityRef.current;
      settleVelocityRef.current = 0;

      if (!open || (activeSnapPoint === prevProp && !settleRequested)) {
        return;
      }
      if (dragStateRef.current.phase === 'dragging') {
        // Never yank the panel mid-drag; the release will request a settle.
        return;
      }
      if (typeof activeSnapPoint === 'number' && Number.isFinite(activeSnapPoint)) {
        const ratio = clampFraction(activeSnapPoint);
        activeRatioRef.current = ratio;
        setActiveSnapIndex(findSnapIndexForValue(snapEntries, ratio));
        const target = Math.round(getViewportSize(position) * ratio);
        if (springTargetRef.current === target) {
          return;
        }
        if (springRafRef.current === null && currentSizeRef.current === target) {
          return;
        }
        // A controlled snap change takes over any opening animation still in flight
        flushOpenComplete();
        if (canAnimateWithSpring()) {
          startSpringAnimation(target, velocity);
        } else {
          updateSize(target);
        }
      }
    }, [
      flushOpenComplete,
      activeSnapPoint,
      snapSettleRequest,
      open,
      position,
      snapEntries,
      canAnimateWithSpring,
      startSpringAnimation,
      updateSize
    ]);

    // Register in the module-level open-drawer stack (Escape / focus-trap ownership)
    useEffect(() => {
      if (!open) {
        return;
      }
      const entry: OpenDrawerEntry = {
        id: drawerId,
        depth: nestedDepth,
        trapsFocus: () => modalRef.current === true || modalRef.current === 'trap-focus'
      };
      openDrawerStack.push(entry);
      return () => {
        const idx = openDrawerStack.indexOf(entry);
        if (idx !== -1) {
          openDrawerStack.splice(idx, 1);
        }
      };
    }, [open, drawerId, nestedDepth]);

    // Ref-counted body scroll lock
    useEffect(() => {
      if (!effectiveLockScroll || !shouldRender || typeof document === 'undefined') {
        return;
      }
      acquireBodyScrollLock();
      return () => {
        releaseBodyScrollLock();
      };
    }, [effectiveLockScroll, shouldRender]);

    // Ref-counted iOS-style background wrapper scaling
    const lastScaleRequestKeyRef = useRef<string | null>(null);
    useEffect(() => {
      if (!shouldScaleBackground || reducedMotion || !open) {
        lastScaleRequestKeyRef.current = null;
        if (scaledTargetsRef.current.length > 0) {
          releaseBackgroundScale(
            drawerId,
            scaledTargetsRef.current,
            reducedMotion || !shouldScaleBackground ? 0 : effectiveDuration
          );
          if (reducedMotion || !shouldScaleBackground) {
            scaledTargetsRef.current = [];
          }
        }
        return;
      }

      const viewport = getViewportSize(position);
      const baseline = Math.max(1, Math.round(viewport * (activeRatioRef.current || 1)));
      const progress = isDragging ? clampFraction(currentSize / baseline) : 1;

      // Outside a drag the request only depends on these values; skip spring/resize frames
      // that change nothing (they would re-query the DOM and rewrite identical styles).
      const requestKey = `${backgroundScaleTarget}|${effectiveDuration}|${isDragging}|${progress}`;
      if (!isDragging && lastScaleRequestKeyRef.current === requestKey && scaledTargetsRef.current.length > 0) {
        return;
      }
      lastScaleRequestKeyRef.current = requestKey;

      scaledTargetsRef.current = updateBackgroundScale(
        drawerId,
        backgroundScaleTarget,
        { progress, durationMs: effectiveDuration, isDragging },
        scaledTargetsRef.current,
        isDragging
      );
    }, [
      shouldScaleBackground,
      backgroundScaleTarget,
      open,
      currentSize,
      isDragging,
      effectiveDuration,
      reducedMotion,
      position,
      drawerId
    ]);

    // Synchronously restore any scaled background wrapper on unmount (cancels pending timers)
    useEffect(() => {
      return () => {
        if (scaledTargetsRef.current.length > 0) {
          releaseBackgroundScale(drawerId, scaledTargetsRef.current, 0);
          scaledTargetsRef.current = [];
        }
      };
    }, [drawerId]);

    // Focus management & restoration once panel is mounted
    useEffect(() => {
      if (typeof document === 'undefined') {
        return;
      }
      if (open && shouldRender && shouldTrapFocus) {
        if (!wasFocusedOnOpenRef.current) {
          wasFocusedOnOpenRef.current = true;
          const panel = panelRef.current;
          focusedPanelRef.current = panel;
          const active = document.activeElement as HTMLElement | null;
          const opener = openerElementRef.current;
          // If a child (e.g. `autoFocus`) already took focus, restore to the original opener
          previousActiveElementRef.current =
            panel && active && panel.contains(active) && opener && !panel.contains(opener)
              ? opener
              : panel && active && panel.contains(active)
                ? null
                : active;
          const requested = initialFocusRef.current?.current ?? null;
          if (requested && panel && panel.contains(requested)) {
            requested.focus();
          } else if (!(panel && active && panel.contains(active))) {
            panel?.focus();
          }
        }
      } else if (!open && wasFocusedOnOpenRef.current) {
        wasFocusedOnOpenRef.current = false;
        const toRestore = previousActiveElementRef.current;
        previousActiveElementRef.current = null;
        if (toRestore && toRestore.isConnected) {
          toRestore.focus?.();
        }
      }
    }, [open, shouldRender, shouldTrapFocus]);

    // Restore focus if the drawer is unmounted while still open. StrictMode's simulated
    // unmount/remount runs this cleanup while the panel is still in the DOM; restoring then
    // would steal focus from an `autoFocus` child, so only restore once the panel is gone.
    useEffect(() => {
      return () => {
        const focusedPanel = focusedPanelRef.current;
        if (focusedPanel && focusedPanel.isConnected) {
          return;
        }
        if (wasFocusedOnOpenRef.current) {
          wasFocusedOnOpenRef.current = false;
          const toRestore = previousActiveElementRef.current;
          previousActiveElementRef.current = null;
          if (toRestore && toRestore.isConnected) {
            toRestore.focus?.();
          }
        }
      };
    }, []);

    // Keyboard navigation (Escape + focus trap)
    useEffect(() => {
      if (!open || typeof document === 'undefined') {
        return;
      }

      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          // Only the topmost open drawer reacts to Escape (stacked drawers close one at a time).
          // Escape during IME composition (CJK input) cancels the composition, not the drawer.
          if (
            !closeOnEscape ||
            !dismissibleRef.current ||
            event.defaultPrevented ||
            event.isComposing ||
            event.keyCode === 229 ||
            !isTopmostDrawer(drawerId)
          ) {
            return;
          }
          event.stopPropagation();
          setOpenRef.current(false);
          return;
        }

        if (
          shouldTrapFocus &&
          event.key === 'Tab' &&
          panelRef.current &&
          isTopmostModalDrawer(drawerId)
        ) {
          const panel = panelRef.current;
          const focusable = getFocusableElements(panel);
          if (focusable.length === 0) {
            event.preventDefault();
            panel.focus();
            return;
          }
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          const active = document.activeElement;
          const outsidePanel = !active || !panel.contains(active);
          if (event.shiftKey) {
            if (active === first || active === panel || outsidePanel) {
              event.preventDefault();
              last.focus();
            }
          } else if (active === last || outsidePanel) {
            event.preventDefault();
            first.focus();
          }
        }
      };

      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }, [open, closeOnEscape, shouldTrapFocus, drawerId]);

    // Viewport / virtual keyboard awareness (preserves active snap ratio)
    useEffect(() => {
      if (!keyboardAware || !open || typeof window === 'undefined') {
        return;
      }

      const handleResize = () => {
        if (dragStateRef.current.phase !== 'dragging') {
          updateSize(Math.round(getViewportSize(position) * activeRatioRef.current));
        }
      };

      window.addEventListener('resize', handleResize);
      window.visualViewport?.addEventListener('resize', handleResize);
      return () => {
        window.removeEventListener('resize', handleResize);
        window.visualViewport?.removeEventListener('resize', handleResize);
      };
    }, [keyboardAware, open, position, updateSize]);

    const finishDrag = useCallback(() => {
      const state = dragStateRef.current;
      if (state.phase === 'idle') return;

      const wasDragging = state.phase === 'dragging';
      const hasMoved = state.hasMoved;
      const finalSize = state.latestSize;
      const now = Date.now();
      const elapsed = Math.max(1, now - state.startTime);
      const staleMs = now - state.lastSampleTime;
      const avgVelocity = (finalSize - state.startSize) / elapsed;
      const releaseVelocityPxPerMs = staleMs > 120 ? 0 : (state.velocityPxPerMs || avgVelocity);

      state.phase = 'idle';
      state.activeMoveChannel = null;
      state.scrollableAncestors = [];
      setIsTracking(false);
      setIsDragging(false);

      if (!wasDragging || !hasMoved) {
        return;
      }

      const viewport = getViewportSize(position);
      const ratio = viewport > 0 ? finalSize / viewport : 0;
      const releaseVelocityPxPerSec = Math.max(
        -MAX_SPRING_VELOCITY,
        Math.min(MAX_SPRING_VELOCITY, releaseVelocityPxPerMs * 1000)
      );

      const emitDragEnd = (info: DrawerDragEndInfo) => {
        onDragEndRef.current?.(info);
      };

      // Swipe-to-dismiss (and dismissThreshold) only apply when 0 is one of the snap points
      const hasZeroSnap = normalizedSnaps[0] === 0 && dismissibleRef.current;
      const nonZeroSnaps = normalizedSnaps.filter((s) => s > 0);
      const candidates = nonZeroSnaps.length > 0 ? nonZeroSnaps : normalizedSnaps;
      const isFlickDown = releaseVelocityPxPerMs < -FLICK_VELOCITY_PX_PER_MS;
      const isFlickUp = releaseVelocityPxPerMs > FLICK_VELOCITY_PX_PER_MS;
      const sequential = fastSwipeDismissRef.current !== 'any';
      // Sequential mode: a fast flick moves to the next snap point beyond the release position
      // in the flick direction; it only dismisses when no non-zero snap point lies below.
      let flickTarget: number | null = null;
      if (sequential && isFlickDown) {
        for (let i = candidates.length - 1; i >= 0; i--) {
          if (candidates[i] > 0 && candidates[i] < ratio - SNAP_EPSILON) {
            flickTarget = candidates[i];
            break;
          }
        }
      } else if (sequential && isFlickUp) {
        for (let i = 0; i < candidates.length; i++) {
          if (candidates[i] > ratio + SNAP_EPSILON) {
            flickTarget = candidates[i];
            break;
          }
        }
        if (flickTarget === null) {
          flickTarget = candidates[candidates.length - 1];
        }
      }
      const shouldDismiss =
        hasZeroSnap &&
        !isFlickUp &&
        (ratio <= effectiveDismissThreshold || (isFlickDown && flickTarget === null));
      if (shouldDismiss) {
        const zeroIdx = originalIndexOf(0);
        emitDragEnd({
          size: finalSize,
          velocity: releaseVelocityPxPerSec,
          snapPoint: 0,
          snapIndex: zeroIdx,
          dismissed: true
        });
        activeRatioRef.current = 0;
        setActiveSnapIndex(zeroIdx >= 0 ? zeroIdx : null);
        onSnapPointChangeRef.current?.(0, zeroIdx);
        if (canAnimateWithSpring()) {
          pendingCloseVelocityRef.current = releaseVelocityPxPerSec;
          startSpringAnimation(0, releaseVelocityPxPerSec);
        } else {
          updateSize(0);
        }
        setOpenRef.current(false);
        return;
      }

      let closest = candidates[0];
      if (flickTarget !== null) {
        closest = flickTarget;
      } else if (sequential && isFlickDown) {
        // Flick toward the edge with nothing lower to land on (not dismissible): lowest snap
        closest = candidates[0];
      } else {
        let minDiff = Math.abs(ratio - closest);
        for (const candidate of candidates) {
          const diff = Math.abs(ratio - candidate);
          if (diff < minDiff) {
            minDiff = diff;
            closest = candidate;
          }
        }
      }

      const idx = originalIndexOf(closest);
      emitDragEnd({
        size: finalSize,
        velocity: releaseVelocityPxPerSec,
        snapPoint: closest,
        snapIndex: idx,
        dismissed: false
      });
      if (isSnapControlledRef.current) {
        // Controlled: report the release target, then settle onto the `activeSnapPoint`
        // the parent renders in response (or back onto the current one if unchanged).
        onSnapPointChangeRef.current?.(closest, idx);
        settleVelocityRef.current = releaseVelocityPxPerSec;
        setSnapSettleRequest((n) => n + 1);
        return;
      }
      activeRatioRef.current = closest;
      setActiveSnapIndex(idx >= 0 ? idx : null);
      const targetSize = Math.round(viewport * closest);
      if (canAnimateWithSpring()) {
        startSpringAnimation(targetSize, releaseVelocityPxPerSec);
      } else {
        updateSize(targetSize);
      }
      onSnapPointChangeRef.current?.(closest, idx);
    }, [
      position,
      normalizedSnaps,
      originalIndexOf,
      effectiveDismissThreshold,
      canAnimateWithSpring,
      startSpringAnimation,
      updateSize
    ]);

    const beginGesture = useCallback(
      (
        clientX: number,
        clientY: number,
        target: EventTarget | null,
        fromHandle: boolean,
        source: GestureSource
      ) => {
        if (!draggable || hasNestedOpenRef.current) return;
        cancelOpenRaf();
        flushOpenComplete();
        stopSpringAnimation();

        const coord = isHorizontal ? clientX : clientY;
        const initialSize = currentSizeRef.current;
        const now = Date.now();
        const ancestors =
          !fromHandle && nestedScroll
            ? getScrollableAncestors(target, panelRef.current, isHorizontal ? 'x' : 'y')
            : [];

        const immediateDrag = fromHandle || !nestedScroll || ancestors.length === 0;

        dragStateRef.current = {
          phase: immediateDrag ? 'dragging' : 'pending',
          source,
          // Touch gestures are tracked exclusively via touch events: browsers fire
          // pointermove before touchmove, and only touchmove can preventDefault scrolling.
          activeMoveChannel: source === 'touch' ? 'touch' : null,
          startCoord: coord,
          startSize: initialSize,
          latestSize: initialSize,
          startTime: now,
          lastSampleTime: now,
          lastSampleSize: initialSize,
          velocityPxPerMs: 0,
          hasMoved: false,
          scrollableAncestors: ancestors
        };

        setIsTracking(true);
        if (immediateDrag) {
          setIsDragging(true);
        }
      },
      [draggable, isHorizontal, nestedScroll, cancelOpenRaf, flushOpenComplete, stopSpringAnimation]
    );

    const moveDrag = useCallback(
      (clientX: number, clientY: number, channel: MoveChannel, nativeEvent?: TouchEvent) => {
        const state = dragStateRef.current;
        if (state.phase === 'idle' || state.phase === 'blocked') {
          return;
        }
        if (state.source === 'touch') {
          if (channel !== 'touch') {
            return;
          }
        } else {
          if (channel === 'touch') {
            return;
          }
          if (state.activeMoveChannel !== null && state.activeMoveChannel !== channel) {
            return;
          }
        }
        state.activeMoveChannel = channel;

        const coord = isHorizontal ? clientX : clientY;
        const rawDelta = coord - state.startCoord;

        if (state.phase === 'pending') {
          if (rawDelta === 0) {
            return;
          }
          if (!canDragWithScrollableAncestors(position, rawDelta, state.scrollableAncestors)) {
            state.phase = 'blocked';
            return;
          }
          state.phase = 'dragging';
          setIsDragging(true);
        }

        if (nativeEvent && nativeEvent.cancelable) {
          nativeEvent.preventDefault();
        }

        const viewport = getViewportSize(position);
        const maxSnap = normalizedSnaps[normalizedSnaps.length - 1] ?? 1;
        const maxSize = Math.round(viewport * maxSnap);

        // bottom/right grow toward negative delta; top/left grow toward positive delta
        const signedDelta = position === 'bottom' || position === 'right' ? -rawDelta : rawDelta;
        const nextSize = Math.min(maxSize, Math.max(0, state.startSize + signedDelta));

        const now = Date.now();
        const dt = Math.max(1, now - state.lastSampleTime);
        const instantVelocity = (nextSize - state.lastSampleSize) / dt;
        state.velocityPxPerMs =
          state.lastSampleTime === state.startTime
            ? instantVelocity
            : 0.7 * instantVelocity + 0.3 * state.velocityPxPerMs;
        state.lastSampleTime = now;
        state.lastSampleSize = nextSize;
        if (!state.hasMoved && rawDelta !== 0) {
          state.hasMoved = true;
          onDragStartRef.current?.();
        }
        state.latestSize = nextSize;

        updateSize(nextSize);
      },
      [position, isHorizontal, normalizedSnaps, updateSize]
    );

    const moveDragRef = useRef(moveDrag);
    const finishDragRef = useRef(finishDrag);
    moveDragRef.current = moveDrag;
    finishDragRef.current = finishDrag;

    // Attach window-level move/end listeners once per gesture (stable across re-renders)
    useEffect(() => {
      if (!isTracking || typeof window === 'undefined') {
        return;
      }

      const onPointerMove = (e: PointerEvent) =>
        moveDragRef.current(e.clientX, e.clientY, 'pointer');
      const onMouseMove = (e: MouseEvent) => moveDragRef.current(e.clientX, e.clientY, 'mouse');
      const onTouchMove = (e: TouchEvent) => {
        if (e.touches[0]) {
          moveDragRef.current(e.touches[0].clientX, e.touches[0].clientY, 'touch', e);
        }
      };
      // Mouse/pointer end events never end a touch gesture (e.g. `pointercancel` fired
      // when the browser claims the touch for panning); touch gestures end on touchend/touchcancel.
      const onMouseEnd = () => {
        if (dragStateRef.current.source !== 'touch') finishDragRef.current();
      };
      const onTouchEnd = (e: TouchEvent) => {
        if (dragStateRef.current.source !== 'touch') return;
        if (e.type === 'touchend' && e.touches && e.touches.length > 0) return;
        finishDragRef.current();
      };
      const onVisibilityChange = () => {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
          finishDragRef.current();
        }
      };

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onMouseEnd);
      window.addEventListener('pointercancel', onMouseEnd);
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseEnd);
      window.addEventListener('blur', onMouseEnd);
      window.addEventListener('touchmove', onTouchMove, { passive: false });
      window.addEventListener('touchend', onTouchEnd);
      window.addEventListener('touchcancel', onTouchEnd);
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', onVisibilityChange);
      }

      return () => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onMouseEnd);
        window.removeEventListener('pointercancel', onMouseEnd);
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseEnd);
        window.removeEventListener('blur', onMouseEnd);
        window.removeEventListener('touchmove', onTouchMove);
        window.removeEventListener('touchend', onTouchEnd);
        window.removeEventListener('touchcancel', onTouchEnd);
        if (typeof document !== 'undefined') {
          document.removeEventListener('visibilitychange', onVisibilityChange);
        }
      };
    }, [isTracking]);

    const handleBackdropClick = useCallback(() => {
      if (!effectiveBackdrop) return;
      if (onBackdropClick) {
        onBackdropClick();
      } else if (closeOnBackdropClick && dismissible) {
        setOpenRef.current(false);
      }
    }, [effectiveBackdrop, onBackdropClick, closeOnBackdropClick, dismissible]);

    if (!shouldRender) {
      return null;
    }

    // Server markup cannot measure the viewport, so the hydration render uses size 0 as well
    const renderedSize = isHydrated ? currentSize : 0;

    const sizeDimensionStyle: React.CSSProperties = isHorizontal
      ? {
          top: 0,
          bottom: 0,
          [position]: 0,
          width: `${renderedSize}px`,
          maxWidth: '100vw',
          height: '100%'
        }
      : {
          left: 0,
          right: 0,
          [position]: 0,
          height: `${renderedSize}px`,
          maxHeight: '100vh',
          width: '100%'
        };

    const borderRadiusDefault =
      position === 'bottom'
        ? '16px 16px 0 0'
        : position === 'top'
          ? '0 0 16px 16px'
          : position === 'left'
            ? '0 16px 16px 0'
            : '16px 0 0 16px';

    const handleFirst = position === 'bottom' || position === 'right';
    const isNested = parentNestedContext !== null;
    const dataState = open ? 'open' : 'closed';
    const dataDragging = isDragging ? 'true' : 'false';
    const maxNonZeroSnap = normalizedSnaps[normalizedSnaps.length - 1] ?? 1;
    const expandedRatio =
      renderedSize > 0 && typeof window !== 'undefined'
        ? renderedSize / Math.max(1, getViewportSize(position))
        : open
          ? activeRatioRef.current
          : 0;
    const isExpanded = open && maxNonZeroSnap > 0 && expandedRatio >= maxNonZeroSnap - 0.01;
    const nestedPanelStyle = open
      ? getNestedPanelStyle(position, nestedOpenDepth, reducedMotion)
      : {};
    const combinedTransform =
      nestedPanelStyle.transform && style.transform
        ? `${nestedPanelStyle.transform} ${style.transform}`
        : nestedPanelStyle.transform ?? style.transform;

    const handleElement = shouldShowHandle ? (
      <div
        ref={handleRef}
        data-testid="drawer-handle"
        data-state={dataState}
        data-dragging={dataDragging}
        data-position={position}
        aria-hidden="true"
        className={`draggable-react-drawer-handle ${handleClassName}`.trim()}
        onMouseDown={(e) => {
          if (isNested) e.stopPropagation();
          if (e.button === 0) beginGesture(e.clientX, e.clientY, e.target, true, 'mouse');
        }}
        onTouchStart={(e) => {
          if (isNested) e.stopPropagation();
          if (e.touches[0]) {
            beginGesture(e.touches[0].clientX, e.touches[0].clientY, e.target, true, 'touch');
          }
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: isHorizontal ? '0 8px' : '10px 0',
          cursor:
            draggable && !hasNestedOpen ? (isHorizontal ? 'ew-resize' : 'ns-resize') : 'default',
          touchAction: 'none',
          userSelect: 'none',
          flexShrink: 0,
          ...handleStyle
        }}
      >
        <div
          className="draggable-react-drawer-handle-bar"
          style={
            unstyled
              ? undefined
              : {
                  width: isHorizontal ? '4px' : '36px',
                  height: isHorizontal ? '36px' : '4px',
                  borderRadius: '9999px',
                  backgroundColor: '#d1d5db'
                }
          }
        />
      </div>
    ) : null;

    const disablePanelCssTransition = isDragging || isSpringAnimating;
    const sizeProperty = isHorizontal ? 'width' : 'height';
    const panelTransition = disablePanelCssTransition
      ? 'none'
      : hasNestedOpen || isNestedTransitioning
        ? `${sizeProperty} ${effectiveDuration}ms ease-in-out, transform ${effectiveDuration}ms ease-in-out`
        : `${sizeProperty} ${effectiveDuration}ms ease-in-out`;

    const content = (
      <>
        {effectiveBackdrop && (
          <div
            data-state={dataState}
            data-dragging={dataDragging}
            data-position={position}
            className={`draggable-react-drawer-backdrop ${backdropClassName}`.trim()}
            onClick={(e) => {
              if (isNested) e.stopPropagation();
              handleBackdropClick();
            }}
            onMouseDown={isNested ? (e) => e.stopPropagation() : undefined}
            onTouchStart={isNested ? (e) => e.stopPropagation() : undefined}
            style={{
              position: 'fixed',
              inset: 0,
              ...(unstyled ? null : { backgroundColor: 'rgba(0, 0, 0, 0.5)' }),
              zIndex: effectiveZIndex,
              opacity: open ? 1 : 0,
              pointerEvents: open ? undefined : 'none',
              transition: `opacity ${effectiveDuration}ms ease-in-out`,
              ...backdropStyle
            }}
            aria-hidden="true"
          />
        )}
        <div
          ref={panelRef}
          role="dialog"
          aria-modal={isFullModal ? 'true' : undefined}
          aria-hidden={!open}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          aria-describedby={ariaDescribedBy}
          data-state={dataState}
          data-dragging={dataDragging}
          data-expanded={isExpanded ? 'true' : 'false'}
          data-position={position}
          data-snap-index={activeSnapIndex !== null ? String(activeSnapIndex) : undefined}
          data-nested-open={hasNestedOpen ? 'true' : 'false'}
          tabIndex={-1}
          onMouseDown={(e) => {
            if (isNested) e.stopPropagation();
            if (!draggable || hasNestedOpenRef.current || e.button !== 0) return;
            if (
              handleRef.current &&
              e.target instanceof Node &&
              handleRef.current.contains(e.target)
            ) {
              return;
            }
            const customHandle = isHandleTarget(e.target, panelRef.current);
            if (!customHandle && (handleOnly || isInteractiveTarget(e.target, panelRef.current))) {
              return;
            }
            beginGesture(e.clientX, e.clientY, e.target, customHandle, 'mouse');
          }}
          onTouchStart={(e) => {
            if (isNested) e.stopPropagation();
            if (!draggable || hasNestedOpenRef.current || !e.touches[0]) return;
            if (
              handleRef.current &&
              e.target instanceof Node &&
              handleRef.current.contains(e.target)
            ) {
              return;
            }
            const customHandle = isHandleTarget(e.target, panelRef.current);
            if (!customHandle && (handleOnly || isInteractiveTarget(e.target, panelRef.current))) {
              return;
            }
            beginGesture(
              e.touches[0].clientX,
              e.touches[0].clientY,
              e.target,
              customHandle,
              'touch'
            );
          }}
          className={`draggable-react-drawer ${className}`.trim()}
          style={{
            position: 'fixed',
            zIndex: effectiveZIndex + 1,
            // Cosmetic defaults; `unstyled` leaves them (and the focus outline) to your CSS
            ...(unstyled
              ? null
              : {
                  backgroundColor: '#ffffff',
                  boxShadow: '0 8px 32px rgba(0, 0, 0, 0.2)',
                  borderRadius: borderRadiusDefault,
                  outline: 'none'
                }),
            display: 'flex',
            flexDirection: isHorizontal ? 'row' : 'column',
            overflow: 'hidden',
            pointerEvents: open ? undefined : 'none',
            // Without nested-scroll handoff the whole panel is a drag surface, so opt out of
            // native panning there. With nestedScroll the content must stay pannable; drags
            // are then protected by preventDefault on the non-passive touchmove listener.
            ...(draggable && !nestedScroll ? { touchAction: 'none' } : null),
            transition: panelTransition,
            ...sizeDimensionStyle,
            ...style,
            ...(nestedPanelStyle.transform
              ? {
                  transform: combinedTransform,
                  transformOrigin: style.transformOrigin ?? nestedPanelStyle.transformOrigin
                }
              : null)
          }}
        >
          {handleFirst && handleElement}
          <div style={{ flex: 1, overflow: 'auto' }}>
            <NestedDrawerContext.Provider value={nestedContextValue}>
              {children}
            </NestedDrawerContext.Provider>
          </div>
          {!handleFirst && handleElement}
        </div>
      </>
    );

    if (container && typeof document !== 'undefined') {
      return createPortal(content, container);
    }

    return content;
  }
);

Drawer.displayName = 'Drawer';

export default Drawer;
