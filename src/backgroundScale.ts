import { getSharedState } from './sharedState';

interface ElementStyleSnapshot {
  transform: string;
  transformOrigin: string;
  borderRadius: string;
  transition: string;
  overflow: string;
}

interface DrawerScaleRequest {
  progress: number;
  durationMs: number;
  isDragging: boolean;
}

interface BackgroundScaleEntry {
  element: HTMLElement;
  snapshot: ElementStyleSnapshot;
  requests: Map<number, DrawerScaleRequest>;
  restoreTimer: ReturnType<typeof setTimeout> | null;
}

const MAX_SCALE_DELTA = 0.06;
const MAX_TRANSLATE_Y_PX = 8;
const MAX_BORDER_RADIUS_PX = 8;

// Shared by every copy of the library on the page, so a second copy never snapshots the
// first copy's scaled styles as the "original" ones (see `sharedState.ts`).
function getScaledElements(): Map<HTMLElement, BackgroundScaleEntry> {
  return getSharedState().scaledElements as Map<HTMLElement, BackgroundScaleEntry>;
}

function captureSnapshot(el: HTMLElement): ElementStyleSnapshot {
  return {
    transform: el.style.transform,
    transformOrigin: el.style.transformOrigin,
    borderRadius: el.style.borderRadius,
    transition: el.style.transition,
    overflow: el.style.overflow
  };
}

function restoreSnapshot(el: HTMLElement, snapshot: ElementStyleSnapshot): void {
  el.style.transform = snapshot.transform;
  el.style.transformOrigin = snapshot.transformOrigin;
  el.style.borderRadius = snapshot.borderRadius;
  el.style.transition = snapshot.transition;
  el.style.overflow = snapshot.overflow;
}

function queryTargets(selector: string): HTMLElement[] {
  if (typeof document === 'undefined' || !selector) {
    return [];
  }
  try {
    const nodes = document.querySelectorAll(selector);
    const result: HTMLElement[] = [];
    nodes.forEach((node) => {
      if (typeof HTMLElement !== 'undefined' && node instanceof HTMLElement) {
        result.push(node);
      }
    });
    return result;
  } catch {
    // Guard against invalid CSS selectors so they never crash the React tree
    return [];
  }
}

function applyEntryStyles(entry: BackgroundScaleEntry): void {
  const { element, snapshot, requests } = entry;
  let maxProgress = 0;
  let effectiveDuration = 0;
  let anyDragging = false;

  requests.forEach((req) => {
    if (req.progress >= maxProgress) {
      maxProgress = req.progress;
      effectiveDuration = req.durationMs;
    }
    if (req.isDragging) {
      anyDragging = true;
    }
  });

  const clamped = Math.min(1, Math.max(0, Number.isFinite(maxProgress) ? maxProgress : 0));
  const scale = 1 - MAX_SCALE_DELTA * clamped;
  const translateY = MAX_TRANSLATE_Y_PX * clamped;
  const borderRadius = MAX_BORDER_RADIUS_PX * clamped;

  element.style.transformOrigin = 'top center';
  element.style.overflow = 'hidden';
  element.style.transition =
    anyDragging || effectiveDuration <= 0
      ? 'none'
      : `transform ${effectiveDuration}ms ease-in-out, border-radius ${effectiveDuration}ms ease-in-out`;
  element.style.transform =
    clamped > 0
      ? `translate3d(0, ${translateY.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`
      : snapshot.transform;
  element.style.borderRadius =
    clamped > 0 ? `${borderRadius.toFixed(2)}px` : snapshot.borderRadius;
}

function clearRestoreTimer(entry: BackgroundScaleEntry): void {
  if (entry.restoreTimer !== null) {
    clearTimeout(entry.restoreTimer);
    entry.restoreTimer = null;
  }
}

/**
 * Applies ref-counted iOS-style background scaling to all elements matching `selector`.
 * Original inline styles are snapshotted once when the first drawer scales an element
 * and restored verbatim once every scaling drawer closes or unmounts. Pass
 * `reusePreviousTargets` while a drag gesture is in progress to skip `querySelectorAll`.
 */
export function updateBackgroundScale(
  drawerId: number,
  selector: string,
  request: DrawerScaleRequest,
  previousTargets: HTMLElement[],
  reusePreviousTargets = false
): HTMLElement[] {
  // During a drag gesture this runs on every pointer move; reuse the elements found when the
  // gesture started instead of re-querying the document, as long as they are still attached.
  const scaledElements = getScaledElements();
  const canReuse =
    reusePreviousTargets &&
    previousTargets.length > 0 &&
    previousTargets.every((el) => el.isConnected && scaledElements.has(el));
  const targets = canReuse ? previousTargets : queryTargets(selector);
  const nextSet = new Set(targets);

  // Release any elements that are no longer matched by the updated selector
  for (const prevEl of previousTargets) {
    if (!nextSet.has(prevEl)) {
      releaseBackgroundScaleElement(drawerId, prevEl, 0);
    }
  }

  for (const el of targets) {
    let entry = scaledElements.get(el);
    if (!entry) {
      entry = {
        element: el,
        snapshot: captureSnapshot(el),
        requests: new Map(),
        restoreTimer: null
      };
      scaledElements.set(el, entry);
    }
    clearRestoreTimer(entry);
    entry.requests.set(drawerId, request);
    applyEntryStyles(entry);
  }

  return targets;
}

function releaseBackgroundScaleElement(
  drawerId: number,
  el: HTMLElement,
  durationMs: number
): void {
  const scaledElements = getScaledElements();
  const entry = scaledElements.get(el);
  if (!entry) {
    return;
  }
  if (!entry.requests.delete(drawerId)) {
    return;
  }

  if (entry.requests.size > 0) {
    applyEntryStyles(entry);
    return;
  }

  clearRestoreTimer(entry);

  if (durationMs <= 0) {
    restoreSnapshot(el, entry.snapshot);
    scaledElements.delete(el);
    return;
  }

  el.style.transition = `transform ${durationMs}ms ease-in-out, border-radius ${durationMs}ms ease-in-out`;
  el.style.transform = entry.snapshot.transform;
  el.style.borderRadius = entry.snapshot.borderRadius;

  entry.restoreTimer = setTimeout(() => {
    entry.restoreTimer = null;
    if (entry.requests.size === 0) {
      restoreSnapshot(el, entry.snapshot);
      scaledElements.delete(el);
    }
  }, durationMs);
}

/**
 * Releases a drawer's background scale claim on the provided elements.
 * Pass `durationMs = 0` (e.g., on unmount or reduced motion) for immediate restoration.
 */
export function releaseBackgroundScale(
  drawerId: number,
  targets: HTMLElement[],
  durationMs: number
): void {
  for (const el of targets) {
    releaseBackgroundScaleElement(drawerId, el, durationMs);
  }
}
