import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  useTransition
} from 'react';
import { createPortal } from 'react-dom';
import type { DrawerPosition, DrawerProps, DrawerRef, SpringConfig } from './types';

const DEFAULT_SNAP_POINTS = [0, 0.25, 0.5, 0.75, 1];
const DEFAULT_SSR_VIEWPORT = 800;
const DEFAULT_SPRING: Required<SpringConfig> = {
  stiffness: 260,
  damping: 26,
  mass: 1
};
const MAX_SPRING_VELOCITY = 4000;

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
  isModal: () => boolean;
}

/**
 * Module-level stack of currently open drawers (in open order). Only the topmost
 * drawer handles `Escape`, and only the topmost modal drawer traps `Tab`.
 */
const openDrawerStack: OpenDrawerEntry[] = [];
let drawerIdCounter = 0;

function isTopmostDrawer(id: number): boolean {
  return openDrawerStack.length > 0 && openDrawerStack[openDrawerStack.length - 1].id === id;
}

function isTopmostModalDrawer(id: number): boolean {
  for (let i = openDrawerStack.length - 1; i >= 0; i--) {
    if (openDrawerStack[i].isModal()) {
      return openDrawerStack[i].id === id;
    }
  }
  return false;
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

function acquireBodyScrollLock(): void {
  if (typeof document === 'undefined') {
    return;
  }
  if (scrollLockCount === 0) {
    savedBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  scrollLockCount += 1;
}

function releaseBodyScrollLock(): void {
  if (typeof document === 'undefined' || scrollLockCount === 0) {
    return;
  }
  scrollLockCount -= 1;
  if (scrollLockCount === 0) {
    document.body.style.overflow = savedBodyOverflow ?? '';
    savedBodyOverflow = null;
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
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function usePrefersReducedMotion(): boolean {
  const [reducedMotion, setReducedMotion] = useState<boolean>(getPrefersReducedMotion);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mediaQuery.matches);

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

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const selector =
    'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
  return Array.from(container.querySelectorAll<HTMLElement>(selector)).filter(
    (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true'
  );
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (typeof Element === 'undefined' || !(target instanceof Element)) {
    return false;
  }
  return Boolean(target.closest('button, a, input, textarea, select, [data-no-drag]'));
}

function isHandleTarget(target: EventTarget | null): boolean {
  if (typeof Element === 'undefined' || !(target instanceof Element)) {
    return false;
  }
  return Boolean(target.closest('.draggable-react-drawer-handle, .drawer-handle'));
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
      const isScrollMode = overflow === 'auto' || overflow === 'scroll';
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

const Drawer = forwardRef<DrawerRef, DrawerProps>(
  (
    {
      children,
      open,
      setOpen,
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
      keyboardAware = true,
      position = 'bottom',
      draggable = true,
      nestedScroll = true,
      spring = false,
      showHandle = true,
      dragHandle,
      lockScroll,
      dismissThreshold = 0.25,
      zIndex = 1000,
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
    const drawerIdRef = useRef<number | null>(null);
    if (drawerIdRef.current === null) {
      drawerIdCounter += 1;
      drawerIdRef.current = drawerIdCounter;
    }
    const modalRef = useRef(modal);
    modalRef.current = modal;

    const setOpenRef = useRef(setOpen);
    const onHeightChangeRef = useRef(onHeightChange);
    const onSnapPointChangeRef = useRef(onSnapPointChange);
    const onCloseCompleteRef = useRef(onCloseComplete);
    setOpenRef.current = setOpen;
    onHeightChangeRef.current = onHeightChange;
    onSnapPointChangeRef.current = onSnapPointChange;
    onCloseCompleteRef.current = onCloseComplete;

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
    const springTargetRef = useRef<number | null>(null);
    const springOnCompleteRef = useRef<(() => void) | null>(null);
    const pendingCloseVelocityRef = useRef(0);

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
    const effectiveBackdrop = backdrop ?? modal;
    const effectiveLockScroll = lockScroll ?? modal;
    const reducedMotion = usePrefersReducedMotion();
    const reducedMotionRef = useRef(reducedMotion);
    reducedMotionRef.current = reducedMotion;
    const effectiveDuration = reducedMotion ? 0 : Math.max(0, animationDuration);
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
    const normalizedSnaps = useMemo(() => snapEntries.map((e) => e.value), [snapEntries]);
    const originalIndexOf = useCallback(
      (value: number): number => {
        const entry = snapEntries.find((e) => e.value === value);
        return entry ? entry.index : -1;
      },
      [snapEntries]
    );

    const updateSize = useCallback((nextSize: number) => {
      const clamped = Math.max(0, Math.round(nextSize));
      currentSizeRef.current = clamped;
      setCurrentSize(clamped);
      onHeightChangeRef.current?.(clamped);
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
        stopSpringAnimation();
      };
    }, [stopSpringAnimation]);

    const snapTo = useCallback(
      (index: number) => {
        // `index` refers to the user's original `snapPoints` array (not the sorted copy)
        const entry = snapEntries.find((e) => e.index === index);
        if (!entry) {
          return;
        }
        const snap = entry.value;
        if (isSnapControlledRef.current && snap !== 0) {
          // Controlled: notify the parent and settle onto the next `activeSnapPoint` it renders
          onSnapPointChangeRef.current?.(snap, index);
          settleVelocityRef.current = 0;
          setSnapSettleRequest((n) => n + 1);
          return;
        }
        activeRatioRef.current = snap;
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
      [snapEntries, position, canAnimateWithSpring, startSpringAnimation, updateSize]
    );

    useImperativeHandle(
      forwardedRef,
      () => ({
        get open() {
          return open;
        },
        setHeight: (size: number) => {
          stopSpringAnimation();
          const viewport = getViewportSize(position);
          if (viewport > 0) {
            activeRatioRef.current = clampFraction(size / viewport);
          }
          updateSize(size);
        },
        snapTo,
        close: () => setOpenRef.current(false),
        get element() {
          return panelRef.current;
        }
      }),
      [open, position, stopSpringAnimation, updateSize, snapTo]
    );

    // Handle open/close lifecycle & exit animation
    useEffect(() => {
      let rafId: number | undefined;
      let closeTimer: ReturnType<typeof setTimeout> | undefined;

      const finalizeClose = () => {
        shouldRenderRef.current = false;
        setShouldRender(false);
        onCloseCompleteRef.current?.();
      };

      if (open) {
        shouldRenderRef.current = true;
        setShouldRender(true);
        pendingCloseVelocityRef.current = 0;
        const targetRatio = resolveTargetRatio(
          activeSnapPointRef.current,
          defaultSnapPointRef.current,
          verticalRatio
        );
        activeRatioRef.current = targetRatio;
        const target = Math.round(getViewportSize(position) * targetRatio);
        const applyOpenTarget = () => {
          startTransition(() => {
            if (canAnimateWithSpring()) {
              startSpringAnimation(target, 0);
            } else {
              updateSize(target);
            }
          });
        };
        if (typeof requestAnimationFrame === 'function') {
          rafId = requestAnimationFrame(applyOpenTarget);
        } else {
          applyOpenTarget();
        }
      } else if (shouldRenderRef.current) {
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
        if (rafId !== undefined && typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(rafId);
        }
        if (closeTimer !== undefined) clearTimeout(closeTimer);
      };
    }, [
      open,
      verticalRatio,
      position,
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
        const target = Math.round(getViewportSize(position) * ratio);
        if (springTargetRef.current === target) {
          return;
        }
        if (springRafRef.current === null && currentSizeRef.current === target) {
          return;
        }
        if (canAnimateWithSpring()) {
          startSpringAnimation(target, velocity);
        } else {
          updateSize(target);
        }
      }
    }, [
      activeSnapPoint,
      snapSettleRequest,
      open,
      position,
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
        id: drawerIdRef.current as number,
        isModal: () => modalRef.current
      };
      openDrawerStack.push(entry);
      return () => {
        const idx = openDrawerStack.indexOf(entry);
        if (idx !== -1) {
          openDrawerStack.splice(idx, 1);
        }
      };
    }, [open]);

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

    // Focus management & restoration once panel is mounted
    useEffect(() => {
      if (typeof document === 'undefined' || !modal) {
        return;
      }
      if (open && shouldRender) {
        if (!wasFocusedOnOpenRef.current) {
          wasFocusedOnOpenRef.current = true;
          previousActiveElementRef.current = document.activeElement as HTMLElement | null;
          panelRef.current?.focus();
        }
      } else if (!open && wasFocusedOnOpenRef.current) {
        wasFocusedOnOpenRef.current = false;
        const toRestore = previousActiveElementRef.current;
        previousActiveElementRef.current = null;
        toRestore?.focus?.();
      }
    }, [open, shouldRender, modal]);

    // Restore focus if the drawer is unmounted while still open
    useEffect(() => {
      return () => {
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

      const drawerId = drawerIdRef.current as number;
      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          // Only the topmost open drawer reacts to Escape (stacked drawers close one at a time)
          if (!closeOnEscape || event.defaultPrevented || !isTopmostDrawer(drawerId)) {
            return;
          }
          event.stopPropagation();
          setOpenRef.current(false);
          return;
        }

        if (modal && event.key === 'Tab' && panelRef.current && isTopmostModalDrawer(drawerId)) {
          const focusable = getFocusableElements(panelRef.current);
          if (focusable.length === 0) {
            event.preventDefault();
            panelRef.current.focus();
            return;
          }
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }
      };

      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }, [open, closeOnEscape, modal]);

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

      // Swipe-to-dismiss (and dismissThreshold) only apply when 0 is one of the snap points
      const hasZeroSnap = normalizedSnaps[0] === 0;
      if (hasZeroSnap && (ratio <= dismissThreshold || releaseVelocityPxPerMs < -0.5)) {
        activeRatioRef.current = 0;
        onSnapPointChangeRef.current?.(0, originalIndexOf(0));
        if (canAnimateWithSpring()) {
          pendingCloseVelocityRef.current = releaseVelocityPxPerSec;
          startSpringAnimation(0, releaseVelocityPxPerSec);
        } else {
          updateSize(0);
        }
        setOpenRef.current(false);
        return;
      }

      const nonZeroSnaps = normalizedSnaps.filter((s) => s > 0);
      const candidates = nonZeroSnaps.length > 0 ? nonZeroSnaps : normalizedSnaps;
      let closest = candidates[0];
      let minDiff = Math.abs(ratio - closest);
      for (const candidate of candidates) {
        const diff = Math.abs(ratio - candidate);
        if (diff < minDiff) {
          minDiff = diff;
          closest = candidate;
        }
      }

      const idx = originalIndexOf(closest);
      if (isSnapControlledRef.current) {
        // Controlled: report the release target, then settle onto the `activeSnapPoint`
        // the parent renders in response (or back onto the current one if unchanged).
        onSnapPointChangeRef.current?.(closest, idx);
        settleVelocityRef.current = releaseVelocityPxPerSec;
        setSnapSettleRequest((n) => n + 1);
        return;
      }
      activeRatioRef.current = closest;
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
      dismissThreshold,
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
        if (!draggable) return;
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
      [draggable, isHorizontal, nestedScroll, stopSpringAnimation]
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
        state.hasMoved = state.hasMoved || rawDelta !== 0;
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

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onMouseEnd);
      window.addEventListener('pointercancel', onMouseEnd);
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseEnd);
      window.addEventListener('touchmove', onTouchMove, { passive: false });
      window.addEventListener('touchend', onTouchEnd);
      window.addEventListener('touchcancel', onTouchEnd);

      return () => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onMouseEnd);
        window.removeEventListener('pointercancel', onMouseEnd);
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseEnd);
        window.removeEventListener('touchmove', onTouchMove);
        window.removeEventListener('touchend', onTouchEnd);
        window.removeEventListener('touchcancel', onTouchEnd);
      };
    }, [isTracking]);

    const handleBackdropClick = useCallback(() => {
      if (!effectiveBackdrop) return;
      if (onBackdropClick) {
        onBackdropClick();
      } else if (closeOnBackdropClick) {
        setOpenRef.current(false);
      }
    }, [effectiveBackdrop, onBackdropClick, closeOnBackdropClick]);

    if (!shouldRender) {
      return null;
    }

    const sizeDimensionStyle: React.CSSProperties = isHorizontal
      ? {
          top: 0,
          bottom: 0,
          [position]: 0,
          width: `${currentSize}px`,
          maxWidth: '100vw',
          height: '100%'
        }
      : {
          left: 0,
          right: 0,
          [position]: 0,
          height: `${currentSize}px`,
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
    const handleElement = shouldShowHandle ? (
      <div
        ref={handleRef}
        data-testid="drawer-handle"
        className={`draggable-react-drawer-handle ${handleClassName}`.trim()}
        onMouseDown={(e) => {
          if (e.button === 0) beginGesture(e.clientX, e.clientY, e.target, true, 'mouse');
        }}
        onTouchStart={(e) => {
          if (e.touches[0]) {
            beginGesture(e.touches[0].clientX, e.touches[0].clientY, e.target, true, 'touch');
          }
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: isHorizontal ? '0 8px' : '10px 0',
          cursor: draggable ? (isHorizontal ? 'ew-resize' : 'ns-resize') : 'default',
          touchAction: 'none',
          userSelect: 'none',
          flexShrink: 0,
          ...handleStyle
        }}
      >
        <div
          style={{
            width: isHorizontal ? '4px' : '36px',
            height: isHorizontal ? '36px' : '4px',
            borderRadius: '9999px',
            backgroundColor: '#d1d5db'
          }}
        />
      </div>
    ) : null;

    const disablePanelCssTransition = isDragging || isSpringAnimating;

    const content = (
      <>
        {effectiveBackdrop && (
          <div
            className={`draggable-react-drawer-backdrop ${backdropClassName}`.trim()}
            onClick={handleBackdropClick}
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(0, 0, 0, 0.5)',
              zIndex,
              opacity: open ? 1 : 0,
              transition: `opacity ${effectiveDuration}ms ease-in-out`,
              ...backdropStyle
            }}
            aria-hidden="true"
          />
        )}
        <div
          ref={panelRef}
          role="dialog"
          aria-modal={modal ? 'true' : undefined}
          aria-hidden={!open}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          aria-describedby={ariaDescribedBy}
          tabIndex={-1}
          onMouseDown={
            draggable
              ? (e) => {
                  if (e.button !== 0) return;
                  if (handleRef.current && e.target instanceof Node && handleRef.current.contains(e.target)) {
                    return;
                  }
                  const customHandle = isHandleTarget(e.target);
                  if (!customHandle && isInteractiveTarget(e.target)) {
                    return;
                  }
                  beginGesture(e.clientX, e.clientY, e.target, customHandle, 'mouse');
                }
              : undefined
          }
          onTouchStart={
            draggable
              ? (e) => {
                  if (!e.touches[0]) return;
                  if (handleRef.current && e.target instanceof Node && handleRef.current.contains(e.target)) {
                    return;
                  }
                  const customHandle = isHandleTarget(e.target);
                  if (!customHandle && isInteractiveTarget(e.target)) {
                    return;
                  }
                  beginGesture(
                    e.touches[0].clientX,
                    e.touches[0].clientY,
                    e.target,
                    customHandle,
                    'touch'
                  );
                }
              : undefined
          }
          className={`draggable-react-drawer ${className}`.trim()}
          style={{
            position: 'fixed',
            zIndex: zIndex + 1,
            backgroundColor: '#ffffff',
            boxShadow: '0 8px 32px rgba(0, 0, 0, 0.2)',
            borderRadius: borderRadiusDefault,
            display: 'flex',
            flexDirection: isHorizontal ? 'row' : 'column',
            overflow: 'hidden',
            outline: 'none',
            // Without nested-scroll handoff the whole panel is a drag surface, so opt out of
            // native panning there. With nestedScroll the content must stay pannable; drags
            // are then protected by preventDefault on the non-passive touchmove listener.
            ...(draggable && !nestedScroll ? { touchAction: 'none' } : null),
            transition: disablePanelCssTransition
              ? 'none'
              : `${isHorizontal ? 'width' : 'height'} ${effectiveDuration}ms ease-in-out`,
            ...sizeDimensionStyle,
            ...style
          }}
        >
          {handleFirst && handleElement}
          <div style={{ flex: 1, overflow: 'auto' }}>{children}</div>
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
