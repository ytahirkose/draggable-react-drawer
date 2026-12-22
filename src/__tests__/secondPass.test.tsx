import React, { StrictMode } from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import Drawer from '../Drawer';
import type { DrawerRef } from '../types';

function flush(ms = 50) {
  act(() => {
    jest.advanceTimersByTime(ms);
  });
}

describe('v2.7 regression tests', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    document.body.style.overflow = '';
    document.body.style.paddingRight = '';
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('drag-start filters are scoped to the panel', () => {
    it('drags the body when the drawer is rendered inline inside a [data-no-drag] ancestor', () => {
      const onDragStart = jest.fn();
      render(
        <div data-no-drag="">
          <Drawer open setOpen={() => {}} aria-label="Inline" onDragStart={onDragStart}>
            <div data-testid="body">Body</div>
          </Drawer>
        </div>
      );
      flush(400);
      fireEvent.mouseDown(screen.getByTestId('body'), { button: 0, clientY: 300 });
      fireEvent.mouseMove(window, { clientY: 400 });
      fireEvent.mouseUp(window);
      expect(onDragStart).toHaveBeenCalledTimes(1);
    });

    it('drags the body when the drawer is rendered inline inside a link', () => {
      const onDragStart = jest.fn();
      render(
        <a href="#card">
          <Drawer open setOpen={() => {}} aria-label="Inline" onDragStart={onDragStart}>
            <div data-testid="body">Body</div>
          </Drawer>
        </a>
      );
      flush(400);
      fireEvent.mouseDown(screen.getByTestId('body'), { button: 0, clientY: 300 });
      fireEvent.mouseMove(window, { clientY: 400 });
      fireEvent.mouseUp(window);
      expect(onDragStart).toHaveBeenCalledTimes(1);
    });

    it('does not treat a .drawer-handle ancestor outside the panel as a handle (handleOnly still applies)', () => {
      const onDragStart = jest.fn();
      render(
        <div className="drawer-handle">
          <Drawer open setOpen={() => {}} aria-label="Inline" handleOnly onDragStart={onDragStart}>
            <div data-testid="body">Body</div>
          </Drawer>
        </div>
      );
      flush(400);
      fireEvent.mouseDown(screen.getByTestId('body'), { button: 0, clientY: 300 });
      fireEvent.mouseMove(window, { clientY: 400 });
      fireEvent.mouseUp(window);
      expect(onDragStart).not.toHaveBeenCalled();
    });

    it('still ignores drags that start on interactive elements inside the panel', () => {
      const onDragStart = jest.fn();
      render(
        <Drawer open setOpen={() => {}} aria-label="Inline" onDragStart={onDragStart}>
          <button type="button">Action</button>
          <div data-no-drag="">
            <span data-testid="nodrag">No drag</span>
          </div>
        </Drawer>
      );
      flush(400);
      for (const el of [screen.getByText('Action'), screen.getByTestId('nodrag')]) {
        fireEvent.mouseDown(el, { button: 0, clientY: 300 });
        fireEvent.mouseMove(window, { clientY: 400 });
        fireEvent.mouseUp(window);
      }
      expect(onDragStart).not.toHaveBeenCalled();
    });
  });

  describe('focus management under React.StrictMode', () => {
    function Harness({ open, autoFocusChild = false, withInitialFocus = false }: { open: boolean; autoFocusChild?: boolean; withInitialFocus?: boolean }) {
      const targetRef = React.useRef<HTMLButtonElement>(null);
      return (
        <Drawer
          open={open}
          setOpen={() => {}}
          aria-label="Strict"
          initialFocus={withInitialFocus ? targetRef : undefined}
        >
          <input data-testid="auto" autoFocus={autoFocusChild} />
          <button type="button" ref={targetRef} data-testid="target">
            Target
          </button>
        </Drawer>
      );
    }

    let opener: HTMLButtonElement;
    beforeEach(() => {
      opener = document.createElement('button');
      opener.textContent = 'Opener';
      document.body.appendChild(opener);
      opener.focus();
    });
    afterEach(() => {
      opener.remove();
    });

    it('keeps focus on an autoFocus child after the StrictMode double mount', () => {
      render(
        <StrictMode>
          <Harness open autoFocusChild />
        </StrictMode>
      );
      flush();
      expect(document.activeElement).toBe(screen.getByTestId('auto'));
    });

    it('focuses initialFocus after the StrictMode double mount', () => {
      render(
        <StrictMode>
          <Harness open withInitialFocus />
        </StrictMode>
      );
      flush();
      expect(document.activeElement).toBe(screen.getByTestId('target'));
    });

    it('restores focus to the opener on close and on unmount under StrictMode', () => {
      const { rerender, unmount } = render(
        <StrictMode>
          <Harness open={false} />
        </StrictMode>
      );
      rerender(
        <StrictMode>
          <Harness open autoFocusChild />
        </StrictMode>
      );
      flush();
      expect(document.activeElement).toBe(screen.getByTestId('auto'));
      rerender(
        <StrictMode>
          <Harness open={false} autoFocusChild />
        </StrictMode>
      );
      flush(400);
      expect(document.activeElement).toBe(opener);

      rerender(
        <StrictMode>
          <Harness open autoFocusChild />
        </StrictMode>
      );
      flush();
      expect(document.activeElement).toBe(screen.getByTestId('auto'));
      unmount();
      expect(document.activeElement).toBe(opener);
    });
  });

  describe('snap index and size callbacks', () => {
    it('recomputes data-snap-index when snapPoints change while open', () => {
      const ref = React.createRef<DrawerRef>();
      const { rerender } = render(
        <Drawer ref={ref} open setOpen={() => {}} aria-label="S" snapPoints={[0, 0.5, 1]} defaultSnapPoint={0.5}>
          <div>c</div>
        </Drawer>
      );
      flush(400);
      expect(ref.current?.element).toHaveAttribute('data-snap-index', '1');

      // 0.5 is no longer a snap point: the index must not keep pointing at 0.3
      rerender(
        <Drawer ref={ref} open setOpen={() => {}} aria-label="S" snapPoints={[0, 0.3, 1]} defaultSnapPoint={0.5}>
          <div>c</div>
        </Drawer>
      );
      flush(400);
      expect(ref.current?.element).not.toHaveAttribute('data-snap-index');

      // Reordered array that still contains 0.5: index follows the new position
      rerender(
        <Drawer ref={ref} open setOpen={() => {}} aria-label="S" snapPoints={[1, 0.5, 0]} defaultSnapPoint={0.5}>
          <div>c</div>
        </Drawer>
      );
      flush(400);
      expect(ref.current?.element).toHaveAttribute('data-snap-index', '1');
      rerender(
        <Drawer ref={ref} open setOpen={() => {}} aria-label="S" snapPoints={[0.5, 0, 1]} defaultSnapPoint={0.5}>
          <div>c</div>
        </Drawer>
      );
      flush(400);
      expect(ref.current?.element).toHaveAttribute('data-snap-index', '0');
    });

    it('reports onHeightChange once on open and never for unchanged sizes', () => {
      const onHeightChange = jest.fn();
      render(
        <Drawer open setOpen={() => {}} aria-label="H" onHeightChange={onHeightChange}>
          <div>c</div>
        </Drawer>
      );
      flush(400);
      expect(onHeightChange.mock.calls).toEqual([[800]]);
      onHeightChange.mockClear();

      act(() => {
        window.dispatchEvent(new Event('resize'));
        window.dispatchEvent(new Event('resize'));
      });
      expect(onHeightChange).not.toHaveBeenCalled();

      // Dragging further up at the maximum snap cannot grow the panel
      const handle = screen.getByTestId('drawer-handle');
      fireEvent.mouseDown(handle, { button: 0, clientY: 300 });
      fireEvent.mouseMove(window, { clientY: 200 });
      fireEvent.mouseUp(window);
      flush(400);
      expect(onHeightChange).not.toHaveBeenCalled();
    });
  });

  describe('background scaling performance', () => {
    it('does not re-query the background wrapper on every drag move or spring frame', () => {
      const wrapper = document.createElement('div');
      wrapper.setAttribute('data-drawer-wrapper', '');
      document.body.appendChild(wrapper);
      const ref = React.createRef<DrawerRef>();
      try {
        render(
          <Drawer ref={ref} open setOpen={() => {}} aria-label="Scale" spring shouldScaleBackground snapPoints={[0, 0.5, 1]}>
            <div>c</div>
          </Drawer>
        );
        flush(1500);
        const spy = jest.spyOn(document, 'querySelectorAll');
        const wrapperQueries = () => spy.mock.calls.filter((c) => c[0] === '[data-drawer-wrapper]').length;

        const handle = screen.getByTestId('drawer-handle');
        fireEvent.mouseDown(handle, { button: 0, clientY: 0 });
        for (let i = 1; i <= 30; i++) {
          fireEvent.mouseMove(window, { clientY: i * 2 });
        }
        expect(wrapperQueries()).toBeLessThanOrEqual(1);
        // The wrapper still follows the drag
        expect(wrapper.style.transform).toMatch(/scale\(0\.9[4-9]/);

        spy.mockClear();
        act(() => {
          ref.current?.snapTo(1);
        });
        fireEvent.mouseUp(window);
        flush(2000);
        expect(wrapperQueries()).toBeLessThanOrEqual(2);
        expect(wrapper.style.transform).toBe('translate3d(0, 8.00px, 0) scale(0.9400)');
        spy.mockRestore();
      } finally {
        wrapper.remove();
      }
    });
  });

  describe('unstyled', () => {
    it('keeps the cosmetic inline styles by default', () => {
      render(
        <Drawer open setOpen={() => {}} aria-label="Default">
          <div>c</div>
        </Drawer>
      );
      flush(400);
      const panel = screen.getByRole('dialog');
      expect(panel.style.backgroundColor).toBe('rgb(255, 255, 255)');
      expect(panel.style.borderRadius).toBe('16px 16px 0 0');
      expect(panel.style.outline).toBe('none');
      const bar = panel.querySelector('.draggable-react-drawer-handle-bar') as HTMLElement;
      expect(bar.style.backgroundColor).toBe('rgb(209, 213, 219)');
      const backdrop = document.querySelector('.draggable-react-drawer-backdrop') as HTMLElement;
      expect(backdrop.style.backgroundColor).toBe('rgba(0, 0, 0, 0.5)');
    });

    it('drops cosmetic styles but keeps functional ones', () => {
      render(
        <Drawer open setOpen={() => {}} aria-label="Unstyled" unstyled className="bg-white dark:bg-black">
          <div>c</div>
        </Drawer>
      );
      flush(400);
      const panel = screen.getByRole('dialog');
      expect(panel).toHaveClass('draggable-react-drawer', 'bg-white', 'dark:bg-black');
      expect(panel.style.backgroundColor).toBe('');
      expect(panel.style.boxShadow).toBe('');
      expect(panel.style.borderRadius).toBe('');
      expect(panel.style.outline).toBe('');
      // functional
      expect(panel.style.position).toBe('fixed');
      expect(panel.style.height).toBe('800px');
      expect(panel.style.zIndex).toBe('1001');
      expect(panel.style.transition).toBe('height 300ms ease-in-out');
      expect(panel.style.overflow).toBe('hidden');

      const backdrop = document.querySelector('.draggable-react-drawer-backdrop') as HTMLElement;
      expect(backdrop.style.backgroundColor).toBe('');
      expect(backdrop.style.opacity).toBe('1');
      expect(backdrop.style.position).toBe('fixed');

      const handle = screen.getByTestId('drawer-handle');
      expect(handle.style.padding).toBe('10px 0px');
      expect(handle.style.touchAction).toBe('none');
      const bar = handle.querySelector('.draggable-react-drawer-handle-bar') as HTMLElement;
      expect(bar.getAttribute('style')).toBeNull();
    });

    it('still drags from the handle and honours reduced motion when unstyled', () => {
      const original = window.matchMedia;
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: jest.fn().mockReturnValue({
          matches: true,
          addEventListener: jest.fn(),
          removeEventListener: jest.fn()
        })
      });
      try {
        const onDragStart = jest.fn();
        render(
          <Drawer open setOpen={() => {}} aria-label="Unstyled" unstyled onDragStart={onDragStart}>
            <div>c</div>
          </Drawer>
        );
        flush(400);
        expect(screen.getByRole('dialog').style.transition).toBe('height 0ms ease-in-out');
        const handle = screen.getByTestId('drawer-handle');
        fireEvent.mouseDown(handle, { button: 0, clientY: 100 });
        fireEvent.mouseMove(window, { clientY: 200 });
        fireEvent.mouseUp(window);
        expect(onDragStart).toHaveBeenCalledTimes(1);
      } finally {
        if (typeof original === 'function') {
          Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: original });
        } else {
          delete (window as { matchMedia?: unknown }).matchMedia;
        }
      }
    });
  });

  describe('onOpenChangeComplete', () => {
    function Sheet(props: Partial<React.ComponentProps<typeof Drawer>> & { open: boolean }) {
      return (
        <Drawer setOpen={() => {}} aria-label="Complete" {...props}>
          <div>c</div>
        </Drawer>
      );
    }

    it('fires true after the opening transition and false after onCloseComplete', () => {
      const calls: string[] = [];
      const onOpenChangeComplete = (o: boolean) => calls.push(`complete:${o}`);
      const onCloseComplete = () => calls.push('closeComplete');
      const { rerender } = render(<Sheet open={false} onOpenChangeComplete={onOpenChangeComplete} onCloseComplete={onCloseComplete} />);
      rerender(<Sheet open onOpenChangeComplete={onOpenChangeComplete} onCloseComplete={onCloseComplete} />);
      flush(250);
      expect(calls).toEqual([]);
      flush(100);
      expect(calls).toEqual(['complete:true']);

      // A prop change while open is not a new open cycle
      rerender(<Sheet open verticalRatio={50} onOpenChangeComplete={onOpenChangeComplete} onCloseComplete={onCloseComplete} />);
      flush(400);
      expect(calls).toEqual(['complete:true']);

      rerender(<Sheet open={false} onOpenChangeComplete={onOpenChangeComplete} onCloseComplete={onCloseComplete} />);
      flush(400);
      expect(calls).toEqual(['complete:true', 'closeComplete', 'complete:false']);
    });

    it('reports only false when a close interrupts the opening transition', () => {
      const onOpenChangeComplete = jest.fn();
      const { rerender } = render(<Sheet open={false} onOpenChangeComplete={onOpenChangeComplete} />);
      rerender(<Sheet open onOpenChangeComplete={onOpenChangeComplete} />);
      flush(100);
      rerender(<Sheet open={false} onOpenChangeComplete={onOpenChangeComplete} />);
      flush(600);
      expect(onOpenChangeComplete.mock.calls).toEqual([[false]]);
    });

    it('fires true when the spring settles, once under StrictMode', () => {
      const onOpenChangeComplete = jest.fn();
      const { rerender } = render(
        <StrictMode>
          <Sheet open={false} spring onOpenChangeComplete={onOpenChangeComplete} />
        </StrictMode>
      );
      rerender(
        <StrictMode>
          <Sheet open spring onOpenChangeComplete={onOpenChangeComplete} />
        </StrictMode>
      );
      flush(2000);
      expect(onOpenChangeComplete.mock.calls).toEqual([[true]]);

      const strictMount = jest.fn();
      render(
        <StrictMode>
          <Sheet open onOpenChangeComplete={strictMount} />
        </StrictMode>
      );
      flush(400);
      expect(strictMount.mock.calls).toEqual([[true]]);
    });

    it('fires true immediately when snapTo takes over, and never after unmount', () => {
      const ref = React.createRef<DrawerRef>();
      const onOpenChangeComplete = jest.fn();
      const { rerender, unmount } = render(
        <Drawer ref={ref} open={false} setOpen={() => {}} aria-label="S" snapPoints={[0, 0.5, 1]} onOpenChangeComplete={onOpenChangeComplete}>
          <div>c</div>
        </Drawer>
      );
      rerender(
        <Drawer ref={ref} open setOpen={() => {}} aria-label="S" snapPoints={[0, 0.5, 1]} onOpenChangeComplete={onOpenChangeComplete}>
          <div>c</div>
        </Drawer>
      );
      flush(10);
      act(() => {
        ref.current?.snapTo(1);
      });
      expect(onOpenChangeComplete.mock.calls).toEqual([[true]]);
      flush(1000);
      expect(onOpenChangeComplete).toHaveBeenCalledTimes(1);

      const late = jest.fn();
      const second = render(<Sheet open={false} onOpenChangeComplete={late} />);
      second.rerender(<Sheet open onOpenChangeComplete={late} />);
      flush(10);
      second.unmount();
      unmount();
      flush(1000);
      expect(late).not.toHaveBeenCalled();
    });
  });

  describe('fast flicks (fastSwipeDismiss)', () => {
    // Opens at `startRatio` of the 800px viewport, waits `ms`, moves the handle by `dy` and
    // releases immediately: release speed = |dy| / ms px/ms.
    function flick({
      snapPoints,
      startRatio,
      dy,
      ms,
      extra = {}
    }: {
      snapPoints: number[];
      startRatio: number;
      dy: number;
      ms: number;
      extra?: Partial<React.ComponentProps<typeof Drawer>>;
    }) {
      const setOpen = jest.fn();
      const onSnapPointChange = jest.fn();
      const onDragEnd = jest.fn();
      const utils = render(
        <Drawer
          open
          setOpen={setOpen}
          aria-label="Flick"
          snapPoints={snapPoints}
          defaultSnapPoint={startRatio}
          onSnapPointChange={onSnapPointChange}
          onDragEnd={onDragEnd}
          {...extra}
        >
          <div>c</div>
        </Drawer>
      );
      flush(400);
      const handle = screen.getByTestId('drawer-handle');
      fireEvent.mouseDown(handle, { button: 0, clientY: 400 });
      act(() => {
        jest.advanceTimersByTime(ms);
      });
      fireEvent.mouseMove(window, { clientY: 400 + dy });
      fireEvent.mouseUp(window);
      return { setOpen, onSnapPointChange, onDragEnd, ...utils };
    }

    it('a quick downward flick from the top snap point steps to the next lower point', () => {
      const { setOpen, onSnapPointChange, onDragEnd } = flick({ snapPoints: [0, 0.5, 1], startRatio: 1, dy: 60, ms: 100 });
      expect(setOpen).not.toHaveBeenCalledWith(false);
      expect(onSnapPointChange).toHaveBeenLastCalledWith(0.5, 1);
      expect(onDragEnd).toHaveBeenCalledWith(expect.objectContaining({ snapPoint: 0.5, snapIndex: 1, dismissed: false }));
    });

    it('a quick downward flick from the lowest non-zero snap point dismisses', () => {
      const { setOpen, onDragEnd } = flick({ snapPoints: [0, 0.5, 1], startRatio: 0.5, dy: 60, ms: 100 });
      expect(setOpen).toHaveBeenCalledWith(false);
      expect(onDragEnd).toHaveBeenCalledWith(expect.objectContaining({ dismissed: true }));
    });

    it('a quick upward flick steps to the next higher point instead of the nearest', () => {
      const { onSnapPointChange } = flick({ snapPoints: [0, 0.25, 0.5, 1], startRatio: 0.25, dy: -60, ms: 100 });
      // released at 0.325 (nearest would be 0.25)
      expect(onSnapPointChange).toHaveBeenLastCalledWith(0.5, 2);
    });

    it('treats a release just below the flick threshold as a slow drag (nearest point)', () => {
      // 0.4 px/ms (< 0.5): down 40px from 800 -> 0.95, nearest is 1
      const down = flick({ snapPoints: [0, 0.5, 1], startRatio: 1, dy: 40, ms: 100 });
      expect(down.setOpen).not.toHaveBeenCalled();
      expect(down.onSnapPointChange).toHaveBeenLastCalledWith(1, 2);
      down.unmount();
      // 0.4 px/ms upward from 0.25: released at 0.3, nearest 0.25
      const up = flick({ snapPoints: [0, 0.25, 0.5, 1], startRatio: 0.25, dy: -40, ms: 100 });
      expect(up.onSnapPointChange).toHaveBeenLastCalledWith(0.25, 1);
    });

    it('treats a release just above the flick threshold as a flick', () => {
      // 0.6 px/ms: down 60px from 0.75 -> 0.675, next lower is 0.5
      const down = flick({ snapPoints: [0, 0.5, 0.75, 1], startRatio: 0.75, dy: 60, ms: 100 });
      expect(down.onSnapPointChange).toHaveBeenLastCalledWith(0.5, 1);
      down.unmount();
      const up = flick({ snapPoints: [0, 0.5, 0.75, 1], startRatio: 0.5, dy: -60, ms: 100 });
      expect(up.onSnapPointChange).toHaveBeenLastCalledWith(0.75, 2);
    });

    it('single snap point drawers: dismiss with 0, stay without 0 or when not dismissible', () => {
      const withZero = flick({ snapPoints: [0, 1], startRatio: 1, dy: 60, ms: 100 });
      expect(withZero.setOpen).toHaveBeenCalledWith(false);
      withZero.unmount();

      const noZero = flick({ snapPoints: [1], startRatio: 1, dy: 60, ms: 100 });
      expect(noZero.setOpen).not.toHaveBeenCalled();
      expect(noZero.onSnapPointChange).toHaveBeenLastCalledWith(1, 0);
      noZero.unmount();

      const notDismissible = flick({ snapPoints: [0, 0.5, 1], startRatio: 0.5, dy: 60, ms: 100, extra: { dismissible: false } });
      expect(notDismissible.setOpen).not.toHaveBeenCalled();
      expect(notDismissible.onSnapPointChange).toHaveBeenLastCalledWith(0.5, 1);
      notDismissible.unmount();

      const up = flick({ snapPoints: [0, 1], startRatio: 1, dy: -60, ms: 100 });
      expect(up.setOpen).not.toHaveBeenCalled();
      expect(up.onSnapPointChange).toHaveBeenLastCalledWith(1, 1);
    });

    it('fastSwipeDismiss="any" keeps the 2.6 behaviour', () => {
      const down = flick({ snapPoints: [0, 0.5, 1], startRatio: 1, dy: 60, ms: 100, extra: { fastSwipeDismiss: 'any' } });
      expect(down.setOpen).toHaveBeenCalledWith(false);
      down.unmount();
      const up = flick({ snapPoints: [0, 0.25, 0.5, 1], startRatio: 0.25, dy: -60, ms: 100, extra: { fastSwipeDismiss: 'any' } });
      expect(up.onSnapPointChange).toHaveBeenLastCalledWith(0.25, 1);
    });

    it('slow releases below dismissThreshold still dismiss', () => {
      const { setOpen } = flick({ snapPoints: [0, 0.5, 1], startRatio: 0.5, dy: 250, ms: 1000 });
      expect(setOpen).toHaveBeenCalledWith(false);
    });

    it('controlled activeSnapPoint receives the sequential target', () => {
      const { onSnapPointChange, setOpen } = flick({
        snapPoints: [0, 0.5, 1],
        startRatio: 1,
        dy: 60,
        ms: 100,
        extra: { activeSnapPoint: 1 }
      });
      expect(setOpen).not.toHaveBeenCalled();
      expect(onSnapPointChange).toHaveBeenLastCalledWith(0.5, 1);
    });
  });
});
