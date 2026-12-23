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
    v.scaledElements instanceof Map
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

/** The shared state object (created on first use; a local object if `globalThis` is unusable). */
export function getSharedState(): SharedDrawerState {
  try {
    const holder = globalThis as unknown as Record<symbol, unknown>;
    const existing = holder[SHARED_STATE_KEY];
    if (isSharedState(existing)) {
      return existing;
    }
    if (existing === undefined) {
      const created = createState();
      Object.defineProperty(holder, SHARED_STATE_KEY, {
        value: created,
        configurable: true,
        enumerable: false,
        writable: false
      });
      return created;
    }
  } catch {
    // Frozen / proxied global: fall through to a module-local object
  }
  if (localFallback === null) {
    localFallback = createState();
  }
  return localFallback;
}
