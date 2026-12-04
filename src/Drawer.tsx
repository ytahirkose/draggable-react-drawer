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
import type { DrawerPosition, DrawerProps, DrawerRef } from './types';

const DEFAULT_SNAP_POINTS = [0, 0.25, 0.5, 0.75, 1];
const DEFAULT_SSR_VIEWPORT = 800;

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

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const selector =
    'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
  return Array.from(container.querySelectorAll<HTMLElement>(selector)).filter(
    (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true'
  );
}

const Drawer = forwardRef<DrawerRef, DrawerProps>(
  (
    {
      children,
      open,
      setOpen,
      verticalRatio = 100,
      snapPoints = DEFAULT_SNAP_POINTS,
      animationDuration = 300,
      backdrop = true,
      onBackdropClick,
      closeOnBackdropClick = true,
      closeOnEscape = true,
      keyboardAware = true,
      position = 'bottom',
      draggable = true,
      showHandle = true,
      lockScroll = true,
      dismissThreshold = 0.25,
      zIndex = 1000,
      container,
      className = '',
      style = {},
      handleClassName = '',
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
    const previousActiveElementRef = useRef<HTMLElement | null>(null);
    const dragStateRef = useRef<{
      active: boolean;
      startCoord: number;
      startSize: number;
      startTime: number;
    }>({
      active: false,
      startCoord: 0,
      startSize: 0,
      startTime: 0
    });

    const [, startTransition] = useTransition();
    const [shouldRender, setShouldRender] = useState(open);
    const [isDragging, setIsDragging] = useState(false);
    const [currentSize, setCurrentSize] = useState<number>(() =>
      open && typeof window !== 'undefined'
        ? Math.round(getViewportSize(position) * clampRatio(verticalRatio))
        : 0
    );

    const isHorizontal = position === 'left' || position === 'right';
    const effectiveDuration = prefersReducedMotion() ? 0 : Math.max(0, animationDuration);

    const normalizedSnaps = useMemo(() => {
      const valid = snapPoints
        .filter((p) => typeof p === 'number' && Number.isFinite(p))
        .map((p) => Math.min(1, Math.max(0, p)));
      return (valid.length > 0 ? valid : DEFAULT_SNAP_POINTS).slice().sort((a, b) => a - b);
    }, [snapPoints]);

    const updateSize = useCallback(
      (nextSize: number) => {
        const clamped = Math.max(0, Math.round(nextSize));
        setCurrentSize(clamped);
        onHeightChange?.(clamped);
      },
      [onHeightChange]
    );

    const snapTo = useCallback(
      (index: number) => {
        if (index < 0 || index >= normalizedSnaps.length) {
          return;
        }
        const snap = normalizedSnaps[index];
        const viewport = getViewportSize(position);
        const target = Math.round(viewport * snap);
        updateSize(target);
        onSnapPointChange?.(snap, index);
        if (snap === 0) {
          setOpen(false);
        }
      },
      [normalizedSnaps, position, updateSize, onSnapPointChange, setOpen]
    );

    useImperativeHandle(
      forwardedRef,
      () => ({
        get open() {
          return open;
        },
        setHeight: updateSize,
        snapTo,
        close: () => setOpen(false),
        get element() {
          return panelRef.current;
        }
      }),
      [open, updateSize, snapTo, setOpen]
    );

    // Handle open/close lifecycle & exit animation
    useEffect(() => {
      let rafId: number | undefined;
      let closeTimer: ReturnType<typeof setTimeout> | undefined;

      if (open) {
        setShouldRender(true);
        const target = Math.round(getViewportSize(position) * clampRatio(verticalRatio));
        rafId = requestAnimationFrame(() => {
          startTransition(() => {
            updateSize(target);
          });
        });
      } else if (shouldRender) {
        updateSize(0);
        closeTimer = setTimeout(() => {
          setShouldRender(false);
          onCloseComplete?.();
        }, effectiveDuration);
      }

      return () => {
        if (rafId !== undefined) cancelAnimationFrame(rafId);
        if (closeTimer !== undefined) clearTimeout(closeTimer);
      };
    }, [open, verticalRatio, position, effectiveDuration, shouldRender, updateSize, onCloseComplete]);

    // Body scroll lock
    useEffect(() => {
      if (!lockScroll || !shouldRender || typeof document === 'undefined') {
        return;
      }
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    }, [lockScroll, shouldRender]);

    // Focus management & restoration
    useEffect(() => {
      if (typeof document === 'undefined') {
        return;
      }
      if (open) {
        previousActiveElementRef.current = document.activeElement as HTMLElement | null;
        panelRef.current?.focus();
      } else if (previousActiveElementRef.current) {
        const toRestore = previousActiveElementRef.current;
        previousActiveElementRef.current = null;
        toRestore.focus?.();
      }
    }, [open]);

    // Keyboard navigation (Escape + focus trap)
    useEffect(() => {
      if (!open || typeof document === 'undefined') {
        return;
      }

      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape' && closeOnEscape) {
          setOpen(false);
          return;
        }

        if (event.key === 'Tab' && panelRef.current) {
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
    }, [open, closeOnEscape, setOpen]);

    // Viewport / virtual keyboard awareness
    useEffect(() => {
      if (!keyboardAware || !open || typeof window === 'undefined') {
        return;
      }

      const handleResize = () => {
        if (!dragStateRef.current.active) {
          updateSize(Math.round(getViewportSize(position) * clampRatio(verticalRatio)));
        }
      };

      window.addEventListener('resize', handleResize);
      window.visualViewport?.addEventListener('resize', handleResize);
      return () => {
        window.removeEventListener('resize', handleResize);
        window.visualViewport?.removeEventListener('resize', handleResize);
      };
    }, [keyboardAware, open, position, verticalRatio, updateSize]);

    const finishDrag = useCallback(
      (finalSize: number) => {
        if (!dragStateRef.current.active) return;
        dragStateRef.current.active = false;
        setIsDragging(false);

        const viewport = getViewportSize(position);
        const elapsed = Math.max(1, Date.now() - dragStateRef.current.startTime);
        const velocity = (finalSize - dragStateRef.current.startSize) / elapsed; // px/ms
        const ratio = viewport > 0 ? finalSize / viewport : 0;

        const hasZeroSnap = normalizedSnaps[0] === 0;
        if (hasZeroSnap && (ratio <= dismissThreshold || velocity < -0.5)) {
          updateSize(0);
          onSnapPointChange?.(0, 0);
          setOpen(false);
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

        const idx = normalizedSnaps.indexOf(closest);
        updateSize(Math.round(viewport * closest));
        onSnapPointChange?.(closest, idx);
      },
      [position, normalizedSnaps, dismissThreshold, updateSize, onSnapPointChange, setOpen]
    );

    const startDrag = useCallback(
      (clientX: number, clientY: number) => {
        if (!draggable) return;
        const coord = isHorizontal ? clientX : clientY;
        dragStateRef.current = {
          active: true,
          startCoord: coord,
          startSize: currentSize,
          startTime: Date.now()
        };
        setIsDragging(true);
      },
      [draggable, isHorizontal, currentSize]
    );

    const moveDrag = useCallback(
      (clientX: number, clientY: number) => {
        if (!dragStateRef.current.active) return;
        const viewport = getViewportSize(position);
        const maxSnap = normalizedSnaps[normalizedSnaps.length - 1] ?? 1;
        const maxSize = Math.round(viewport * maxSnap);

        const coord = isHorizontal ? clientX : clientY;
        const rawDelta = coord - dragStateRef.current.startCoord;
        // bottom/right grow toward negative delta; top/left grow toward positive delta
        const signedDelta = position === 'bottom' || position === 'right' ? -rawDelta : rawDelta;
        const nextSize = Math.min(maxSize, Math.max(0, dragStateRef.current.startSize + signedDelta));
        updateSize(nextSize);
        return nextSize;
      },
      [position, isHorizontal, normalizedSnaps, updateSize]
    );

    // Attach document-level move/end listeners while dragging
    useEffect(() => {
      if (!isDragging || typeof window === 'undefined') {
        return;
      }

      let latestSize = currentSize;

      const onPointerMove = (e: PointerEvent) => {
        const next = moveDrag(e.clientX, e.clientY);
        if (next !== undefined) latestSize = next;
      };
      const onPointerUp = () => finishDrag(latestSize);

      const onMouseMove = (e: MouseEvent) => {
        const next = moveDrag(e.clientX, e.clientY);
        if (next !== undefined) latestSize = next;
      };
      const onMouseUp = () => finishDrag(latestSize);

      const onTouchMove = (e: TouchEvent) => {
        if (e.touches[0]) {
          const next = moveDrag(e.touches[0].clientX, e.touches[0].clientY);
          if (next !== undefined) latestSize = next;
        }
      };
      const onTouchEnd = () => finishDrag(latestSize);

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
      window.addEventListener('touchmove', onTouchMove, { passive: true });
      window.addEventListener('touchend', onTouchEnd);

      return () => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
        window.removeEventListener('touchmove', onTouchMove);
        window.removeEventListener('touchend', onTouchEnd);
      };
    }, [isDragging, currentSize, moveDrag, finishDrag]);

    const handleBackdropClick = useCallback(() => {
      if (!backdrop) return;
      if (onBackdropClick) {
        onBackdropClick();
      } else if (closeOnBackdropClick) {
        setOpen(false);
      }
    }, [backdrop, onBackdropClick, closeOnBackdropClick, setOpen]);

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

    const content = (
      <>
        {backdrop && (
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
          aria-modal="true"
          aria-hidden={!open}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          aria-describedby={ariaDescribedBy}
          tabIndex={-1}
          className={`draggable-react-drawer ${className}`.trim()}
          style={{
            position: 'fixed',
            zIndex: zIndex + 1,
            backgroundColor: '#ffffff',
            boxShadow: '0 -4px 24px rgba(0, 0, 0, 0.16)',
            borderRadius: borderRadiusDefault,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            outline: 'none',
            transition: isDragging
              ? 'none'
              : `${isHorizontal ? 'width' : 'height'} ${effectiveDuration}ms ease-in-out`,
            ...sizeDimensionStyle,
            ...style
          }}
        >
          {showHandle && (
            <div
              data-testid="drawer-handle"
              className={`draggable-react-drawer-handle ${handleClassName}`.trim()}
              onMouseDown={(e) => {
                if (e.button === 0) startDrag(e.clientX, e.clientY);
              }}
              onTouchStart={(e) => {
                if (e.touches[0]) startDrag(e.touches[0].clientX, e.touches[0].clientY);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: isHorizontal ? '0 8px' : '10px 0',
                cursor: draggable ? (isHorizontal ? 'ew-resize' : 'ns-resize') : 'default',
                touchAction: 'none',
                userSelect: 'none',
                flexShrink: 0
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
          )}
          <div style={{ flex: 1, overflow: 'auto' }}>{children}</div>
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
