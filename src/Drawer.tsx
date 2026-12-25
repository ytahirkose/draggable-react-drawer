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
import { getSharedState, type SharedOpenDrawerEntry } from './sharedState';
import type {
  DrawerDragEndInfo,
  DrawerPosition,
  DrawerProps,
  DrawerRef,
  NestedDrawerContextValue,
  SnapPointInput,
  SnapPointValue,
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
/** Mouse drags at least this long (px) swallow the click the browser fires on release */
const CLICK_SUPPRESS_DISTANCE = 5;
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
  /** Normalized (clamped 0..1) snap value, resolved against the current viewport */
  value: number;
  /** Index into the user's original `snapPoints` array (or DEFAULT_SNAP_POINTS) */
  index: number;
  /** The value as the caller wrote it (`0.5`, `'148px'`, `'20rem'`) */
  raw: SnapPointValue;
}

interface DragGestureState {
  phase: GesturePhase;
  /** Input that started the gesture; touch gestures only follow `touchmove`/`touchend` */
  source: GestureSource;
  activeMoveChannel: MoveChannel | null;
  startCoord: number;
  /** Start position on the other axis */
  startCrossCoord: number;
  /** Largest distance (px) from the start along the drag axis */
  maxTravel: number;
  /** The mouse press reported the primary button, so a move without it means a lost `mouseup` */
  tracksButton: boolean;
  startSize: number;
  latestSize: number;
  startTime: number;
  lastSampleTime: number;
  lastSampleSize: number;
  velocityPxPerMs: number;
  hasMoved: boolean;
  /** The gesture stopped a running spring: a release without movement resumes it */
  interruptedAnimation: boolean;
  /** Completion callback of the interrupted spring */
  interruptedOnComplete: (() => void) | null;
  /** A controlled `activeSnapPoint` / the viewport changed during the press: applied on release */
  missedSnap: boolean;
  missedResize: boolean;
  scrollableAncestors: HTMLElement[];
  /** The touch started in content that scrolls on the other axis (e.g. a carousel) */
  crossScrollable: boolean;
  /** `Touch.identifier` of the finger that started a touch gesture (`null`: not known) */
  touchId: number | null;
}

interface TouchPoint {
  identifier: number;
  clientX: number;
  clientY: number;
}

/** The finger to follow in a touch list: the tracked one, or the first when none is tracked */
function findTrackedTouch(
  list: ArrayLike<TouchPoint> | undefined | null,
  touchId: number | null
): TouchPoint | null {
  if (!list || list.length === 0) {
    return null;
  }
  if (touchId === null) {
    return list[0] ?? null;
  }
  for (let i = 0; i < list.length; i++) {
    if (list[i]?.identifier === touchId) {
      return list[i];
    }
  }
  return null;
}

/** The finger that started a touch: the newly added one, else the first current touch */
function getStartingTouch(event: React.TouchEvent): { touch: TouchPoint; id: number | null } | null {
  const touch = event.changedTouches?.[0] ?? event.touches[0];
  if (!touch) {
    return null;
  }
  return { touch, id: typeof touch.identifier === 'number' ? touch.identifier : null };
}

type OpenDrawerEntry = SharedOpenDrawerEntry;

/**
 * Stack of currently open drawers (in open order), shared by every copy of the library on
 * the page (see `sharedState.ts`). Only the topmost drawer handles `Escape`, and only the
 * topmost focus-trapping drawer traps `Tab`. Nested depth takes precedence over registration
 * order so React's bottom-up effect execution still gives child drawers priority when mounted
 * together.
 */
function isTopmostDrawer(id: number): boolean {
  const openDrawerStack = getSharedState().openDrawers;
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
  const openDrawerStack = getSharedState().openDrawers;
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

// Anchored, backtracking-free pattern for `'148px'` / `'.5rem'` style snap points
const UNIT_SNAP_PATTERN = /^(\d+(?:\.\d+)?|\.\d+)(px|rem)$/;
const DEFAULT_ROOT_FONT_SIZE = 16;

function parseUnitSnap(value: unknown): { amount: number; unit: 'px' | 'rem' } | null {
  if (typeof value !== 'string' || value.length > 32) {
    return null;
  }
  const match = UNIT_SNAP_PATTERN.exec(value);
  if (!match) {
    return null;
  }
  const amount = Number(match[1]);
  return Number.isFinite(amount) ? { amount, unit: match[2] as 'px' | 'rem' } : null;
}

/** `true` for a finite number or a valid `'<n>px'` / `'<n>rem'` string */
function isValidSnapValue(value: unknown): value is SnapPointValue {
  return (typeof value === 'number' && Number.isFinite(value)) || parseUnitSnap(value) !== null;
}

function hasUnitSnapValue(values: readonly unknown[] | undefined): boolean {
  return Array.isArray(values) && values.some((v) => typeof v === 'string');
}

function getRootFontSize(): number {
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    !document.documentElement ||
    typeof window.getComputedStyle !== 'function'
  ) {
    return DEFAULT_ROOT_FONT_SIZE;
  }
  const size = parseFloat(window.getComputedStyle(document.documentElement).fontSize);
  return Number.isFinite(size) && size > 0 ? size : DEFAULT_ROOT_FONT_SIZE;
}

/**
 * Resolves a snap point to a viewport fraction clamped to 0..1. Numbers are fractions;
 * `'<n>px'` and `'<n>rem'` strings are divided by the viewport size (so they clamp to the
 * viewport). Returns `null` for invalid values. `getRem` is only called for `rem` values.
 */
function resolveSnapFraction(
  value: unknown,
  viewport: number,
  getRem: () => number
): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : null;
  }
  const unit = parseUnitSnap(value);
  if (!unit) {
    return null;
  }
  const px = unit.unit === 'rem' ? unit.amount * getRem() : unit.amount;
  const size = viewport > 0 ? viewport : DEFAULT_SSR_VIEWPORT;
  return Math.min(1, Math.max(0, px / size));
}

/** Memoizes `getRootFontSize()` for one resolution pass (avoids repeated style reads). */
function createRemGetter(): () => number {
  let cached: number | null = null;
  return () => {
    if (cached === null) {
      cached = getRootFontSize();
    }
    return cached;
  };
}

function buildSnapEntries(
  snapPoints: readonly unknown[] | undefined,
  viewport: number,
  getRem: () => number
): SnapEntry[] {
  const source = Array.isArray(snapPoints) ? snapPoints : DEFAULT_SNAP_POINTS;
  const entries: SnapEntry[] = [];
  source.forEach((p, index) => {
    const value = resolveSnapFraction(p, viewport, getRem);
    if (value !== null) {
      entries.push({ value, index, raw: p as SnapPointValue });
    }
  });
  const effective =
    entries.length > 0
      ? entries
      : DEFAULT_SNAP_POINTS.map((value, index) => ({ value, index, raw: value }));
  // Stable sort by value, ties resolved by original index
  return effective.slice().sort((a, b) => a.value - b.value || a.index - b.index);
}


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
  // Shared by every copy of the library, so two copies never save each other's `hidden`
  const lock = getSharedState().scrollLock;
  // Measure before hiding overflow: the classic scrollbar disappears once overflow is hidden
  const scrollbarWidth = getScrollbarWidth();
  const rootWidth = document.documentElement.getBoundingClientRect().width;
  acquireRootScrollLock();
  if (lock.count === 0) {
    const body = document.body;
    lock.savedOverflow = body.style.overflow;
    lock.savedPaddingRight = body.style.paddingRight;
    body.style.overflow = 'hidden';
    if (scrollbarWidth > 0 && !keepsScrollbarGutter(rootWidth)) {
      // Compensate for the removed scrollbar so page content does not shift horizontally
      const computedPadding =
        typeof window !== 'undefined' && typeof window.getComputedStyle === 'function'
          ? window.getComputedStyle(body).paddingRight
          : '';
      const base = lock.savedPaddingRight || computedPadding || '0px';
      body.style.paddingRight = `calc(${base} + ${scrollbarWidth}px)`;
    }
  }
  lock.count += 1;
}

/** `scrollbar-gutter: stable` keeps the scrollbar's space after locking, so nothing shifts. */
function keepsScrollbarGutter(widthBeforeLock: number): boolean {
  const root = document.documentElement;
  const gutter = window.getComputedStyle?.(root).getPropertyValue('scrollbar-gutter') ?? '';
  // WebKit drops the gutter when `::-webkit-scrollbar` is styled, so check the width as well
  return gutter.startsWith('stable') && root.getBoundingClientRect().width === widthBeforeLock;
}

/**
 * `body { overflow: hidden }` only stops the page from scrolling while `<html>` has no overflow of
 * its own. With `html { overflow-y: scroll }` (or `auto`) the root element has to be locked too.
 */
function acquireRootScrollLock(): void {
  const shared = getSharedState();
  const lock = (shared.rootScrollLock ??= { count: 0, savedOverflowY: null });
  if (lock.count === 0 && typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    const root = document.documentElement;
    const overflowY = window.getComputedStyle(root).overflowY;
    if (overflowY === 'scroll' || overflowY === 'auto') {
      lock.savedOverflowY = root.style.overflowY;
      root.style.overflowY = 'hidden';
    }
  }
  lock.count += 1;
}

function releaseRootScrollLock(): void {
  const lock = getSharedState().rootScrollLock;
  if (!lock || lock.count <= 0) {
    return;
  }
  lock.count -= 1;
  if (lock.count === 0 && lock.savedOverflowY !== null) {
    document.documentElement.style.overflowY = lock.savedOverflowY;
    lock.savedOverflowY = null;
  }
}

function releaseBodyScrollLock(): void {
  const lock = getSharedState().scrollLock;
  if (typeof document === 'undefined' || !document.body || lock.count <= 0) {
    return;
  }
  releaseRootScrollLock();
  lock.count -= 1;
  if (lock.count === 0) {
    document.body.style.overflow = lock.savedOverflow ?? '';
    document.body.style.paddingRight = lock.savedPaddingRight ?? '';
    lock.savedOverflow = null;
    lock.savedPaddingRight = null;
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
  const visual = window.visualViewport;
  if (visual?.height) {
    // `height` shrinks when the user pinch-zooms; `scale` undoes that so only the keyboard counts
    return visual.height * (visual.scale || 1);
  }
  return window.innerHeight || DEFAULT_SSR_VIEWPORT;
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

/** The snap value that decides the open size: controlled, then default, else `null`. */
function pickTargetSnapValue(
  activeSnapPoint: SnapPointInput | null | undefined,
  defaultSnapPoint: SnapPointInput | undefined
): SnapPointValue | null {
  if (isValidSnapValue(activeSnapPoint)) {
    return activeSnapPoint;
  }
  if (isValidSnapValue(defaultSnapPoint)) {
    return defaultSnapPoint;
  }
  return null;
}

function resolveTargetRatio(
  activeSnapPoint: SnapPointInput | null | undefined,
  defaultSnapPoint: SnapPointInput | undefined,
  verticalRatio: number,
  viewport: number,
  getRem: () => number
): number {
  const target = pickTargetSnapValue(activeSnapPoint, defaultSnapPoint);
  if (target !== null) {
    return resolveSnapFraction(target, viewport, getRem) ?? clampRatio(verticalRatio);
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
 * `false` when `el` is not rendered (`display: none` on it or an ancestor up to `container`, or
 * `visibility: hidden` / `collapse`). Browsers ignore `focus()` on such elements, so the focus
 * trap must not pick them as the first / last tabbable. Uses `checkVisibility()` where supported.
 */
function isRendered(el: HTMLElement, container: HTMLElement): boolean {
  const withCheck = el as HTMLElement & {
    checkVisibility?: (options?: {
      visibilityProperty?: boolean;
      checkVisibilityCSS?: boolean;
    }) => boolean;
  };
  if (typeof withCheck.checkVisibility === 'function') {
    // `checkVisibilityCSS` is the older name of `visibilityProperty` (Chrome < 121, Firefox < 122)
    return withCheck.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true });
  }
  if (typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') {
    return true;
  }
  const own = window.getComputedStyle(el);
  if (own.visibility === 'hidden' || own.visibility === 'collapse') {
    return false;
  }
  let current: HTMLElement | null = el;
  while (current && current !== container) {
    if (window.getComputedStyle(current).display === 'none') {
      return false;
    }
    current = current.parentElement;
  }
  return true;
}

function isSameRadioGroup(a: Element, b: Element): boolean {
  const x = a as HTMLInputElement;
  const y = b as HTMLInputElement;
  return (
    x.tagName === 'INPUT' &&
    y.tagName === 'INPUT' &&
    x.type === 'radio' &&
    y.type === 'radio' &&
    x.name !== '' &&
    x.name === y.name &&
    x.form === y.form
  );
}

/** A radio group is one tab stop: with a checked radio, only that one can be reached by `Tab`. */
function isTabStop(el: HTMLElement, all: HTMLElement[]): boolean {
  if (!isSameRadioGroup(el, el) || (el as HTMLInputElement).checked) {
    return true;
  }
  return !all.some((other) => (other as HTMLInputElement).checked && isSameRadioGroup(el, other));
}

/** Focused element as seen from the tree (document or shadow root) that contains `node`. */
function getActiveElementFor(node: Node): HTMLElement | null {
  const root = node.getRootNode() as Document | ShadowRoot;
  return ((root.activeElement !== undefined ? root : document).activeElement ??
    null) as HTMLElement | null;
}

/** Focused element, looking into open shadow roots (`document.activeElement` stops at the host). */
function getDeepActiveElement(): HTMLElement | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active as HTMLElement | null;
}

/** `container.contains(node)` that also follows `node` out of shadow roots. */
function containsDeep(container: Node, node: Node | null): boolean {
  let current: Node | null = node;
  while (current) {
    if (container.contains(current)) {
      return true;
    }
    current = (current.getRootNode() as Partial<ShadowRoot>).host ?? null;
  }
  return false;
}

/**
 * Where each focus-trapping panel returns focus. When a drawer is opened from a button inside
 * another drawer that closes at the same time, that button is gone later; the second drawer
 * then returns focus to the first one's opener.
 */
const returnTargets = new WeakMap<Element, HTMLElement | null>();

function returnFocus(target: HTMLElement | null, fallback: HTMLElement | null): void {
  const usable = target?.isConnected && !target.closest?.('.draggable-react-drawer[data-state="closed"]');
  const next = usable ? target : fallback ?? target;
  if (next?.isConnected) {
    next.focus?.();
  }
}

/** Swallows the click that follows a mouse drag (it would hit the row or label under the pointer). */
function suppressNextClick(): void {
  const stop = () => {
    window.removeEventListener('click', onClick, true);
    window.removeEventListener('mousedown', stop, true);
  };
  const onClick = (event: MouseEvent) => {
    stop();
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  window.addEventListener('click', onClick, true);
  window.addEventListener('mousedown', stop, true);
  // Browsers dispatch that click right after `mouseup`; anything later is a new click
  setTimeout(stop, 0);
}

/** First and last rendered tabbable descendants (scanning only from the two ends). */
function getTabBoundaries(container: HTMLElement): { first: HTMLElement; last: HTMLElement } | null {
  const focusable = getFocusableElements(container);
  let first: HTMLElement | null = null;
  for (let i = 0; i < focusable.length; i++) {
    if (isTabStop(focusable[i], focusable) && isRendered(focusable[i], container)) {
      first = focusable[i];
      break;
    }
  }
  if (!first) {
    return null;
  }
  for (let i = focusable.length - 1; i >= 0; i--) {
    if (isTabStop(focusable[i], focusable) && isRendered(focusable[i], container)) {
      return { first, last: focusable[i] };
    }
  }
  return { first, last: first };
}

/**
 * `target.closest(selector)`, ignoring matches that are ancestors of `boundary` (the panel).
 * Ancestors of the panel (for example an inline drawer rendered inside a link or a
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
  // Skip only matches that wrap the panel itself. Matches outside the panel DOM that do not
  // contain it are React children portaled out of the panel (popovers, selects) and still count.
  if (!match || (boundary && match !== boundary && match.contains(boundary))) {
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
    return (
      rawDelta > 0 &&
      ancestors.every((el) => {
        const isRtl =
          typeof window !== 'undefined' &&
          typeof window.getComputedStyle === 'function' &&
          window.getComputedStyle(el).direction === 'rtl';
        return isRtl
          ? Math.abs(el.scrollLeft) + el.clientWidth >= el.scrollWidth - 1
          : el.scrollLeft <= 0;
      })
    );
  }
  // position === 'left'
  return (
    rawDelta < 0 &&
    ancestors.every((el) => {
      const isRtl =
        typeof window !== 'undefined' &&
        typeof window.getComputedStyle === 'function' &&
        window.getComputedStyle(el).direction === 'rtl';
      return isRtl
        ? Math.abs(el.scrollLeft) <= 1
        : el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;
    })
  );
}

/**
 * Index of the snap entry written as `raw` (exact match, so `'148px'` and a fraction that
 * happens to resolve to the same size stay distinct), else the entry closest to `value`.
 */
function findSnapIndex(
  entries: readonly SnapEntry[],
  raw: SnapPointValue | null,
  value: number
): number | null {
  if (raw !== null) {
    let rawMatch: SnapEntry | null = null;
    for (const entry of entries) {
      if (entry.raw === raw && (!rawMatch || entry.index < rawMatch.index)) {
        rawMatch = entry;
      }
    }
    if (rawMatch) {
      return rawMatch.index;
    }
  }
  return findSnapIndexForValue(entries, value);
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

/**
 * Accessible draggable drawer / bottom sheet. Controlled: pass `open` and `onOpenChange` (or
 * `setOpen`). One component, no compound parts.
 *
 * @example
 * const [open, setOpen] = useState(false);
 * <Drawer open={open} onOpenChange={setOpen} snapPoints={[0, '160px', 1]} aria-label="Details">
 *   <p>Content</p>
 * </Drawer>
 */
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
    /** Used when `previousActiveElementRef` no longer exists; see `returnTargets` */
    const fallbackReturnRef = useRef<HTMLElement | null>(null);
    const wasFocusedOnOpenRef = useRef(false);
    /** Panel node that received focus management on open (survives StrictMode ref detaching) */
    const focusedPanelRef = useRef<HTMLDivElement | null>(null);
    const drawerIdRef = useRef<number | null>(null);
    if (drawerIdRef.current === null) {
      const shared = getSharedState();
      shared.nextId += 1;
      drawerIdRef.current = shared.nextId;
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
      openerElementRef.current = getDeepActiveElement();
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

    // Resolved once (lazily) so `rem` snap points do not read computed styles on every render
    const initialRatioRef = useRef<number | null>(null);
    if (initialRatioRef.current === null) {
      initialRatioRef.current = resolveTargetRatio(
        activeSnapPoint,
        defaultSnapPoint,
        verticalRatio,
        getViewportSize(position),
        createRemGetter()
      );
    }
    const initialRatio = initialRatioRef.current;
    const activeRatioRef = useRef<number>(initialRatio);
    // The snap value (as written by the caller) the drawer rests on, or `null` for a free size
    // (`verticalRatio`, `setHeight`). `px` / `rem` values are re-resolved when the viewport changes.
    const activeSnapRawRef = useRef<SnapPointValue | null>(
      pickTargetSnapValue(activeSnapPoint, defaultSnapPoint)
    );
    const prevActiveSnapRef = useRef<SnapPointInput | null | undefined>(activeSnapPoint);
    // Controlled mode: a valid `activeSnapPoint` (number or px/rem string) owns the resting snap point.
    const isSnapControlled = isValidSnapValue(activeSnapPoint);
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
    /** Current velocity (px/s) of the running spring */
    const springVelocityRef = useRef(0);
    const springOnCompleteRef = useRef<(() => void) | null>(null);
    const pendingCloseVelocityRef = useRef(0);
    const scaledTargetsRef = useRef<HTMLElement[]>([]);

    const dragStateRef = useRef<DragGestureState>({
      phase: 'idle',
      source: 'mouse',
      activeMoveChannel: null,
      startCoord: 0,
      startCrossCoord: 0,
      maxTravel: 0,
      tracksButton: false,
      startSize: 0,
      latestSize: 0,
      startTime: 0,
      lastSampleTime: 0,
      lastSampleSize: 0,
      velocityPxPerMs: 0,
      hasMoved: false,
      interruptedAnimation: false,
      interruptedOnComplete: null,
      missedSnap: false,
      missedResize: false,
      scrollableAncestors: [],
      crossScrollable: false,
      touchId: null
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
    const snapHasUnits = useMemo(() => hasUnitSnapValue(snapPointsRef.current), [snapKey]);
    // Fraction-only arrays do not depend on the viewport, so they are resolved once
    const staticSnapEntries = useMemo(
      () => buildSnapEntries(snapPointsRef.current, DEFAULT_SSR_VIEWPORT, () => DEFAULT_ROOT_FONT_SIZE),
      [snapKey]
    );
    const snapCacheRef = useRef<{ key: string; viewport: number; entries: SnapEntry[] } | null>(null);
    // Cleared on resize so `rem` entries follow root font-size changes (fluid typography, user
    // font settings) even when the drawer's axis size stays the same.
    const invalidateSnapCache = useCallback(() => {
      snapCacheRef.current = null;
    }, []);
    /**
     * Snap entries resolved for `viewport` (default: the current viewport). Arrays with px / rem
     * values are cached per viewport size, so drag frames never re-read computed styles.
     */
    const getSnapEntries = useCallback(
      (viewport?: number): SnapEntry[] => {
        if (!snapHasUnits) {
          return staticSnapEntries;
        }
        const size = viewport ?? getViewportSize(position);
        const cache = snapCacheRef.current;
        if (cache && cache.key === snapKey && cache.viewport === size) {
          return cache.entries;
        }
        const entries = buildSnapEntries(snapPointsRef.current, size, createRemGetter());
        snapCacheRef.current = { key: snapKey, viewport: size, entries };
        return entries;
      },
      [snapHasUnits, staticSnapEntries, snapKey, position]
    );
    const getSnapEntriesRef = useRef(getSnapEntries);
    getSnapEntriesRef.current = getSnapEntries;
    const [activeSnapIndex, setActiveSnapIndex] = useState<number | null>(() =>
      findSnapIndex(getSnapEntries(), activeSnapRawRef.current, initialRatio)
    );
    // Dev-only: name snap point values the runtime ignores (e.g. '-10px', '1e2px', '50%', NaN)
    // or clamps (numbers outside 0..1, usually pixels meant as '400px')
    const warnedSnapKeyRef = useRef<string | null>(null);
    useEffect(() => {
      if (!isDevEnvironment()) {
        return;
      }
      const values: unknown[] = Array.isArray(snapPointsRef.current) ? [...snapPointsRef.current] : [];
      if (activeSnapPoint !== null && activeSnapPoint !== undefined) values.push(activeSnapPoint);
      if (defaultSnapPoint !== undefined) values.push(defaultSnapPoint);
      const invalid = values.filter((v) => !isValidSnapValue(v));
      const outOfRange = values.filter((v) => typeof v === 'number' && Number.isFinite(v) && (v < 0 || v > 1));
      const key = `${snapKey}#${String(activeSnapPoint)}#${String(defaultSnapPoint)}`;
      if ((invalid.length === 0 && outOfRange.length === 0) || warnedSnapKeyRef.current === key) {
        return;
      }
      warnedSnapKeyRef.current = key;
      const format = (list: unknown[]) =>
        Array.from(new Set(list)).map((v) => (typeof v === 'string' ? JSON.stringify(v) : String(v))).join(', ');
      if (invalid.length > 0) {
        console.warn(
          `[draggable-react-drawer] Ignoring invalid snap point value(s): ${format(invalid)}. ` +
            "Use fractions (0 to 1) or '<n>px' / '<n>rem' strings with a plain non-negative number."
        );
      }
      if (outOfRange.length > 0) {
        console.warn(
          `[draggable-react-drawer] Snap point number(s) ${format(outOfRange)} lie outside 0..1 and are ` +
            "clamped (numbers are viewport fractions). For a fixed size use a string such as '400px'."
        );
      }
    }, [snapKey, activeSnapPoint, defaultSnapPoint]);

    // Keep `data-snap-index` / `activeSnapIndex` in sync when `snapPoints` change while open
    // (the drawer keeps its size; only the index mapping is recomputed).
    const prevSnapKeyRef = useRef(snapKey);
    useEffect(() => {
      if (prevSnapKeyRef.current === snapKey) {
        return;
      }
      prevSnapKeyRef.current = snapKey;
      if (openRef.current) {
        setActiveSnapIndex(
          findSnapIndex(getSnapEntries(), activeSnapRawRef.current, activeRatioRef.current)
        );
      }
    }, [snapKey, getSnapEntries]);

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

        springVelocityRef.current = velocityPx;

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

          springVelocityRef.current = velocityPx;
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
        const viewport = getViewportSize(position);
        const entry = getSnapEntries(viewport).find((e) => e.index === index);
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
        activeSnapRawRef.current = entry.raw;
        setActiveSnapIndex(index);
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
        getSnapEntries,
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
            activeSnapRawRef.current = null;
            setActiveSnapIndex(findSnapIndexForValue(getSnapEntries(viewport), nextRatio));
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
        getSnapEntries,
        cancelOpenRaf,
        flushOpenComplete,
        stopSpringAnimation,
        updateSize,
        snapTo
      ]
    );

    /**
     * `true` when a touchstart belongs to a touch gesture that is still running (a second
     * finger), which must not restart it. When the tracked finger is no longer down, its
     * touchend never reached `window` (e.g. its target was removed from the DOM): that orphaned
     * gesture is ended normally (`onDragEnd` stays paired) and the new touch may start a drag.
     */
    const gestureStartEventRef = useRef<Event | null>(null);
    const ignoreTouchStart = (e: React.TouchEvent): boolean => {
      const state = dragStateRef.current;
      if (state.phase !== 'idle' && state.source === 'touch') {
        // The event that started this gesture, bubbling from the handle to the panel
        if (gestureStartEventRef.current === e.nativeEvent || state.touchId === null) {
          return true;
        }
        // Browsers reuse identifiers (a lone finger is always 0 in Chrome on Android): a tracked
        // id that has just started again is a new finger, so the old one is gone.
        if (
          findTrackedTouch(e.touches, state.touchId) &&
          !findTrackedTouch(e.changedTouches, state.touchId)
        ) {
          return true;
        }
        finishDragRef.current();
      }
      gestureStartEventRef.current = e.nativeEvent;
      return false;
    };

    // Closed (prop, Escape, backdrop, `close()`) while a gesture is in progress: end the gesture
    // without snapping, so later pointer moves cannot resize the closing panel and the release
    // does not report a snap point for a closed drawer. `onDragEnd` still pairs with
    // `onDragStart` (reported as a dismissal).
    useEffect(() => {
      if (open) {
        return;
      }
      const state = dragStateRef.current;
      if (state.phase === 'idle') {
        return;
      }
      const moved = state.phase === 'dragging' && state.hasMoved;
      const size = state.latestSize;
      state.phase = 'idle';
      state.activeMoveChannel = null;
      state.scrollableAncestors = [];
      state.touchId = null;
      setIsTracking(false);
      setIsDragging(false);
      if (moved) {
        const zeroEntry = getSnapEntriesRef.current().find((entry) => entry.value === 0);
        onDragEndRef.current?.({
          size,
          velocity: 0,
          snapPoint: 0,
          snapIndex: zeroEntry ? zeroEntry.index : -1,
          dismissed: true
        });
      }
    }, [open]);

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
        const openViewport = getViewportSize(position);
        const targetRaw = pickTargetSnapValue(activeSnapPointRef.current, defaultSnapPointRef.current);
        const targetRatio = resolveTargetRatio(
          activeSnapPointRef.current,
          defaultSnapPointRef.current,
          verticalRatio,
          openViewport,
          createRemGetter()
        );
        activeRatioRef.current = targetRatio;
        activeSnapRawRef.current = targetRaw;
        setActiveSnapIndex(
          findSnapIndex(getSnapEntriesRef.current(openViewport), targetRaw, targetRatio)
        );
        const applyOpenTarget = () => {
          openRafRef.current = null;
          if (!openRef.current) {
            return;
          }
          // Read the ratio now: a controlled `activeSnapPoint` change in the meantime updates it
          const target = Math.round(getViewportSize(position) * activeRatioRef.current);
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
        setActiveSnapIndex(findSnapIndexForValue(getSnapEntriesRef.current(), 0));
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
        // Never yank the panel mid-drag; the release settles onto the new snap point.
        dragStateRef.current.missedSnap = true;
        return;
      }
      if (isValidSnapValue(activeSnapPoint)) {
        const viewport = getViewportSize(position);
        const ratio = resolveSnapFraction(activeSnapPoint, viewport, createRemGetter()) ?? 1;
        activeRatioRef.current = ratio;
        activeSnapRawRef.current = activeSnapPoint;
        setActiveSnapIndex(findSnapIndex(getSnapEntries(viewport), activeSnapPoint, ratio));
        const target = Math.round(viewport * ratio);
        if (springTargetRef.current === target) {
          return;
        }
        if (springRafRef.current === null && currentSizeRef.current === target) {
          return;
        }
        if (openRafRef.current !== null) {
          // Opened and re-targeted in the same commit: the pending opening frame reads
          // `activeRatioRef` when it fires, so it animates 0 -> new target and reports
          // `onOpenChangeComplete(true)` when that settles.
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
      getSnapEntries,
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
      const openDrawerStack = getSharedState().openDrawers;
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
          scaledTargetsRef.current = [];
        }
        return;
      }

      const viewport = getViewportSize(position);
      const baseline = Math.max(1, Math.round(viewport * (activeRatioRef.current || 1)));
      const progress = isDragging ? clampFraction(currentSize / baseline) : 1;

      // Outside a drag the request only depends on these values; skip spring/resize frames
      // that change nothing (they would re-query the DOM and rewrite identical styles).
      const requestKey = `${backgroundScaleTarget}|${effectiveDuration}|${isDragging}|${progress}`;
      // A replaced wrapper (keyed remount, route transition) is picked up on the next frame.
      if (
        !isDragging &&
        lastScaleRequestKeyRef.current === requestKey &&
        scaledTargetsRef.current.length > 0 &&
        scaledTargetsRef.current.every((el) => el.isConnected)
      ) {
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
        const panel = panelRef.current;
        const active = getDeepActiveElement();
        const activeInside = Boolean(panel && containsDeep(panel, active));
        const focusPanel = () => {
          const requested = initialFocusRef.current?.current ?? null;
          if (requested && panel && containsDeep(panel, requested)) {
            requested.focus();
          } else if (!activeInside) {
            panel?.focus();
          }
        };
        if (!wasFocusedOnOpenRef.current) {
          wasFocusedOnOpenRef.current = true;
          focusedPanelRef.current = panel;
          const opener = openerElementRef.current;
          // If a child (e.g. `autoFocus`) already took focus, restore to the original opener
          const previous = !activeInside
            ? active
            : panel && opener && !containsDeep(panel, opener)
              ? opener
              : null;
          previousActiveElementRef.current = previous;
          const openerPanel = previous?.closest?.('.draggable-react-drawer');
          fallbackReturnRef.current = (openerPanel && returnTargets.get(openerPanel)) || null;
          if (panel) {
            returnTargets.set(panel, previous);
          }
          focusPanel();
        } else if (panel && focusedPanelRef.current !== panel) {
          // `container` changed while open (e.g. `mounted ? document.body : null` with a drawer
          // that starts open): React built a new panel and focus was lost with the old one.
          focusedPanelRef.current = panel;
          returnTargets.set(panel, previousActiveElementRef.current);
          if (!active || active === document.body) {
            focusPanel();
          }
        }
      } else if (!open && wasFocusedOnOpenRef.current) {
        wasFocusedOnOpenRef.current = false;
        const toRestore = previousActiveElementRef.current;
        previousActiveElementRef.current = null;
        // A drawer mounted already open in the same commit has taken focus: leave it there
        const panel = panelRef.current;
        const active = getDeepActiveElement();
        const otherPanel = active?.closest?.('.draggable-react-drawer[data-state="open"]');
        if (otherPanel && otherPanel !== panel && !hasNestedOpenRef.current && !otherPanel.contains(toRestore)) {
          return;
        }
        returnFocus(toRestore, fallbackReturnRef.current);
      } else if (!open) {
        // Non-trapping drawer closed while focus is inside it: the panel becomes `aria-hidden`
        // during the exit animation and is then removed, which would drop focus to <body>.
        // Return focus to the opener; focus elsewhere on the page is left alone.
        const panel = panelRef.current;
        const active = getDeepActiveElement();
        const opener = openerElementRef.current;
        if (
          panel &&
          active &&
          containsDeep(panel, active) &&
          opener &&
          opener !== document.body &&
          opener.isConnected &&
          !containsDeep(panel, opener)
        ) {
          // The page may have scrolled while the non-modal drawer was open: do not jump back
          opener.focus?.({ preventScroll: true });
        }
      }
    }, [open, shouldRender, shouldTrapFocus, container]);

    // Restore focus if the drawer is unmounted (or its effects are torn down, e.g. React
    // `<Activity mode="hidden">`) while still open. StrictMode's simulated unmount/remount runs
    // this cleanup and the setup again synchronously with the panel still in the DOM; restoring
    // then would steal focus from an `autoFocus` child, so a connected panel defers the restore
    // to a microtask that is skipped when the effect has been set up again.
    const restoreEffectAliveRef = useRef(false);
    useEffect(() => {
      restoreEffectAliveRef.current = true;
      const restore = () => {
        if (!wasFocusedOnOpenRef.current) {
          return;
        }
        wasFocusedOnOpenRef.current = false;
        const toRestore = previousActiveElementRef.current;
        previousActiveElementRef.current = null;
        returnFocus(toRestore, fallbackReturnRef.current);
      };
      return () => {
        restoreEffectAliveRef.current = false;
        const focusedPanel = focusedPanelRef.current;
        if (!focusedPanel || !focusedPanel.isConnected) {
          restore();
          return;
        }
        const later =
          typeof queueMicrotask === 'function'
            ? queueMicrotask
            : (fn: () => void) => void Promise.resolve().then(fn);
        later(() => {
          // Skip when app code already moved focus elsewhere in the same commit (e.g. the
          // newly shown route focused an input); main restored synchronously, before that.
          const active = typeof document !== 'undefined' ? getDeepActiveElement() : null;
          const focusMovedElsewhere =
            active !== null && active !== document.body && !containsDeep(focusedPanel, active);
          if (!restoreEffectAliveRef.current && !focusMovedElsewhere) {
            restore();
          }
        });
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
          const boundaries = getTabBoundaries(panel);
          if (!boundaries) {
            event.preventDefault();
            panel.focus();
            return;
          }
          const { first, last } = boundaries;
          const active = getActiveElementFor(panel);
          const outsidePanel = !active || !panel.contains(active);
          if (event.shiftKey) {
            if (outsidePanel || active === first || active === panel || isSameRadioGroup(active, first)) {
              event.preventDefault();
              last.focus();
            }
          } else if (outsidePanel || active === last || isSameRadioGroup(active, last)) {
            event.preventDefault();
            first.focus();
          }
        }
      };

      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }, [open, closeOnEscape, shouldTrapFocus, drawerId]);

    // Viewport / virtual keyboard awareness: keeps the active snap ratio, or the active px / rem
    // size (clamped to the new viewport). Resize bursts are batched into one update per frame.
    useEffect(() => {
      if (!keyboardAware || !open || typeof window === 'undefined') {
        return;
      }

      let frame: number | null = null;
      const applyResize = () => {
        frame = null;
        if (dragStateRef.current.phase === 'dragging') {
          dragStateRef.current.missedResize = true;
          return;
        }
        const viewport = getViewportSize(position);
        invalidateSnapCache();
        const raw = activeSnapRawRef.current;
        if (typeof raw === 'string') {
          const ratio = resolveSnapFraction(raw, viewport, createRemGetter());
          if (ratio !== null) {
            activeRatioRef.current = ratio;
          }
        } else if (raw === null) {
          // Free size (verticalRatio / setHeight): px / rem points may have moved onto or off it
          setActiveSnapIndex(
            findSnapIndexForValue(getSnapEntriesRef.current(viewport), activeRatioRef.current)
          );
        }
        const target = Math.round(viewport * activeRatioRef.current);
        if (openRafRef.current !== null) {
          return; // the pending opening frame reads the new viewport and ratio
        }
        if (springRafRef.current !== null) {
          // Redirect the running spring; it would overwrite the size and settle on the old target
          startSpringAnimation(target, springVelocityRef.current, springOnCompleteRef.current ?? undefined);
        } else {
          updateSize(target);
        }
      };
      const handleResize = () => {
        if (typeof requestAnimationFrame !== 'function') {
          applyResize();
        } else if (frame === null) {
          frame = requestAnimationFrame(applyResize);
        }
      };

      window.addEventListener('resize', handleResize);
      window.visualViewport?.addEventListener('resize', handleResize);
      return () => {
        if (frame !== null && typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(frame);
        }
        window.removeEventListener('resize', handleResize);
        window.visualViewport?.removeEventListener('resize', handleResize);
      };
    }, [keyboardAware, open, position, updateSize, startSpringAnimation, invalidateSnapCache]);

    /** Animate to the active snap point (`fromProp`: re-read the controlled `activeSnapPoint`). */
    const settleOnActiveSnap = useCallback(
      (fromProp: boolean, onComplete?: () => void) => {
        const viewport = getViewportSize(position);
        invalidateSnapCache();
        const entries = getSnapEntriesRef.current(viewport);
        const prop = activeSnapPointRef.current;
        const raw = fromProp && isValidSnapValue(prop) ? prop : activeSnapRawRef.current;
        if (raw !== null) {
          activeRatioRef.current =
            resolveSnapFraction(raw, viewport, createRemGetter()) ?? activeRatioRef.current;
          activeSnapRawRef.current = raw;
          setActiveSnapIndex(findSnapIndex(entries, raw, activeRatioRef.current));
        } else {
          setActiveSnapIndex(findSnapIndexForValue(entries, activeRatioRef.current));
        }
        const target = Math.round(viewport * activeRatioRef.current);
        if (canAnimateWithSpring()) {
          startSpringAnimation(target, 0, onComplete);
        } else {
          updateSize(target);
          onComplete?.();
        }
      },
      [position, invalidateSnapCache, canAnimateWithSpring, startSpringAnimation, updateSize]
    );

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

      const viewport = getViewportSize(position);

      if (!wasDragging || !hasMoved) {
        if ((state.missedSnap || state.missedResize) && openRef.current) {
          settleOnActiveSnap(state.missedSnap, state.interruptedOnComplete ?? undefined);
          return;
        }
        // A tap must not leave the panel where it stopped the animation, between two snap points
        if (state.interruptedAnimation && springRafRef.current === null) {
          const target = openRef.current ? Math.round(viewport * activeRatioRef.current) : 0;
          startSpringAnimation(target, 0, state.interruptedOnComplete ?? undefined);
        }
        return;
      }

      const ratio = viewport > 0 ? finalSize / viewport : 0;
      if (state.tracksButton && state.maxTravel >= CLICK_SUPPRESS_DISTANCE) {
        suppressNextClick();
      }

      const releaseVelocityPxPerSec = Math.max(
        -MAX_SPRING_VELOCITY,
        Math.min(MAX_SPRING_VELOCITY, releaseVelocityPxPerMs * 1000)
      );

      const emitDragEnd = (info: DrawerDragEndInfo) => {
        onDragEndRef.current?.(info);
      };

      const entries = getSnapEntries(viewport);
      const normalizedSnaps = entries.map((e) => e.value);
      // First (lowest original index among equal values) entry for a resolved fraction
      const entryOf = (value: number): SnapEntry | undefined => entries.find((e) => e.value === value);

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
      let shouldDismiss: boolean;
      if (!sequential) {
        // 'any' (2.6): below the threshold or any fast downward flick dismisses
        shouldDismiss = hasZeroSnap && (ratio <= effectiveDismissThreshold || isFlickDown);
      } else if (isFlickUp) {
        shouldDismiss = false;
      } else if (isFlickDown) {
        shouldDismiss = hasZeroSnap && flickTarget === null;
      } else {
        // Slow release (fractions of the viewport; T = dismissThreshold, L = lowest non-zero
        // snap point): dismiss when the release is at or below T and the drag moved the drawer
        // down by at least D, where D = L/2 for L <= 4T/3, D = 2T - L for 4T/3 < L < 2T, and
        // there is no minimum for L >= 2T (exactly the 2.6 rule). D is continuous in L, so a
        // px peek P needs a P/2 drag on every viewport where P <= 4T/3 of it.
        const lowest = nonZeroSnaps.length > 0 ? nonZeroSnaps[0] : 0;
        const twoT = 2 * effectiveDismissThreshold;
        const minTravel =
          lowest > 0 && lowest < twoT ? Math.min(lowest / 2, twoT - lowest) : null;
        const travel = viewport > 0 ? (state.startSize - finalSize) / viewport : 0;
        shouldDismiss =
          hasZeroSnap &&
          ratio <= effectiveDismissThreshold &&
          (minTravel === null || travel >= minTravel - SNAP_EPSILON);
      }
      if (shouldDismiss) {
        const zeroEntry = entryOf(0);
        const zeroIdx = zeroEntry ? zeroEntry.index : -1;
        const zeroRaw: SnapPointValue = zeroEntry ? zeroEntry.raw : 0;
        emitDragEnd({
          size: finalSize,
          velocity: releaseVelocityPxPerSec,
          snapPoint: 0,
          snapIndex: zeroIdx,
          dismissed: true
        });
        activeRatioRef.current = 0;
        activeSnapRawRef.current = zeroRaw;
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

      const closestEntry = entryOf(closest);
      const idx = closestEntry ? closestEntry.index : -1;
      const closestRaw: SnapPointValue = closestEntry ? closestEntry.raw : closest;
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
      activeSnapRawRef.current = closestRaw;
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
      getSnapEntries,
      effectiveDismissThreshold,
      canAnimateWithSpring,
      startSpringAnimation,
      updateSize,
      settleOnActiveSnap
    ]);

    const beginGesture = useCallback(
      (
        clientX: number,
        clientY: number,
        target: EventTarget | null,
        fromHandle: boolean,
        source: GestureSource,
        touchId: number | null = null,
        primaryPressed = false
      ) => {
        if (!draggable || hasNestedOpenRef.current) return;
        const interruptedAnimation = springRafRef.current !== null;
        const interruptedOnComplete = springOnCompleteRef.current;
        // A new size (e.g. `verticalRatio`) of an open drawer that waits for its first frame
        const retargeting = openRafRef.current !== null && !openCompletePendingRef.current;
        cancelOpenRaf();
        flushOpenComplete();
        stopSpringAnimation();
        // Re-read the root font size once per gesture (rem snap points), never per frame
        invalidateSnapCache();

        const coord = isHorizontal ? clientX : clientY;
        const initialSize = currentSizeRef.current;
        const now = Date.now();
        const ancestors =
          !fromHandle && nestedScroll
            ? getScrollableAncestors(target, panelRef.current, isHorizontal ? 'x' : 'y')
            : [];

        const crossScrollable =
          source === 'touch' &&
          !fromHandle &&
          nestedScroll &&
          getScrollableAncestors(target, panelRef.current, isHorizontal ? 'y' : 'x').length > 0;

        const immediateDrag =
          fromHandle || !nestedScroll || (ancestors.length === 0 && !crossScrollable);

        dragStateRef.current = {
          phase: immediateDrag ? 'dragging' : 'pending',
          source,
          // Touch gestures are tracked exclusively via touch events: browsers fire
          // pointermove before touchmove, and only touchmove can preventDefault scrolling.
          activeMoveChannel: source === 'touch' ? 'touch' : null,
          startCoord: coord,
          startCrossCoord: isHorizontal ? clientY : clientX,
          maxTravel: 0,
          tracksButton: primaryPressed,
          startSize: initialSize,
          latestSize: initialSize,
          startTime: now,
          lastSampleTime: now,
          lastSampleSize: initialSize,
          velocityPxPerMs: 0,
          hasMoved: false,
          interruptedAnimation,
          interruptedOnComplete,
          missedSnap: false,
          missedResize: retargeting,
          scrollableAncestors: ancestors,
          crossScrollable,
          touchId: source === 'touch' ? touchId : null
        };

        setIsTracking(true);
        if (immediateDrag) {
          setIsDragging(true);
        }
      },
      [
        draggable,
        isHorizontal,
        nestedScroll,
        cancelOpenRaf,
        flushOpenComplete,
        stopSpringAnimation,
        invalidateSnapCache
      ]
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
          const crossDelta = (isHorizontal ? clientY : clientX) - state.startCrossCoord;
          if (state.crossScrollable && Math.abs(crossDelta) > Math.abs(rawDelta)) {
            // The finger moves along the carousel, not the drawer: leave it to the browser
            state.phase = 'blocked';
            return;
          }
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
        const moveEntries = getSnapEntries(viewport);
        const maxSnap = moveEntries[moveEntries.length - 1]?.value ?? 1;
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
        state.maxTravel = Math.max(state.maxTravel, Math.abs(rawDelta));

        updateSize(nextSize);
      },
      [position, isHorizontal, getSnapEntries, updateSize]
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

      // The `mouseup` can get lost (context menu, `alert()`, native drag): a move that no longer
      // has the primary button pressed ends the gesture instead of resizing the drawer.
      const followMouse = (e: MouseEvent, channel: MoveChannel) => {
        const state = dragStateRef.current;
        if (state.source === 'mouse' && state.tracksButton && (e.buttons & 1) === 0) {
          finishDragRef.current();
          return;
        }
        moveDragRef.current(e.clientX, e.clientY, channel);
      };
      const onPointerMove = (e: PointerEvent) => followMouse(e, 'pointer');
      const onMouseMove = (e: MouseEvent) => followMouse(e, 'mouse');
      // Follow the finger that started the gesture: another finger landing on or lifting off the
      // screen must not make the sheet jump to that finger's position.
      const onTouchMove = (e: TouchEvent) => {
        const touch = findTrackedTouch(e.touches, dragStateRef.current.touchId);
        if (touch) {
          moveDragRef.current(touch.clientX, touch.clientY, 'touch', e);
        }
      };
      // Mouse/pointer end events never end a touch gesture (e.g. `pointercancel` fired
      // when the browser claims the touch for panning); touch gestures end on touchend/touchcancel.
      const onMouseEnd = () => {
        if (dragStateRef.current.source !== 'touch') finishDragRef.current();
      };
      const onTouchEnd = (e: TouchEvent) => {
        if (dragStateRef.current.source !== 'touch') return;
        if (e.type === 'touchend' && e.touches && e.touches.length > 0) {
          // Another finger lifted: keep going while the tracked finger is still down
          const touchId = dragStateRef.current.touchId;
          if (touchId === null || findTrackedTouch(e.touches, touchId)) return;
        }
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
    // While hydrating, resolve px / rem snap points against the same fallback viewport and
    // root font size as the server (800px, 16px) so `data-expanded` and `data-snap-index`
    // match the server markup; the next render uses the measured values.
    // (`staticSnapEntries` is built with exactly those fallback values.)
    const renderSnapEntries = isHydrated ? getSnapEntries() : staticSnapEntries;
    const renderedSnapIndex = isHydrated
      ? activeSnapIndex
      : findSnapIndex(
          staticSnapEntries,
          pickTargetSnapValue(activeSnapPoint, defaultSnapPoint),
          resolveTargetRatio(
            activeSnapPoint,
            defaultSnapPoint,
            verticalRatio,
            DEFAULT_SSR_VIEWPORT,
            () => DEFAULT_ROOT_FONT_SIZE
          )
        );
    const maxNonZeroSnap = renderSnapEntries[renderSnapEntries.length - 1]?.value ?? 1;
    const expandedRatio = !isHydrated
      ? open
        ? resolveTargetRatio(
            activeSnapPoint,
            defaultSnapPoint,
            verticalRatio,
            DEFAULT_SSR_VIEWPORT,
            () => DEFAULT_ROOT_FONT_SIZE
          )
        : 0
      : renderedSize > 0 && typeof window !== 'undefined'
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
          if (e.button === 0) {
            beginGesture(e.clientX, e.clientY, e.target, true, 'mouse', null, (e.buttons & 1) === 1);
          }
        }}
        onTouchStart={(e) => {
          if (isNested) e.stopPropagation();
          // A second finger does not restart a touch gesture that is already in progress
          if (ignoreTouchStart(e)) return;
          const start = getStartingTouch(e);
          if (start) {
            beginGesture(start.touch.clientX, start.touch.clientY, e.target, true, 'touch', start.id);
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
          data-snap-index={renderedSnapIndex !== null ? String(renderedSnapIndex) : undefined}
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
            beginGesture(
              e.clientX,
              e.clientY,
              e.target,
              customHandle,
              'mouse',
              null,
              (e.buttons & 1) === 1
            );
          }}
          onTouchStart={(e) => {
            if (isNested) e.stopPropagation();
            if (!draggable || hasNestedOpenRef.current || ignoreTouchStart(e)) return;
            const start = getStartingTouch(e);
            if (!start) return;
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
              start.touch.clientX,
              start.touch.clientY,
              e.target,
              customHandle,
              'touch',
              start.id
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
