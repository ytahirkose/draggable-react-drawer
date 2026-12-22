import React, { StrictMode } from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import Drawer from '../Drawer';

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
});
