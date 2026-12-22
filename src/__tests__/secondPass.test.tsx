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
});
