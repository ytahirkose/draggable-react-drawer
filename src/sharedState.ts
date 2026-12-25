/**
 * Document-wide state shared by every copy of this library loaded on the page.
 *
 * Two copies can coexist (the ESM and CJS builds pulled in by different importers, or two
 * installed versions). With module-level state each copy would snapshot the other's
 * `body { overflow: hidden }` and restore it last (leaving the page unscrollable), and each
 * would consider its own drawer the topmost one (one Escape closing several drawers). Keeping
 * this state on `globalThis` under a registered symbol makes all copies share one lock count,
 * one open-drawer stack and one background-scale registry.
 */

export interface SharedOpenDrawerEntry {
  id: number;
  depth: number;
  trapsFocus: () => boolean;
}

export interface SharedDrawerState {
  /** Monotonic id source for drawer instances (unique across copies) */
  nextId: number;
  scrollLock: {
    count: number;
    savedOverflow: string | null;
    savedPaddingRight: string | null;
  };
  /**
   * Lock on `<html>` itself, needed when it has its own `overflow`. Optional and counted
   * separately because copies up to 2.7.7 neither create nor release it.
   */
  rootScrollLock?: { count: number; savedOverflowY: string | null };
  /** Currently open drawers in open order */
  openDrawers: SharedOpenDrawerEntry[];
  /** Elements scaled by `shouldScaleBackground`, keyed by element */
  scaledElements: Map<HTMLElement, unknown>;
}

// Bump the version suffix whenever the shape of this object (or of the entries it holds) changes,
// so copies with incompatible shapes keep separate state instead of corrupting each other's.
const SHARED_STATE_KEY = Symbol.for('draggable-react-drawer.shared-state.v1');

function isSharedState(value: unknown): value is SharedDrawerState {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const v = value as Partial<SharedDrawerState>;
  return (
    typeof v.nextId === 'number' &&
    Number.isFinite(v.nextId) &&
    typeof v.scrollLock === 'object' &&
    v.scrollLock !== null &&
    typeof v.scrollLock.count === 'number' &&
    Array.isArray(v.openDrawers) &&
    v.scaledElements instanceof Map &&
    // Frozen / sealed objects (e.g. SES `harden`) would make the writes below throw in render
    Object.isExtensible(v) &&
    Object.isExtensible(v.scrollLock) &&
    Object.isExtensible(v.openDrawers)
  );
}

function createState(): SharedDrawerState {
  return {
    nextId: 0,
    scrollLock: { count: 0, savedOverflow: null, savedPaddingRight: null },
    openDrawers: [],
    scaledElements: new Map()
  };
}

let localFallback: SharedDrawerState | null = null;
/** Set once the page-wide object turned out to be unusable; this copy then stays local. */
let useLocalState = false;

/**
 * The shared state object, created on first use. Falls back to a module-local object (and
 * stays on it) when the global is frozen / non-extensible / proxied, or when the value under
 * the key is foreign or frozen, so rendering never throws because of the global.
 */
export function getSharedState(): SharedDrawerState {
  if (!useLocalState) {
    try {
      const holder = globalThis as unknown as Record<symbol, unknown>;
      const existing = holder[SHARED_STATE_KEY];
      if (existing === undefined) {
        if (Object.isExtensible(holder)) {
          const created = createState();
          Object.defineProperty(holder, SHARED_STATE_KEY, {
            value: created,
            configurable: true,
            enumerable: false,
            writable: false
          });
          return created;
        }
      } else if (isSharedState(existing)) {
        return existing;
      }
    } catch {
      // Proxied / hardened global: use a module-local object below
    }
    useLocalState = true;
  }
  if (localFallback === null) {
    localFallback = createState();
  }
  return localFallback;
}
