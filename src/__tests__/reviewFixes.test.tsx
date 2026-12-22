import React, { StrictMode } from 'react';
import { createPortal } from 'react-dom';
import { renderToString } from 'react-dom/server';
import { hydrateRoot, type Root } from 'react-dom/client';
import { render, screen, fireEvent, act } from '@testing-library/react';
import Drawer from '../Drawer';
import type { DrawerFastSwipeDismiss, DrawerRef, SnapPointInput } from '../types';

function flush(ms = 400) {
  act(() => {
    jest.advanceTimersByTime(ms);
  });
}

function setViewport(height: number, width = 1024) {
  Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: height });
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width });
}

/** Drag the handle from `from` to `to` (clientY). `holdMs` > 150 makes the release slow. */
function dragHandle(from: number, to: number, holdMs: number) {
  const handle = screen.getByTestId('drawer-handle');
  fireEvent.mouseDown(handle, { button: 0, clientY: from });
  flush(holdMs);
  fireEvent.mouseMove(window, { clientY: to });
  if (holdMs > 150) {
    flush(200);
  }
  fireEvent.mouseUp(window);
}

const pendingCleanups: Array<() => void> = [];

describe('v2.7 review fixes', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    setViewport(800);
    document.documentElement.style.fontSize = '';
    document.body.style.overflow = '';
    document.body.style.paddingRight = '';
  });

  afterEach(() => {
    // Hydrated roots are unmounted even when an assertion failed
    while (pendingCleanups.length > 0) {
      pendingCleanups.pop()?.();
    }
    jest.useRealTimers();
    document.documentElement.style.fontSize = '';
  });

  describe('F1: drag filters and portaled children', () => {
    it('does not start a drag from an interactive child portaled out of the panel', () => {
      const onDragStart = jest.fn();
      function Popover() {
        return createPortal(
          <>
            <button data-testid="portal-button">Pick</button>
            <div data-no-drag="" data-testid="portal-nodrag">
              <span data-testid="portal-span">Text</span>
            </div>
          </>,
          document.body
        );
      }
      render(
        <Drawer open setOpen={() => {}} aria-label="Portal" onDragStart={onDragStart}>
          <div>Content</div>
          <Popover />
        </Drawer>
      );
      flush();
      for (const id of ['portal-button', 'portal-span']) {
        fireEvent.mouseDown(screen.getByTestId(id), { button: 0, clientY: 300 });
        fireEvent.mouseMove(window, { clientY: 400 });
        fireEvent.mouseUp(window);
      }
      expect(onDragStart).not.toHaveBeenCalled();
    });

    it('still drags when an ancestor that contains the panel is a link or [data-no-drag]', () => {
      const onDragStart = jest.fn();
      render(
        <a href="#card">
          <div data-no-drag="">
            <Drawer open setOpen={() => {}} aria-label="Inline" onDragStart={onDragStart}>
              <div data-testid="body">Body</div>
            </Drawer>
          </div>
        </a>
      );
      flush();
      fireEvent.mouseDown(screen.getByTestId('body'), { button: 0, clientY: 300 });
      fireEvent.mouseMove(window, { clientY: 400 });
      fireEvent.mouseUp(window);
      expect(onDragStart).toHaveBeenCalledTimes(1);
    });
  });

  describe('F2: hydration with px / rem snap points', () => {
    function hydrate(element: React.ReactElement, before: () => void) {
      const html = renderToString(element);
      before();
      const host = document.createElement('div');
      host.innerHTML = html;
      document.body.appendChild(host);
      const errors: string[] = [];
      const spy = jest.spyOn(console, 'error').mockImplementation((...args) => {
        errors.push(String(args[0]));
      });
      let root: Root | undefined;
      act(() => {
        root = hydrateRoot(host, element, {
          onRecoverableError: (error) => errors.push(`recoverable: ${String(error)}`)
        });
      });
      flush();
      spy.mockRestore();
      pendingCleanups.push(() => {
        act(() => root?.unmount());
        host.remove();
      });
      const panel = host.querySelector('[role="dialog"]') as HTMLElement;
      return { html, errors, panel };
    }

    it('hydrates without mismatch with a 10px root font size and rem snap points', () => {
      const element = (
        <Drawer open setOpen={() => {}} aria-label="SSR" snapPoints={[0, 0.5, '30rem']} defaultSnapPoint={0.5}>
          <p>SSR</p>
        </Drawer>
      );
      const { html, errors, panel } = hydrate(element, () => {
        document.documentElement.style.fontSize = '10px';
      });
      expect(html).toContain('data-expanded="false"');
      expect(errors).toEqual([]);
      // After hydration the measured root font (30rem = 300px < 400px) is used
      expect(panel.getAttribute('data-expanded')).toBe('true');
      expect(panel.getAttribute('data-snap-index')).toBe('1');
    });

    it('hydrates without mismatch with px snap points, verticalRatio and a different client viewport', () => {
      const element = (
        <Drawer open setOpen={() => {}} aria-label="SSR" snapPoints={[0, '400px', 1]} verticalRatio={50}>
          <p>SSR</p>
        </Drawer>
      );
      const { html, errors, panel } = hydrate(element, () => setViewport(1000));
      expect(html).toContain('data-snap-index="1"');
      expect(errors).toEqual([]);
      // 400px on a 1000px viewport is 0.4, not the free 50% size
      expect(panel.getAttribute('data-snap-index')).toBeNull();
      expect(panel.style.height).toBe('500px');
    });
  });

  describe('F3 / F5 / F6: release rules', () => {
    function setup(props: {
      snapPoints: SnapPointInput[];
      defaultSnapPoint: SnapPointInput;
      fastSwipeDismiss?: DrawerFastSwipeDismiss;
      dismissThreshold?: number;
    }) {
      const setOpen = jest.fn();
      const onSnapPointChange = jest.fn();
      render(
        <Drawer open setOpen={setOpen} aria-label="Release" onSnapPointChange={onSnapPointChange} {...props}>
          <div>Content</div>
        </Drawer>
      );
      flush();
      return { setOpen, onSnapPointChange };
    }

    it('F3: a slow upward drag from a small px peek does not dismiss', () => {
      const { setOpen, onSnapPointChange } = setup({
        snapPoints: [0, '148px', 0.5, 1],
        defaultSnapPoint: '148px'
      });
      dragHandle(652, 620, 500); // 148px -> 180px, slowly
      expect(setOpen).not.toHaveBeenCalled();
      expect(onSnapPointChange).toHaveBeenLastCalledWith(148 / 800, 1);
    });

    it('F3: a slow downward drag from a small px peek dismisses below half the peek only', () => {
      const first = setup({ snapPoints: [0, '148px', 0.5, 1], defaultSnapPoint: '148px' });
      dragHandle(652, 690, 500); // 148px -> 110px (above 74px): snaps back
      expect(first.setOpen).not.toHaveBeenCalled();
      expect(first.onSnapPointChange).toHaveBeenLastCalledWith(148 / 800, 1);
      dragHandle(652, 740, 500); // 148px -> 60px (below 74px): dismisses
      expect(first.setOpen).toHaveBeenCalledWith(false);
    });

    it('F3: keeps dismissThreshold for fraction snap points at or above it', () => {
      const { setOpen } = setup({ snapPoints: [0, 0.25, 0.5, 1], defaultSnapPoint: 0.5 });
      dragHandle(400, 610, 500); // 0.5 -> 0.2375, slowly: below the 0.25 threshold
      expect(setOpen).toHaveBeenCalledWith(false);
    });

    it("F5: 'any' dismisses on a fast upward flick released below the threshold (2.6 behaviour)", () => {
      const { setOpen } = setup({
        snapPoints: [0, 0.1, 1],
        defaultSnapPoint: 0.1,
        fastSwipeDismiss: 'any'
      });
      dragHandle(720, 660, 100); // 80px -> 140px = 0.175 <= 0.25, fast upward
      expect(setOpen).toHaveBeenCalledWith(false);
    });

    it("F5: 'any' dismisses a slow upward drag released below the threshold (2.6 behaviour)", () => {
      const { setOpen } = setup({
        snapPoints: [0, '148px', 0.5, 1],
        defaultSnapPoint: '148px',
        fastSwipeDismiss: 'any'
      });
      dragHandle(652, 620, 500);
      expect(setOpen).toHaveBeenCalledWith(false);
    });

    it("F6: 'lowest' flicks down onto a lower non-zero snap point even below the threshold", () => {
      const { setOpen, onSnapPointChange } = setup({
        snapPoints: [0, '60px', '200px', 1],
        defaultSnapPoint: '200px'
      });
      dragHandle(600, 660, 100); // 200px -> 140px (0.175), fast downward
      expect(setOpen).not.toHaveBeenCalled();
      expect(onSnapPointChange).toHaveBeenLastCalledWith(60 / 800, 1);
    });
  });

  describe('N1: slow-release dismissal is continuous in the peek size and viewport', () => {
    /** Smallest slow downward drag (px, step 2) from the peek that closes the drawer */
    function minClosingDrag(peek: SnapPointInput, viewport: number): number {
      setViewport(viewport);
      for (let distance = 2; distance <= 400; distance += 2) {
        const setOpen = jest.fn();
        const { unmount } = render(
          <Drawer open setOpen={setOpen} aria-label="Peek" snapPoints={[0, peek, 1]} defaultSnapPoint={peek}>
            <div>Content</div>
          </Drawer>
        );
        flush();
        dragHandle(400, 400 + distance, 500);
        flush();
        const closed = setOpen.mock.calls.some((call) => call[0] === false);
        unmount();
        if (closed) return distance;
      }
      return -1;
    }

    it("closes a '148px' peek after the same 74px drag on 568, 760, 844 and 900px viewports", () => {
      expect([568, 760, 844, 900].map((vh) => minClosingDrag('148px', vh))).toEqual([74, 74, 74, 74]);
    });

    it('has no cliff when the peek crosses dismissThreshold (25% of 800px = 200px)', () => {
      expect(minClosingDrag('196px', 800)).toBe(98);
      expect(minClosingDrag('200px', 800)).toBe(100);
      expect(minClosingDrag('204px', 800)).toBe(102);
    });

    it('keeps the 2.6 rule when the lowest non-zero snap point is at least twice dismissThreshold', () => {
      const setOpen = jest.fn();
      render(
        <Drawer open setOpen={setOpen} aria-label="Big" snapPoints={[0, 0.5, 1]} verticalRatio={12}>
          <div>Content</div>
        </Drawer>
      );
      flush();
      dragHandle(704, 690, 500); // free 96px start, slow 14px upward drag, still below 25%
      expect(setOpen).toHaveBeenCalledWith(false);
    });
  });

  it('N2: does not take focus back when the app moved focus while hiding the drawer', async () => {
    const Activity = (React as unknown as { Activity?: React.ComponentType<{ mode: 'visible' | 'hidden'; children?: React.ReactNode }> }).Activity;
    if (!Activity) return; // React 18
    function FocusOnMount() {
      const ref = React.useRef<HTMLInputElement>(null);
      React.useEffect(() => ref.current?.focus(), []);
      return <input data-testid="new-page" ref={ref} />;
    }
    function App({ page, open }: { page: 'a' | 'b'; open: boolean }) {
      return (
        <>
          <button data-testid="opener">Open</button>
          <Activity mode={page === 'a' ? 'visible' : 'hidden'}>
            <Drawer open={open} setOpen={() => {}} aria-label="Route">
              <input />
            </Drawer>
          </Activity>
          {page === 'b' && <FocusOnMount />}
        </>
      );
    }
    const { rerender } = render(<App page="a" open={false} />);
    screen.getByTestId('opener').focus();
    rerender(<App page="a" open />);
    flush();
    await act(async () => {
      rerender(<App page="b" open />);
    });
    flush();
    expect(document.activeElement).toBe(screen.getByTestId('new-page'));
  });

  it('N3: opening with a new activeSnapPoint animates from 0 to the new target', () => {
    const onOpenChangeComplete = jest.fn();
    const props = { setOpen: () => {}, 'aria-label': 'Snap', snapPoints: [0, 0.5, 1], spring: false as const, onOpenChangeComplete, onSnapPointChange: () => {} };
    const { rerender } = render(<Drawer open={false} activeSnapPoint={0.5} {...props} />);
    rerender(<Drawer open activeSnapPoint={1} {...props} />);
    // First committed at 0px (so the CSS transition runs), then the opening frame targets 800px
    expect(screen.getByRole('dialog').style.height).toBe('0px');
    flush(16);
    expect(screen.getByRole('dialog').style.height).toBe('800px');
    expect(onOpenChangeComplete).not.toHaveBeenCalled();
    flush(600);
    expect(onOpenChangeComplete).toHaveBeenCalledTimes(1);
    expect(onOpenChangeComplete).toHaveBeenCalledWith(true);
  });

  it('F4: rem snap points follow a root font-size change on a width-only resize', () => {
    const ref = React.createRef<DrawerRef>();
    const onSnapPointChange = jest.fn();
    render(
      <Drawer
        ref={ref}
        open
        setOpen={() => {}}
        aria-label="Rem"
        snapPoints={[0, '10rem', 1]}
        defaultSnapPoint="10rem"
        spring={false}
        onSnapPointChange={onSnapPointChange}
      >
        <div>Content</div>
      </Drawer>
    );
    flush();
    expect(ref.current?.element?.style.height).toBe('160px');
    document.documentElement.style.fontSize = '20px';
    setViewport(800, 500);
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    flush(50);
    expect(ref.current?.element?.style.height).toBe('200px');
    act(() => ref.current?.snapTo(2));
    flush();
    act(() => ref.current?.snapTo(1));
    flush();
    expect(ref.current?.element?.style.height).toBe('200px');
    expect(onSnapPointChange).toHaveBeenLastCalledWith(0.25, 1);
  });

  it('F14: recomputes data-snap-index on resize when the size is free (setHeight)', () => {
    const ref = React.createRef<DrawerRef>();
    render(
      <Drawer ref={ref} open setOpen={() => {}} aria-label="Free" snapPoints={[0, '400px', 1]} spring={false}>
        <div>Content</div>
      </Drawer>
    );
    flush();
    act(() => ref.current?.setHeight(400)); // 0.5 of 800 = the '400px' point
    expect(ref.current?.element?.getAttribute('data-snap-index')).toBe('1');
    setViewport(1000);
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    flush(50);
    // Still 0.5 of the viewport (500px), which no longer matches '400px'
    expect(ref.current?.element?.style.height).toBe('500px');
    expect(ref.current?.element?.getAttribute('data-snap-index')).toBeNull();
  });

  it('F7: onOpenChangeComplete(true) waits for the animation when open and activeSnapPoint change together', () => {
    const onOpenChangeComplete = jest.fn();
    const props = { setOpen: () => {}, 'aria-label': 'Snap', snapPoints: [0, 0.5, 1], spring: false as const, onOpenChangeComplete };
    const { rerender } = render(
      <Drawer open={false} activeSnapPoint={0.5} onSnapPointChange={() => {}} {...props}>
        <div>Content</div>
      </Drawer>
    );
    rerender(
      <Drawer open activeSnapPoint={1} onSnapPointChange={() => {}} {...props}>
        <div>Content</div>
      </Drawer>
    );
    expect(onOpenChangeComplete).not.toHaveBeenCalled();
    flush(100);
    expect(onOpenChangeComplete).not.toHaveBeenCalled();
    flush(400);
    expect(onOpenChangeComplete).toHaveBeenCalledTimes(1);
    expect(onOpenChangeComplete).toHaveBeenCalledWith(true);
    expect(screen.getByRole('dialog').style.height).toBe('800px');
  });

  describe('F8: focus restore', () => {
    const Activity = (React as unknown as { Activity?: React.ComponentType<{ mode: 'visible' | 'hidden'; children?: React.ReactNode }> }).Activity;
    const maybeIt = Activity ? it : it.skip;

    maybeIt('restores focus to the opener when the drawer is hidden by <Activity mode="hidden">', () => {
      const ActivityComponent = Activity!;
      function App({ mode, open }: { mode: 'visible' | 'hidden'; open: boolean }) {
        return (
          <>
            <button data-testid="opener">Open</button>
            <ActivityComponent mode={mode}>
              <Drawer open={open} setOpen={() => {}} aria-label="Hidden">
                <input data-testid="field" />
              </Drawer>
            </ActivityComponent>
          </>
        );
      }
      const { rerender } = render(<App mode="visible" open={false} />);
      screen.getByTestId('opener').focus();
      rerender(<App mode="visible" open />);
      flush();
      expect(document.activeElement?.getAttribute('role')).toBe('dialog');
      rerender(<App mode="hidden" open />);
      flush();
      expect(document.activeElement).toBe(screen.getByTestId('opener'));
    });

    it('keeps autoFocus under StrictMode and restores focus on unmount', () => {
      function App({ show }: { show: boolean }) {
        return (
          <StrictMode>
            <button data-testid="opener">Open</button>
            {show && (
              <Drawer open setOpen={() => {}} aria-label="Strict">
                <input data-testid="field" autoFocus />
              </Drawer>
            )}
          </StrictMode>
        );
      }
      const { rerender } = render(<App show={false} />);
      screen.getByTestId('opener').focus();
      rerender(<App show />);
      flush();
      expect(document.activeElement).toBe(screen.getByTestId('field'));
      rerender(<App show={false} />);
      flush();
      expect(document.activeElement).toBe(screen.getByTestId('opener'));
    });
  });

  it('F9: scales a background wrapper that is replaced while the drawer is open', () => {
    function App({ version }: { version: number }) {
      return (
        <>
          <div key={version} data-drawer-background="" data-testid={`bg${version}`}>
            Background
          </div>
          <Drawer
            open
            setOpen={() => {}}
            aria-label="Scale"
            shouldScaleBackground
            backgroundScaleTarget="[data-drawer-background]"
            verticalRatio={50}
          >
            <div>Content</div>
          </Drawer>
        </>
      );
    }
    const { rerender } = render(<App version={1} />);
    flush();
    expect(screen.getByTestId('bg1').style.transform).toContain('scale(');
    rerender(<App version={2} />);
    flush();
    setViewport(700);
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    flush(100);
    expect(screen.getByTestId('bg2').style.transform).toContain('scale(');
  });

  describe('F12: snap point types and dev warnings', () => {
    it('accepts arrays declared outside JSX (mutable and as const)', () => {
      const mutable = [0, '148px', 0.5, 1];
      const asConst = [0, '20rem', 1] as const;
      const stateValue: string | number = mutable[1];
      const { rerender } = render(
        <Drawer open setOpen={() => {}} aria-label="Types" snapPoints={mutable} activeSnapPoint={stateValue} onSnapPointChange={() => {}}>
          <div>Content</div>
        </Drawer>
      );
      rerender(
        <Drawer open setOpen={() => {}} aria-label="Types" snapPoints={asConst} defaultSnapPoint={asConst[1]}>
          <div>Content</div>
        </Drawer>
      );
      expect(screen.getByRole('dialog')).toBeTruthy();
    });

    it('warns once in development about snap point values the runtime ignores', () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
      const { rerender } = render(
        <Drawer open setOpen={() => {}} aria-label="Warn" snapPoints={[0, '-10px', '1e2px', '50%', NaN, 1]}>
          <div>Content</div>
        </Drawer>
      );
      rerender(
        <Drawer open setOpen={() => {}} aria-label="Warn" snapPoints={[0, '-10px', '1e2px', '50%', NaN, 1]}>
          <div>Content</div>
        </Drawer>
      );
      const calls = warn.mock.calls.filter((c) => String(c[0]).includes('invalid snap point'));
      warn.mockRestore();
      expect(calls).toHaveLength(1);
      expect(String(calls[0][0])).toContain('"-10px", "1e2px", "50%", NaN');
    });

    it('N7: warns once in development about numbers outside 0..1 (pixels meant as strings)', () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
      render(
        <Drawer open setOpen={() => {}} aria-label="Range" snapPoints={[0, 400, 1]} defaultSnapPoint={400}>
          <div>Content</div>
        </Drawer>
      );
      const calls = warn.mock.calls.filter((c) => String(c[0]).includes('lie outside 0..1'));
      warn.mockRestore();
      expect(calls).toHaveLength(1);
      expect(String(calls[0][0])).toContain('number(s) 400 lie outside 0..1');
      expect(String(calls[0][0])).toContain("'400px'");
    });

    it('does not warn for valid snap points', () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
      render(
        <Drawer open setOpen={() => {}} aria-label="Valid" snapPoints={[0, '148px', '.5rem', 0.5, 1]}>
          <div>Content</div>
        </Drawer>
      );
      const calls = warn.mock.calls.filter((c) => String(c[0]).includes('invalid snap point'));
      warn.mockRestore();
      expect(calls).toHaveLength(0);
    });
  });
});
