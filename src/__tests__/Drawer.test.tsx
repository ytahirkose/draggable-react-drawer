import React from 'react';
import { renderToString } from 'react-dom/server';
import { render, screen, fireEvent, act } from '@testing-library/react';
import Drawer from '../Drawer';
import type { DrawerRef } from '../types';

describe('Drawer Component', () => {
  const defaultProps = {
    open: false,
    setOpen: jest.fn(),
    children: <div>Test Content</div>
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    document.body.style.overflow = '';
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('renders when open is true and hides when open is false', () => {
    const { rerender } = render(<Drawer {...defaultProps} open={true} />);
    expect(screen.getByText('Test Content')).toBeInTheDocument();

    rerender(<Drawer {...defaultProps} open={false} />);
    act(() => {
      jest.advanceTimersByTime(350);
    });
    expect(screen.queryByText('Test Content')).not.toBeInTheDocument();
  });

  it('does not render initially when open is false', () => {
    render(<Drawer {...defaultProps} open={false} />);
    expect(screen.queryByText('Test Content')).not.toBeInTheDocument();
  });

  it('calls setOpen(false) when backdrop is clicked', () => {
    const setOpen = jest.fn();
    render(<Drawer {...defaultProps} open={true} setOpen={setOpen} backdrop={true} />);

    const backdrop = document.querySelector('.draggable-react-drawer-backdrop') as HTMLElement;
    fireEvent.click(backdrop);

    expect(setOpen).toHaveBeenCalledWith(false);
  });

  it('respects closeOnBackdropClick={false}', () => {
    const setOpen = jest.fn();
    render(
      <Drawer
        {...defaultProps}
        open={true}
        setOpen={setOpen}
        backdrop={true}
        closeOnBackdropClick={false}
      />
    );

    const backdrop = document.querySelector('.draggable-react-drawer-backdrop') as HTMLElement;
    fireEvent.click(backdrop);

    expect(setOpen).not.toHaveBeenCalled();
  });

  it('does not show backdrop when backdrop is false', () => {
    render(<Drawer {...defaultProps} open={true} backdrop={false} />);
    expect(document.querySelector('.draggable-react-drawer-backdrop')).not.toBeInTheDocument();
  });

  it('closes on Escape key and respects closeOnEscape={false}', () => {
    const setOpen = jest.fn();
    const { rerender } = render(<Drawer {...defaultProps} open={true} setOpen={setOpen} />);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(setOpen).toHaveBeenCalledWith(false);

    setOpen.mockClear();
    rerender(<Drawer {...defaultProps} open={true} setOpen={setOpen} closeOnEscape={false} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(setOpen).not.toHaveBeenCalled();
  });

  it('applies custom className, style, and animationDuration', () => {
    render(
      <Drawer
        {...defaultProps}
        open={true}
        className="custom-class"
        style={{ backgroundColor: 'red' }}
        animationDuration={500}
      />
    );
    const drawer = screen.getByRole('dialog');
    expect(drawer).toHaveClass('draggable-react-drawer', 'custom-class');
    expect(drawer).toHaveStyle({ backgroundColor: 'rgb(255, 0, 0)' });
    expect(drawer).toHaveStyle('transition: height 500ms ease-in-out');
  });

  it('has proper accessibility attributes', () => {
    render(
      <Drawer
        {...defaultProps}
        open={true}
        aria-label="Test Drawer"
        aria-labelledby="drawer-title"
        aria-describedby="drawer-description"
      />
    );

    const drawer = screen.getByRole('dialog');
    expect(drawer).toHaveAttribute('aria-modal', 'true');
    expect(drawer).toHaveAttribute('aria-label', 'Test Drawer');
    expect(drawer).toHaveAttribute('aria-labelledby', 'drawer-title');
    expect(drawer).toHaveAttribute('aria-describedby', 'drawer-description');
  });

  it('supports drag-to-snap and swipe-to-dismiss gestures', () => {
    const setOpen = jest.fn();
    const onSnapPointChange = jest.fn();
    render(
      <Drawer
        {...defaultProps}
        open={true}
        setOpen={setOpen}
        verticalRatio={50}
        snapPoints={[0, 0.25, 0.5, 0.75, 1]}
        onSnapPointChange={onSnapPointChange}
      />
    );

    const handle = screen.getByTestId('drawer-handle');
    // Drag down past dismiss threshold (window.innerHeight = 800, start = 400px -> drag down 320px -> 80px = 10%)
    fireEvent.mouseDown(handle, { button: 0, clientY: 400 });
    fireEvent.mouseMove(window, { clientY: 720 });
    fireEvent.mouseUp(window);

    expect(setOpen).toHaveBeenCalledWith(false);
    expect(onSnapPointChange).toHaveBeenCalledWith(0, 0);
  });

  it('supports position="left" and locks body scroll while open', () => {
    const { unmount } = render(
      <Drawer {...defaultProps} open={true} position="left" lockScroll={true} />
    );

    const drawer = screen.getByRole('dialog');
    expect(drawer).toHaveStyle('left: 0px');
    expect(drawer).toHaveStyle('transition: width 300ms ease-in-out');
    expect(document.body.style.overflow).toBe('hidden');

    unmount();
    expect(document.body.style.overflow).toBe('');
  });

  it('restores document.body.style.overflow cleanly across rapid open -> close -> open -> close cycling', () => {
    document.body.style.overflow = 'auto';

    const { rerender, unmount } = render(
      <Drawer {...defaultProps} open={true} lockScroll={true} animationDuration={300}>
        <div>Cycle Content</div>
      </Drawer>
    );
    expect(document.body.style.overflow).toBe('hidden');

    // Rapidly close and re-open before exit animation finishes
    rerender(
      <Drawer {...defaultProps} open={false} lockScroll={true} animationDuration={300}>
        <div>Cycle Content</div>
      </Drawer>
    );
    act(() => {
      jest.advanceTimersByTime(100);
    });
    expect(document.body.style.overflow).toBe('hidden');

    rerender(
      <Drawer {...defaultProps} open={true} lockScroll={true} animationDuration={300}>
        <div>Cycle Content</div>
      </Drawer>
    );
    act(() => {
      jest.advanceTimersByTime(50);
    });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(document.body.style.overflow).toBe('hidden');

    // Close again and let exit transition finish completely
    rerender(
      <Drawer {...defaultProps} open={false} lockScroll={true} animationDuration={300}>
        <div>Cycle Content</div>
      </Drawer>
    );
    act(() => {
      jest.advanceTimersByTime(150);
    });
    expect(document.body.style.overflow).toBe('hidden');

    act(() => {
      jest.advanceTimersByTime(200);
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('auto');

    // Second cycle starting from empty overflow, unmounted mid-close
    document.body.style.overflow = '';
    rerender(
      <Drawer {...defaultProps} open={true} lockScroll={true} animationDuration={300}>
        <div>Cycle Content</div>
      </Drawer>
    );
    expect(document.body.style.overflow).toBe('hidden');

    rerender(
      <Drawer {...defaultProps} open={false} lockScroll={true} animationDuration={300}>
        <div>Cycle Content</div>
      </Drawer>
    );
    rerender(
      <Drawer {...defaultProps} open={true} lockScroll={true} animationDuration={300}>
        <div>Cycle Content</div>
      </Drawer>
    );
    rerender(
      <Drawer {...defaultProps} open={false} lockScroll={true} animationDuration={300}>
        <div>Cycle Content</div>
      </Drawer>
    );
    unmount();
    expect(document.body.style.overflow).toBe('');
  });

  it('exposes imperative ref methods (snapTo, setHeight, close)', () => {
    const ref = React.createRef<DrawerRef>();
    const setOpen = jest.fn();
    render(<Drawer {...defaultProps} ref={ref} open={true} setOpen={setOpen} />);

    expect(ref.current?.open).toBe(true);
    expect(ref.current?.element).toBe(screen.getByRole('dialog'));

    act(() => {
      ref.current?.snapTo(2);
    });
    expect(ref.current?.element).toHaveStyle('height: 400px');

    act(() => {
      ref.current?.close();
    });
    expect(setOpen).toHaveBeenCalledWith(false);
  });

  it('calls onBackdropClick when provided', () => {
    const onBackdropClick = jest.fn();
    render(
      <Drawer {...defaultProps} open={true} backdrop={true} onBackdropClick={onBackdropClick} />
    );

    const backdrop = document.querySelector('.draggable-react-drawer-backdrop') as HTMLElement;
    fireEvent.click(backdrop);

    expect(onBackdropClick).toHaveBeenCalledTimes(1);
  });

  it('is SSR-safe via renderToString', () => {
    const html = renderToString(
      <Drawer open={true} setOpen={() => {}}>
        <span>SSR Content</span>
      </Drawer>
    );
    expect(html).toContain('SSR Content');
  });

  it('focuses dialog on dynamic open, traps Tab, and restores focus on close', () => {
    function Harness() {
      const [open, setOpen] = React.useState(false);
      return (
        <div>
          <button data-testid="trigger" onClick={() => setOpen(true)}>
            Open
          </button>
          <Drawer open={open} setOpen={setOpen} aria-label="Focus Drawer">
            <button data-testid="first-btn">First</button>
            <button data-testid="last-btn" onClick={() => setOpen(false)}>
              Close
            </button>
          </Drawer>
        </div>
      );
    }

    render(<Harness />);
    const trigger = screen.getByTestId('trigger');
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog');
    expect(document.activeElement).toBe(dialog);

    const firstBtn = screen.getByTestId('first-btn');
    const lastBtn = screen.getByTestId('last-btn');

    lastBtn.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(firstBtn);

    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(lastBtn);

    fireEvent.click(lastBtn);
    expect(document.activeElement).toBe(trigger);
  });

  it('preserves snapTo target with inline onHeightChange and calls onCloseComplete', () => {
    const ref = React.createRef<DrawerRef>();
    const onCloseComplete = jest.fn();

    function Controlled() {
      const [open, setOpen] = React.useState(true);
      const [size, setSize] = React.useState(0);
      return (
        <div>
          <span data-testid="size">{size}</span>
          <Drawer
            ref={ref}
            open={open}
            setOpen={setOpen}
            verticalRatio={50}
            snapPoints={[0, 0.25, 0.5, 0.75, 1]}
            onHeightChange={(next) => setSize(next)}
            onCloseComplete={onCloseComplete}
          >
            <div>Content</div>
          </Drawer>
        </div>
      );
    }

    render(<Controlled />);

    act(() => {
      ref.current?.snapTo(3); // 0.75 * 800 = 600px
    });
    expect(ref.current?.element).toHaveStyle('height: 600px');
    expect(screen.getByTestId('size')).toHaveTextContent('600');

    act(() => {
      ref.current?.close();
    });
    act(() => {
      jest.advanceTimersByTime(350);
    });
    expect(onCloseComplete).toHaveBeenCalledTimes(1);
  });

  it('supports position="right" horizontal drag, top handle placement, dragHandle={false}, and handleStyle', () => {
    const onSnapPointChange = jest.fn();
    const setOpen = jest.fn();
    const { rerender } = render(
      <Drawer
        open={true}
        setOpen={setOpen}
        position="right"
        verticalRatio={50}
        snapPoints={[0, 0.25, 0.5, 0.75, 1]}
        handleStyle={{ backgroundColor: 'rgb(240, 240, 240)' }}
        onSnapPointChange={onSnapPointChange}
      >
        <div>Right Panel</div>
      </Drawer>
    );

    const dialog = screen.getByRole('dialog');
    const handle = screen.getByTestId('drawer-handle');
    expect(dialog).toHaveStyle('flex-direction: row');
    expect(handle).toHaveStyle('background-color: rgb(240, 240, 240)');

    // window.innerWidth defaults to 1024 in jsdom; 50% = 512px -> drag left 256px -> 768px (75% snap)
    fireEvent.mouseDown(handle, { button: 0, clientX: 512 });
    fireEvent.mouseMove(window, { clientX: 256 });
    fireEvent.mouseUp(window);
    expect(onSnapPointChange).toHaveBeenCalledWith(0.75, 3);

    rerender(
      <Drawer open={true} setOpen={setOpen} position="top" dragHandle={false}>
        <div data-testid="panel-surface">Top Without Handle</div>
      </Drawer>
    );
    expect(screen.queryByTestId('drawer-handle')).not.toBeInTheDocument();
    expect(screen.getByRole('dialog')).toHaveStyle('flex-direction: column');
  });

  describe('nestedScroll handoff', () => {
    function setupScrollMetrics(
      el: HTMLElement,
      metrics: {
        scrollHeight?: number;
        clientHeight?: number;
        scrollTop?: number;
        scrollWidth?: number;
        clientWidth?: number;
        scrollLeft?: number;
      }
    ) {
      if (metrics.scrollHeight !== undefined) {
        Object.defineProperty(el, 'scrollHeight', { configurable: true, value: metrics.scrollHeight });
      }
      if (metrics.clientHeight !== undefined) {
        Object.defineProperty(el, 'clientHeight', { configurable: true, value: metrics.clientHeight });
      }
      if (metrics.scrollTop !== undefined) {
        Object.defineProperty(el, 'scrollTop', { configurable: true, writable: true, value: metrics.scrollTop });
      }
      if (metrics.scrollWidth !== undefined) {
        Object.defineProperty(el, 'scrollWidth', { configurable: true, value: metrics.scrollWidth });
      }
      if (metrics.clientWidth !== undefined) {
        Object.defineProperty(el, 'clientWidth', { configurable: true, value: metrics.clientWidth });
      }
      if (metrics.scrollLeft !== undefined) {
        Object.defineProperty(el, 'scrollLeft', { configurable: true, writable: true, value: metrics.scrollLeft });
      }
    }

    it('blocks bottom drawer drag while scrolling list or when scrollTop > 0, and hands off at scrollTop <= 0', () => {
      const setOpen = jest.fn();
      const onHeightChange = jest.fn();
      const onSnapPointChange = jest.fn();

      render(
        <Drawer
          open={true}
          setOpen={setOpen}
          position="bottom"
          verticalRatio={50}
          snapPoints={[0, 0.25, 0.5, 0.75, 1]}
          onHeightChange={onHeightChange}
          onSnapPointChange={onSnapPointChange}
        >
          <div data-testid="header">Release Notes Header</div>
          <div data-testid="scroll-list" style={{ overflowY: 'auto', height: '200px' }}>
            <div data-testid="list-item">Item 1</div>
          </div>
        </Drawer>
      );

      const list = screen.getByTestId('scroll-list');
      const item = screen.getByTestId('list-item');
      setupScrollMetrics(list, { scrollHeight: 800, clientHeight: 200, scrollTop: 120 });

      onHeightChange.mockClear();

      // 1) scrollTop > 0 and dragging down -> must NOT drag drawer
      fireEvent.mouseDown(item, { button: 0, clientY: 450 });
      fireEvent.mouseMove(window, { clientY: 620 });
      fireEvent.mouseUp(window);
      expect(onHeightChange).not.toHaveBeenCalled();
      expect(onSnapPointChange).not.toHaveBeenCalled();

      // 2) scrollTop === 0, but dragging UP (deltaY < 0, scrolling into list) -> must NOT drag drawer
      list.scrollTop = 0;
      fireEvent.mouseDown(item, { button: 0, clientY: 500 });
      fireEvent.mouseMove(window, { clientY: 350 });
      fireEvent.mouseUp(window);
      expect(onHeightChange).not.toHaveBeenCalled();
      expect(onSnapPointChange).not.toHaveBeenCalled();

      // 3) scrollTop === 0 and dragging DOWN (deltaY > 0) -> hands off to drawer drag and dismisses!
      fireEvent.mouseDown(item, { button: 0, clientY: 450 });
      fireEvent.mouseMove(window, { clientY: 750 });
      fireEvent.mouseUp(window);
      expect(setOpen).toHaveBeenCalledWith(false);
      expect(onSnapPointChange).toHaveBeenCalledWith(0, 0);
    });

    it('still drags cleanly from .drawer-handle or non-scrollable header even when list is scrolled', () => {
      const setOpen = jest.fn();
      const onSnapPointChange = jest.fn();

      render(
        <Drawer
          open={true}
          setOpen={setOpen}
          position="bottom"
          verticalRatio={50}
          snapPoints={[0, 0.25, 0.5, 0.75, 1]}
          onSnapPointChange={onSnapPointChange}
        >
          <div data-testid="non-scroll-header">Sticky Header</div>
          <div data-testid="scroll-list" style={{ overflowY: 'auto' }}>
            <div>Scrolled Item</div>
          </div>
        </Drawer>
      );

      const list = screen.getByTestId('scroll-list');
      setupScrollMetrics(list, { scrollHeight: 800, clientHeight: 200, scrollTop: 250 });

      // Non-scrollable header drags up to 75% (400px -> 600px)
      fireEvent.mouseDown(screen.getByTestId('non-scroll-header'), { button: 0, clientY: 500 });
      fireEvent.mouseMove(window, { clientY: 300 });
      fireEvent.mouseUp(window);
      expect(onSnapPointChange).toHaveBeenLastCalledWith(0.75, 3);

      // Built-in handle also drags down cleanly regardless of list scrollTop (slow drag snaps to 0.5)
      fireEvent.mouseDown(screen.getByTestId('drawer-handle'), { button: 0, clientY: 300 });
      act(() => {
        jest.advanceTimersByTime(600);
      });
      fireEvent.mouseMove(window, { clientY: 500 });
      fireEvent.mouseUp(window);
      expect(onSnapPointChange).toHaveBeenLastCalledWith(0.5, 2);
    });

    it('enforces symmetric boundaries for top, left, and right drawers, and allows bypass with nestedScroll={false}', () => {
      const setOpen = jest.fn();
      const onSnapPointChange = jest.fn();

      // TOP position: requires scrollTop + clientHeight >= scrollHeight - 1 when dragging up (deltaY < 0)
      const { rerender } = render(
        <Drawer
          open={true}
          setOpen={setOpen}
          position="top"
          verticalRatio={50}
          snapPoints={[0, 0.5, 1]}
          onSnapPointChange={onSnapPointChange}
        >
          <div data-testid="top-scroll" style={{ overflowY: 'auto' }}>
            Top Scroll Content
          </div>
        </Drawer>
      );

      const topScroll = screen.getByTestId('top-scroll');
      setupScrollMetrics(topScroll, { scrollHeight: 500, clientHeight: 200, scrollTop: 100 });

      fireEvent.mouseDown(topScroll, { button: 0, clientY: 300 });
      fireEvent.mouseMove(window, { clientY: 150 });
      fireEvent.mouseUp(window);
      expect(onSnapPointChange).not.toHaveBeenCalled();

      topScroll.scrollTop = 300; // 300 + 200 >= 499
      fireEvent.mouseDown(topScroll, { button: 0, clientY: 300 });
      fireEvent.mouseMove(window, { clientY: 50 });
      fireEvent.mouseUp(window);
      expect(setOpen).toHaveBeenCalledWith(false);

      // RIGHT position: requires scrollLeft <= 0 when dragging right (deltaX > 0)
      setOpen.mockClear();
      onSnapPointChange.mockClear();
      rerender(
        <Drawer
          open={true}
          setOpen={setOpen}
          position="right"
          verticalRatio={50}
          snapPoints={[0, 0.5, 1]}
          onSnapPointChange={onSnapPointChange}
        >
          <div data-testid="right-scroll" style={{ overflowX: 'scroll' }}>
            Wide Horizontal Table
          </div>
        </Drawer>
      );

      const rightScroll = screen.getByTestId('right-scroll');
      setupScrollMetrics(rightScroll, { scrollWidth: 900, clientWidth: 300, scrollLeft: 80 });

      fireEvent.mouseDown(rightScroll, { button: 0, clientX: 600 });
      fireEvent.mouseMove(window, { clientX: 850 });
      fireEvent.mouseUp(window);
      expect(onSnapPointChange).not.toHaveBeenCalled();

      rightScroll.scrollLeft = 0;
      fireEvent.mouseDown(rightScroll, { button: 0, clientX: 600 });
      fireEvent.mouseMove(window, { clientX: 950 });
      fireEvent.mouseUp(window);
      expect(onSnapPointChange).toHaveBeenCalledWith(0, 0);

      // LEFT position: requires scrollLeft + clientWidth >= scrollWidth - 1 when dragging left (deltaX < 0)
      setOpen.mockClear();
      onSnapPointChange.mockClear();
      rerender(
        <Drawer
          open={true}
          setOpen={setOpen}
          position="left"
          verticalRatio={50}
          snapPoints={[0, 0.5, 1]}
          onSnapPointChange={onSnapPointChange}
        >
          <div data-testid="left-scroll" style={{ overflowX: 'auto' }}>
            Wide Left Content
          </div>
        </Drawer>
      );

      const leftScroll = screen.getByTestId('left-scroll');
      setupScrollMetrics(leftScroll, { scrollWidth: 900, clientWidth: 300, scrollLeft: 100 });

      fireEvent.mouseDown(leftScroll, { button: 0, clientX: 400 });
      fireEvent.mouseMove(window, { clientX: 100 });
      fireEvent.mouseUp(window);
      expect(onSnapPointChange).not.toHaveBeenCalled();

      leftScroll.scrollLeft = 600; // 600 + 300 >= 899
      fireEvent.mouseDown(leftScroll, { button: 0, clientX: 400 });
      fireEvent.mouseMove(window, { clientX: 50 });
      fireEvent.mouseUp(window);
      expect(onSnapPointChange).toHaveBeenCalledWith(0, 0);

      // nestedScroll={false} bypasses scroll check
      setOpen.mockClear();
      onSnapPointChange.mockClear();
      rerender(
        <Drawer
          open={true}
          setOpen={setOpen}
          position="bottom"
          verticalRatio={50}
          snapPoints={[0, 0.5, 1]}
          nestedScroll={false}
          onSnapPointChange={onSnapPointChange}
        >
          <div data-testid="bypass-scroll" style={{ overflowY: 'auto' }}>
            Bypassed Scroll
          </div>
        </Drawer>
      );
      const bypassScroll = screen.getByTestId('bypass-scroll');
      setupScrollMetrics(bypassScroll, { scrollHeight: 900, clientHeight: 200, scrollTop: 200 });
      fireEvent.mouseDown(bypassScroll, { button: 0, clientY: 400 });
      fireEvent.mouseMove(window, { clientY: 750 });
      fireEvent.mouseUp(window);
      expect(onSnapPointChange).toHaveBeenCalledWith(0, 0);
    });

    it('handles horizontal nested scroll container handoff for right and left drawers across mid-scroll and edge boundaries', () => {
      const setOpen = jest.fn();
      const onHeightChange = jest.fn();
      const onSnapPointChange = jest.fn();

      const { rerender } = render(
        <Drawer
          open={true}
          setOpen={setOpen}
          position="right"
          verticalRatio={50}
          snapPoints={[0, 0.25, 0.5, 0.75, 1]}
          onHeightChange={onHeightChange}
          onSnapPointChange={onSnapPointChange}
        >
          <div data-testid="outer-x" style={{ overflowX: 'auto' }}>
            <div data-testid="inner-x" style={{ overflowX: 'auto' }}>
              <div data-testid="vertical-only" style={{ overflowY: 'auto' }}>
                <span data-testid="x-cell">Horizontal Item</span>
              </div>
            </div>
          </div>
        </Drawer>
      );

      act(() => {
        jest.advanceTimersByTime(50);
      });
      onHeightChange.mockClear();

      const outerX = screen.getByTestId('outer-x');
      const innerX = screen.getByTestId('inner-x');
      const verticalOnly = screen.getByTestId('vertical-only');
      const cell = screen.getByTestId('x-cell');

      setupScrollMetrics(outerX, { scrollWidth: 800, clientWidth: 300, scrollLeft: 60 });
      setupScrollMetrics(innerX, { scrollWidth: 600, clientWidth: 200, scrollLeft: 40 });
      setupScrollMetrics(verticalOnly, { scrollHeight: 900, clientHeight: 200, scrollTop: 150, scrollWidth: 200, clientWidth: 200 });

      // 1) position="right": mid-scroll blocks right drag
      fireEvent.mouseDown(cell, { button: 0, clientX: 600 });
      fireEvent.mouseMove(window, { clientX: 820 });
      fireEvent.mouseUp(window);
      expect(onHeightChange).not.toHaveBeenCalled();
      expect(onSnapPointChange).not.toHaveBeenCalled();

      // 2) Inner at edge (0) while outer still scrolled (60) -> still blocked
      innerX.scrollLeft = 0;
      fireEvent.mouseDown(cell, { button: 0, clientX: 600 });
      fireEvent.mouseMove(window, { clientX: 820 });
      fireEvent.mouseUp(window);
      expect(onHeightChange).not.toHaveBeenCalled();
      expect(onSnapPointChange).not.toHaveBeenCalled();

      // 3) Both horizontal containers at left edge (0), but dragging LEFT (rawDelta < 0) scrolls into list -> blocked
      outerX.scrollLeft = 0;
      fireEvent.mouseDown(cell, { button: 0, clientX: 600 });
      fireEvent.mouseMove(window, { clientX: 380 });
      fireEvent.mouseUp(window);
      expect(onHeightChange).not.toHaveBeenCalled();
      expect(onSnapPointChange).not.toHaveBeenCalled();

      // 4) Both horizontal containers at left edge (0) and dragging RIGHT (rawDelta > 0) -> hands off to drawer drag
      // Vertical-only ancestor with scrollTop=150 does not block horizontal axis
      fireEvent.mouseDown(cell, { button: 0, clientX: 600 });
      fireEvent.mouseMove(window, { clientX: 920 });
      fireEvent.mouseUp(window);
      expect(onHeightChange).toHaveBeenCalled();
      expect(setOpen).toHaveBeenCalledWith(false);
      expect(onSnapPointChange).toHaveBeenCalledWith(0, 0);

      // 5) position="left": symmetric horizontal edge check with subpixel -1 tolerance
      setOpen.mockClear();
      onHeightChange.mockClear();
      onSnapPointChange.mockClear();
      rerender(
        <Drawer
          open={true}
          setOpen={setOpen}
          position="left"
          verticalRatio={50}
          snapPoints={[0, 0.25, 0.5, 0.75, 1]}
          onHeightChange={onHeightChange}
          onSnapPointChange={onSnapPointChange}
        >
          <div data-testid="left-x" style={{ overflowX: 'auto' }}>
            <span data-testid="left-x-cell">Left Horizontal Item</span>
          </div>
        </Drawer>
      );

      act(() => {
        jest.advanceTimersByTime(50);
      });
      onHeightChange.mockClear();

      const leftX = screen.getByTestId('left-x');
      const leftCell = screen.getByTestId('left-x-cell');
      setupScrollMetrics(leftX, { scrollWidth: 900, clientWidth: 300, scrollLeft: 120 });

      // Mid-scroll blocks dragging left
      fireEvent.mouseDown(leftCell, { button: 0, clientX: 400 });
      fireEvent.mouseMove(window, { clientX: 120 });
      fireEvent.mouseUp(window);
      expect(onHeightChange).not.toHaveBeenCalled();
      expect(onSnapPointChange).not.toHaveBeenCalled();

      // At right edge within -1px tolerance (599 + 300 >= 899):
      // Dragging RIGHT (rawDelta > 0) scrolls back into list -> blocked
      leftX.scrollLeft = 599;
      fireEvent.mouseDown(leftCell, { button: 0, clientX: 400 });
      fireEvent.mouseMove(window, { clientX: 620 });
      fireEvent.mouseUp(window);
      expect(onHeightChange).not.toHaveBeenCalled();
      expect(onSnapPointChange).not.toHaveBeenCalled();

      // Dragging LEFT (rawDelta < 0) at right edge hands off cleanly and dismisses
      fireEvent.mouseDown(leftCell, { button: 0, clientX: 400 });
      fireEvent.mouseMove(window, { clientX: 80 });
      fireEvent.mouseUp(window);
      expect(onHeightChange).toHaveBeenCalled();
      expect(setOpen).toHaveBeenCalledWith(false);
      expect(onSnapPointChange).toHaveBeenCalledWith(0, 0);
    });
  });

  describe('spring physics animation', () => {
    it('animates snap settle with requestAnimationFrame and preserves release velocity', () => {
      const onHeightChange = jest.fn();
      const onSnapPointChange = jest.fn();
      const setOpen = jest.fn();

      render(
        <Drawer
          open={true}
          setOpen={setOpen}
          verticalRatio={50}
          snapPoints={[0, 0.25, 0.5, 0.75, 1]}
          spring={{ stiffness: 280, damping: 24, mass: 1 }}
          onHeightChange={onHeightChange}
          onSnapPointChange={onSnapPointChange}
        >
          <div>Spring Content</div>
        </Drawer>
      );

      // Flush initial open rAF
      act(() => {
        jest.advanceTimersByTime(50);
      });
      onHeightChange.mockClear();

      const handle = screen.getByTestId('drawer-handle');
      // Start at 400px (50%), drag to 550px (68.75% -> snaps to 75% = 600px)
      fireEvent.mouseDown(handle, { button: 0, clientY: 400 });
      act(() => {
        jest.advanceTimersByTime(20);
      });
      fireEvent.mouseMove(window, { clientY: 250 });
      fireEvent.mouseUp(window);

      expect(onSnapPointChange).toHaveBeenCalledWith(0.75, 3);
      // During active spring rAF, CSS transition is disabled
      expect(screen.getByRole('dialog')).toHaveStyle('transition: none');

      act(() => {
        jest.advanceTimersByTime(1200);
      });

      // Multiple intermediate spring frames emitted before settling at 600px
      expect(onHeightChange.mock.calls.length).toBeGreaterThan(3);
      expect(screen.getByRole('dialog')).toHaveStyle('height: 600px');
      expect(screen.getByRole('dialog')).toHaveStyle('transition: height 300ms ease-in-out');
    });

    it('cancels spring animation via cancelAnimationFrame on new drag start and unmount', () => {
      const cancelSpy = jest.spyOn(globalThis, 'cancelAnimationFrame');
      const setOpen = jest.fn();

      const { unmount } = render(
        <Drawer
          open={true}
          setOpen={setOpen}
          verticalRatio={50}
          snapPoints={[0, 0.25, 0.5, 0.75, 1]}
          spring={true}
        >
          <div>Spring Cancel Test</div>
        </Drawer>
      );

      act(() => {
        jest.advanceTimersByTime(50);
      });

      const handle = screen.getByTestId('drawer-handle');
      // Release drag to start spring settle toward 600px
      fireEvent.mouseDown(handle, { button: 0, clientY: 400 });
      fireEvent.mouseMove(window, { clientY: 240 });
      fireEvent.mouseUp(window);

      cancelSpy.mockClear();
      // Interrupt spring with new drag start
      fireEvent.mouseDown(handle, { button: 0, clientY: 240 });
      expect(cancelSpy).toHaveBeenCalled();

      // Release again and unmount mid-spring
      fireEvent.mouseMove(window, { clientY: 100 });
      fireEvent.mouseUp(window);
      cancelSpy.mockClear();
      unmount();
      expect(cancelSpy).toHaveBeenCalled();
    });

    it('falls back to standard reduced-motion / no-rAF settle when prefers-reduced-motion is reduce', () => {
      const origMatchMedia = window.matchMedia;
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        value: jest.fn().mockReturnValue({
          matches: true,
          media: '(prefers-reduced-motion: reduce)',
          addListener: jest.fn(),
          removeListener: jest.fn(),
          addEventListener: jest.fn(),
          removeEventListener: jest.fn(),
          dispatchEvent: jest.fn()
        })
      });

      try {
        const ref = React.createRef<DrawerRef>();
        const setOpen = jest.fn();
        render(
          <Drawer
            ref={ref}
            open={true}
            setOpen={setOpen}
            verticalRatio={50}
            snapPoints={[0, 0.5, 1]}
            spring={true}
          >
            <div>Reduced Motion Spring Fallback</div>
          </Drawer>
        );

        act(() => {
          ref.current?.snapTo(2); // 100% -> 800px immediately without rAF spring loop
        });
        expect(ref.current?.element).toHaveStyle('height: 800px');
        expect(ref.current?.element).toHaveStyle('transition: height 0ms ease-in-out');
      } finally {
        Object.defineProperty(window, 'matchMedia', {
          configurable: true,
          value: origMatchMedia
        });
      }
    });

    it('falls back gracefully when requestAnimationFrame is unavailable', () => {
      const origRaf = globalThis.requestAnimationFrame;
      (globalThis as any).requestAnimationFrame = undefined;

      try {
        const ref = React.createRef<DrawerRef>();
        const setOpen = jest.fn();
        render(
          <Drawer
            ref={ref}
            open={true}
            setOpen={setOpen}
            verticalRatio={50}
            snapPoints={[0, 0.5, 1]}
            spring={true}
          >
            <div>No rAF Spring Fallback</div>
          </Drawer>
        );

        act(() => {
          ref.current?.snapTo(2);
        });
        expect(ref.current?.element).toHaveStyle('height: 800px');
      } finally {
        globalThis.requestAnimationFrame = origRaf;
      }
    });

    it('settles custom SpringConfig { stiffness: 320, damping: 28, mass: 1 } and leaves zero lingering rAF callbacks after close and unmount', () => {
      const origRaf = globalThis.requestAnimationFrame;
      const origCancel = globalThis.cancelAnimationFrame;
      const pendingRafs = new Set<number>();

      const rafSpy = jest.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => {
        const id = origRaf((ts) => {
          pendingRafs.delete(id);
          cb(ts);
        });
        pendingRafs.add(id);
        return id;
      });
      const cancelSpy = jest.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation((id) => {
        pendingRafs.delete(id);
        origCancel(id);
      });

      try {
        const setOpen = jest.fn();
        const onHeightChange = jest.fn();
        const onCloseComplete = jest.fn();
        const springConfig = { stiffness: 320, damping: 28, mass: 1 };

        const { rerender, unmount } = render(
          <Drawer
            open={true}
            setOpen={setOpen}
            verticalRatio={50}
            snapPoints={[0, 0.25, 0.5, 0.75, 1]}
            spring={springConfig}
            onHeightChange={onHeightChange}
            onCloseComplete={onCloseComplete}
          >
            <div>Custom Spring Content</div>
          </Drawer>
        );

        // Settle initial open spring to 50% (400px)
        act(() => {
          jest.advanceTimersByTime(1500);
        });
        expect(screen.getByRole('dialog')).toHaveStyle('height: 400px');
        expect(screen.getByRole('dialog')).toHaveStyle('transition: height 300ms ease-in-out');
        expect(pendingRafs.size).toBe(0);

        // Drag and release toward 75% (600px) and verify spring settle
        onHeightChange.mockClear();
        const handle = screen.getByTestId('drawer-handle');
        fireEvent.mouseDown(handle, { button: 0, clientY: 400 });
        fireEvent.mouseMove(window, { clientY: 220 });
        fireEvent.mouseUp(window);

        expect(screen.getByRole('dialog')).toHaveStyle('transition: none');
        expect(pendingRafs.size).toBe(1);

        act(() => {
          jest.advanceTimersByTime(1500);
        });
        expect(onHeightChange.mock.calls.length).toBeGreaterThan(3);
        expect(screen.getByRole('dialog')).toHaveStyle('height: 600px');
        expect(screen.getByRole('dialog')).toHaveStyle('transition: height 300ms ease-in-out');
        expect(pendingRafs.size).toBe(0);

        // Close via open={false} and verify zero lingering rAF callbacks after close completes
        rerender(
          <Drawer
            open={false}
            setOpen={setOpen}
            verticalRatio={50}
            snapPoints={[0, 0.25, 0.5, 0.75, 1]}
            spring={springConfig}
            onHeightChange={onHeightChange}
            onCloseComplete={onCloseComplete}
          >
            <div>Custom Spring Content</div>
          </Drawer>
        );

        act(() => {
          jest.advanceTimersByTime(1500);
        });
        expect(onCloseComplete).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(pendingRafs.size).toBe(0);

        rafSpy.mockClear();
        onHeightChange.mockClear();
        act(() => {
          jest.advanceTimersByTime(2000);
        });
        expect(rafSpy).not.toHaveBeenCalled();
        expect(onHeightChange).not.toHaveBeenCalled();
        expect(pendingRafs.size).toBe(0);

        // Verify zero lingering rAF callbacks when unmounted mid-spring
        const ref = React.createRef<DrawerRef>();
        const secondMount = render(
          <Drawer
            ref={ref}
            open={true}
            setOpen={setOpen}
            verticalRatio={50}
            snapPoints={[0, 0.5, 1]}
            spring={springConfig}
            onHeightChange={onHeightChange}
          >
            <div>Mid-Spring Unmount</div>
          </Drawer>
        );

        act(() => {
          jest.advanceTimersByTime(1500);
        });
        act(() => {
          ref.current?.snapTo(2); // starts spring toward 800px
        });
        act(() => {
          jest.runOnlyPendingTimers(); // execute one frame so spring loop is mid-flight
        });
        expect(pendingRafs.size).toBe(1);

        rafSpy.mockClear();
        cancelSpy.mockClear();
        onHeightChange.mockClear();

        secondMount.unmount();
        unmount();

        expect(cancelSpy).toHaveBeenCalled();
        expect(pendingRafs.size).toBe(0);

        act(() => {
          jest.advanceTimersByTime(2000);
        });
        expect(rafSpy).not.toHaveBeenCalled();
        expect(onHeightChange).not.toHaveBeenCalled();
        expect(pendingRafs.size).toBe(0);
      } finally {
        rafSpy.mockRestore();
        cancelSpy.mockRestore();
      }
    });
  });

  describe('v2.3 bug fixes and features', () => {
    it('locks onto the first active move channel so duplicate pointermove + mousemove do not zero out release velocity', () => {
      const setOpen = jest.fn();
      const onSnapPointChange = jest.fn();

      render(
        <Drawer
          open={true}
          setOpen={setOpen}
          verticalRatio={75}
          snapPoints={[0, 0.25, 0.5, 0.75, 1]}
          dismissThreshold={0.25}
          onSnapPointChange={onSnapPointChange}
        >
          <div>Velocity Channel Test</div>
        </Drawer>
      );

      const handle = screen.getByTestId('drawer-handle');
      // Start at 600px (75% of 800px). Swipe fast down by 160px -> 440px (ratio 0.55 > dismissThreshold 0.25).
      // Only high negative velocity (< -0.5 px/ms) should dismiss!
      fireEvent.mouseDown(handle, { button: 0, clientY: 200 });
      act(() => {
        jest.advanceTimersByTime(10);
      });

      // Dispatch pointermove first, then duplicate mousemove at same coordinate (browser behavior)
      act(() => {
        window.dispatchEvent(Object.assign(new Event('pointermove'), { clientX: 0, clientY: 360 }));
        window.dispatchEvent(new MouseEvent('mousemove', { clientX: 0, clientY: 360 }));
      });
      fireEvent.mouseUp(window);

      expect(setOpen).toHaveBeenCalledWith(false);
      expect(onSnapPointChange).toHaveBeenCalledWith(0, 0);
    });

    it('preserves active snap ratio across keyboardAware viewport resize', () => {
      const origInnerHeight = window.innerHeight;
      const setOpen = jest.fn();
      const ref = React.createRef<DrawerRef>();

      try {
        Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: 800 });
        render(
          <Drawer
            ref={ref}
            open={true}
            setOpen={setOpen}
            verticalRatio={50}
            snapPoints={[0, 0.25, 0.5, 0.75, 1]}
            keyboardAware={true}
          >
            <div>Keyboard Resize Content</div>
          </Drawer>
        );

        expect(screen.getByRole('dialog')).toHaveStyle('height: 400px');

        // Snap to 75% (600px)
        act(() => {
          ref.current?.snapTo(3);
        });
        expect(screen.getByRole('dialog')).toHaveStyle('height: 600px');

        // Simulate virtual keyboard shrinking viewport to 600px
        Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: 600 });
        act(() => {
          window.dispatchEvent(new Event('resize'));
        });

        // Should preserve 0.75 ratio -> 450px instead of resetting to verticalRatio (0.5 -> 300px)
        expect(screen.getByRole('dialog')).toHaveStyle('height: 450px');
      } finally {
        Object.defineProperty(window, 'innerHeight', {
          configurable: true,
          writable: true,
          value: origInnerHeight
        });
      }
    });

    it('ref-counts body scroll lock across overlapping drawers without premature overflow restore', () => {
      document.body.style.overflow = 'scroll';
      const setOpen = jest.fn();

      const first = render(
        <Drawer open={true} setOpen={setOpen} lockScroll={true} aria-label="First Drawer">
          <div>First</div>
        </Drawer>
      );
      expect(document.body.style.overflow).toBe('hidden');

      const second = render(
        <Drawer open={true} setOpen={setOpen} lockScroll={true} aria-label="Second Drawer">
          <div>Second</div>
        </Drawer>
      );
      expect(document.body.style.overflow).toBe('hidden');

      // Closing/unmounting second drawer must keep body overflow locked for first drawer
      second.unmount();
      expect(document.body.style.overflow).toBe('hidden');

      // Closing/unmounting last locked drawer restores original overflow
      first.unmount();
      expect(document.body.style.overflow).toBe('scroll');
    });

    it('subscribes reactively to prefers-reduced-motion changes and cleans up listener on unmount', () => {
      const origMatchMedia = window.matchMedia;
      let matchesState = false;
      const listeners = new Set<(e: MediaQueryListEvent) => void>();

      const addEventListener = jest.fn((event: string, cb: (e: MediaQueryListEvent) => void) => {
        if (event === 'change') listeners.add(cb);
      });
      const removeEventListener = jest.fn((event: string, cb: (e: MediaQueryListEvent) => void) => {
        if (event === 'change') listeners.delete(cb);
      });

      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        value: jest.fn().mockImplementation((query: string) => ({
          get matches() {
            return matchesState;
          },
          media: query,
          addListener: jest.fn(),
          removeListener: jest.fn(),
          addEventListener,
          removeEventListener,
          dispatchEvent: jest.fn()
        }))
      });

      try {
        const ref = React.createRef<DrawerRef>();
        const { unmount } = render(
          <Drawer
            ref={ref}
            open={true}
            setOpen={jest.fn()}
            animationDuration={300}
            spring={true}
            snapPoints={[0, 0.5, 1]}
          >
            <div>Reactive Reduced Motion</div>
          </Drawer>
        );

        expect(screen.getByRole('dialog')).toHaveStyle('transition: height 300ms ease-in-out');
        expect(addEventListener).toHaveBeenCalledWith('change', expect.any(Function));

        // Toggle reduced-motion on dynamically
        matchesState = true;
        act(() => {
          listeners.forEach((cb) => cb({ matches: true } as MediaQueryListEvent));
        });
        expect(screen.getByRole('dialog')).toHaveStyle('transition: height 0ms ease-in-out');

        // snapTo settles immediately without spring rAF while reduced-motion is active
        act(() => {
          ref.current?.snapTo(2);
        });
        expect(screen.getByRole('dialog')).toHaveStyle('height: 800px');

        // Toggle reduced-motion off dynamically
        matchesState = false;
        act(() => {
          listeners.forEach((cb) => cb({ matches: false } as MediaQueryListEvent));
        });
        expect(screen.getByRole('dialog')).toHaveStyle('transition: height 300ms ease-in-out');

        unmount();
        expect(removeEventListener).toHaveBeenCalledWith('change', expect.any(Function));
        expect(listeners.size).toBe(0);
      } finally {
        Object.defineProperty(window, 'matchMedia', {
          configurable: true,
          value: origMatchMedia
        });
      }
    });

    it('supports defaultSnapPoint (taking precedence over verticalRatio) and controlled activeSnapPoint', () => {
      const setOpen = jest.fn();
      const { rerender } = render(
        <Drawer
          open={true}
          setOpen={setOpen}
          verticalRatio={30}
          defaultSnapPoint={0.75}
          snapPoints={[0, 0.25, 0.5, 0.75, 1]}
        >
          <div>Default Snap Content</div>
        </Drawer>
      );

      // defaultSnapPoint 0.75 * 800 = 600px overrides verticalRatio 30 (240px)
      expect(screen.getByRole('dialog')).toHaveStyle('height: 600px');

      // Controlled activeSnapPoint updates panel size dynamically
      rerender(
        <Drawer
          open={true}
          setOpen={setOpen}
          verticalRatio={30}
          activeSnapPoint={0.25}
          snapPoints={[0, 0.25, 0.5, 0.75, 1]}
        >
          <div>Controlled Snap Content</div>
        </Drawer>
      );
      expect(screen.getByRole('dialog')).toHaveStyle('height: 200px');

      rerender(
        <Drawer
          open={true}
          setOpen={setOpen}
          verticalRatio={30}
          activeSnapPoint={0.5}
          snapPoints={[0, 0.25, 0.5, 0.75, 1]}
        >
          <div>Controlled Snap Content</div>
        </Drawer>
      );
      expect(screen.getByRole('dialog')).toHaveStyle('height: 400px');
    });

    it('supports non-modal mode (modal={false}) without stealing focus, trapping Tab, locking scroll, or rendering backdrop unless overridden', () => {
      function NonModalHarness({
        backdrop,
        lockScroll
      }: {
        backdrop?: boolean;
        lockScroll?: boolean;
      }) {
        const [open, setOpen] = React.useState(false);
        return (
          <div>
            <button data-testid="trigger" onClick={() => setOpen(true)}>
              Open Non-Modal
            </button>
            <Drawer
              open={open}
              setOpen={setOpen}
              modal={false}
              backdrop={backdrop}
              lockScroll={lockScroll}
              aria-label="Non-Modal Drawer"
            >
              <button data-testid="inside-first">Inside First</button>
              <button data-testid="inside-last">Inside Last</button>
            </Drawer>
          </div>
        );
      }

      const { rerender } = render(<NonModalHarness />);
      const trigger = screen.getByTestId('trigger');
      trigger.focus();
      fireEvent.click(trigger);

      const dialog = screen.getByRole('dialog');
      expect(dialog).not.toHaveAttribute('aria-modal');
      expect(document.querySelector('.draggable-react-drawer-backdrop')).not.toBeInTheDocument();
      expect(document.body.style.overflow).toBe('');
      // Focus stays on trigger (no focus steal)
      expect(document.activeElement).toBe(trigger);

      // Tab is not trapped inside panel
      const insideLast = screen.getByTestId('inside-last');
      insideLast.focus();
      fireEvent.keyDown(document, { key: 'Tab' });
      expect(document.activeElement).toBe(insideLast);

      // Escape still dismisses when closeOnEscape is true
      fireEvent.keyDown(document, { key: 'Escape' });
      act(() => {
        jest.advanceTimersByTime(350);
      });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

      // Explicit backdrop={true} and lockScroll={true} override modal={false} defaults
      rerender(<NonModalHarness backdrop={true} lockScroll={true} />);
      fireEvent.click(screen.getByTestId('trigger'));
      expect(document.querySelector('.draggable-react-drawer-backdrop')).toBeInTheDocument();
      expect(document.body.style.overflow).toBe('hidden');
    });
  });
  describe('audit bug fixes', () => {
    const dispatchTouch = (
      type: 'touchmove' | 'touchend' | 'touchcancel',
      clientY: number | null,
      target: EventTarget = window
    ) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      const touches = clientY === null ? [] : [{ clientX: 0, clientY }];
      Object.defineProperty(event, 'touches', { value: touches });
      act(() => {
        target.dispatchEvent(event);
      });
      return event;
    };
    const dispatchPointer = (type: string, clientY: number) => {
      act(() => {
        window.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { clientX: 0, clientY }));
      });
    };

    it('tracks touch drags via touchmove (preventDefault) and ignores pointermove/pointercancel for touch gestures', () => {
      const onSnapPointChange = jest.fn();
      render(
        <Drawer
          open={true}
          setOpen={jest.fn()}
          verticalRatio={50}
          snapPoints={[0, 0.25, 0.5, 0.75, 1]}
          onSnapPointChange={onSnapPointChange}
        >
          <div>Touch Content</div>
        </Drawer>
      );
      const dialog = screen.getByRole('dialog');
      const handle = screen.getByTestId('drawer-handle');
      expect(dialog).toHaveStyle('height: 400px');

      fireEvent.touchStart(handle, { touches: [{ clientX: 0, clientY: 400 }] });
      // Browsers dispatch pointermove before touchmove; it must not lock the channel
      dispatchPointer('pointermove', 300);
      expect(dialog).toHaveStyle('height: 400px');

      const move = dispatchTouch('touchmove', 300);
      expect(move.defaultPrevented).toBe(true);
      expect(dialog).toHaveStyle('height: 500px');

      // Browser claims the touch for panning: pointercancel must not end the touch drag
      dispatchPointer('pointercancel', 250);
      const move2 = dispatchTouch('touchmove', 200);
      expect(move2.defaultPrevented).toBe(true);
      expect(dialog).toHaveStyle('height: 600px');

      dispatchTouch('touchend', null);
      expect(onSnapPointChange).toHaveBeenCalledWith(0.75, 3);
      expect(dialog).toHaveStyle('height: 600px');

      // Gesture ended: further touchmoves are ignored
      dispatchTouch('touchmove', 0);
      expect(dialog).toHaveStyle('height: 600px');
    });

    it('ends a touch drag on touchcancel', () => {
      const onSnapPointChange = jest.fn();
      render(
        <Drawer open={true} setOpen={jest.fn()} verticalRatio={50} onSnapPointChange={onSnapPointChange}>
          <div>Touch Cancel</div>
        </Drawer>
      );
      fireEvent.touchStart(screen.getByTestId('drawer-handle'), { touches: [{ clientX: 0, clientY: 400 }] });
      dispatchTouch('touchmove', 380);
      dispatchTouch('touchcancel', null);
      expect(onSnapPointChange).toHaveBeenCalledWith(0.5, 2);
      dispatchTouch('touchmove', 0);
      expect(screen.getByRole('dialog')).toHaveStyle('height: 400px');
    });

    it('still ends mouse-initiated drags on pointercancel', () => {
      const onSnapPointChange = jest.fn();
      render(
        <Drawer open={true} setOpen={jest.fn()} verticalRatio={50} onSnapPointChange={onSnapPointChange}>
          <div>Mouse Cancel</div>
        </Drawer>
      );
      const dialog = screen.getByRole('dialog');
      fireEvent.mouseDown(screen.getByTestId('drawer-handle'), { button: 0, clientY: 400 });
      fireEvent.mouseMove(window, { clientY: 200 });
      expect(dialog).toHaveStyle('height: 600px');
      dispatchPointer('pointercancel', 200);
      expect(onSnapPointChange).toHaveBeenCalledWith(0.75, 3);
      fireEvent.mouseMove(window, { clientY: 0 });
      expect(dialog).toHaveStyle('height: 600px');
    });

    it('sets touch-action: none on the panel only when draggable without nestedScroll', () => {
      // jsdom's CSSStyleDeclaration drops touch-action, so inspect server-rendered markup.
      // The built-in handle always carries one `touch-action:none`.
      const count = (el: React.ReactElement) =>
        (renderToString(el).match(/touch-action:none/g) ?? []).length;
      expect(count(<Drawer open={true} setOpen={() => {}}><div>TA</div></Drawer>)).toBe(1);
      expect(
        count(<Drawer open={true} setOpen={() => {}} nestedScroll={false}><div>TA</div></Drawer>)
      ).toBe(2);
      expect(
        count(
          <Drawer open={true} setOpen={() => {}} nestedScroll={false} draggable={false}>
            <div>TA</div>
          </Drawer>
        )
      ).toBe(1);
    });

    it('maps snapTo and onSnapPointChange indices to the original (unsorted) snapPoints array', () => {
      const ref = React.createRef<DrawerRef>();
      const setOpen = jest.fn();
      const onSnapPointChange = jest.fn();
      render(
        <Drawer
          ref={ref}
          open={true}
          setOpen={setOpen}
          verticalRatio={50}
          snapPoints={[1, Number.NaN, 0.25, 0, 0.5]}
          onSnapPointChange={onSnapPointChange}
        >
          <div>Unsorted</div>
        </Drawer>
      );
      const dialog = screen.getByRole('dialog');

      act(() => ref.current?.snapTo(0));
      expect(dialog).toHaveStyle('height: 800px');
      expect(onSnapPointChange).toHaveBeenLastCalledWith(1, 0);

      act(() => ref.current?.snapTo(2));
      expect(dialog).toHaveStyle('height: 200px');
      expect(onSnapPointChange).toHaveBeenLastCalledWith(0.25, 2);

      // Invalid (NaN) and out-of-range indices are ignored
      onSnapPointChange.mockClear();
      act(() => ref.current?.snapTo(1));
      act(() => ref.current?.snapTo(5));
      expect(onSnapPointChange).not.toHaveBeenCalled();

      // Drag 200px -> ~400px settles on 0.5 which is index 4 in the user's array
      fireEvent.mouseDown(screen.getByTestId('drawer-handle'), { button: 0, clientY: 600 });
      fireEvent.mouseMove(window, { clientY: 400 });
      act(() => {
        jest.advanceTimersByTime(200);
      });
      fireEvent.mouseUp(window);
      expect(onSnapPointChange).toHaveBeenLastCalledWith(0.5, 4);

      // Swipe-to-dismiss reports the original index of 0 (3)
      fireEvent.mouseDown(screen.getByTestId('drawer-handle'), { button: 0, clientY: 400 });
      fireEvent.mouseMove(window, { clientY: 780 });
      fireEvent.mouseUp(window);
      expect(onSnapPointChange).toHaveBeenLastCalledWith(0, 3);
      expect(setOpen).toHaveBeenCalledWith(false);

      act(() => ref.current?.snapTo(3));
      expect(onSnapPointChange).toHaveBeenLastCalledWith(0, 3);
    });

    it('does not re-attach window drag listeners on every frame with an inline snapPoints array', () => {
      const addSpy = jest.spyOn(window, 'addEventListener');
      function InlineSnaps() {
        const [size, setSize] = React.useState(0);
        return (
          <Drawer
            open={true}
            setOpen={() => {}}
            verticalRatio={50}
            snapPoints={[0, 0.5, 1]}
            onHeightChange={setSize}
          >
            <div>{size}</div>
          </Drawer>
        );
      }
      render(<InlineSnaps />);
      addSpy.mockClear();
      fireEvent.mouseDown(screen.getByTestId('drawer-handle'), { button: 0, clientY: 400 });
      for (let y = 390; y >= 300; y -= 10) {
        fireEvent.mouseMove(window, { clientY: y });
      }
      const moveAdds = addSpy.mock.calls.filter(([type]) => type === 'mousemove').length;
      expect(moveAdds).toBe(1);
      fireEvent.mouseUp(window);
      addSpy.mockRestore();
    });

    it('fully controls activeSnapPoint: drag reports target and settles to the prop value', () => {
      const onSnapPointChange = jest.fn();
      function Controlled({ follow }: { follow: boolean }) {
        const [snap, setSnap] = React.useState<number>(0.5);
        return (
          <>
            <button data-testid="reset" onClick={() => setSnap(0.5)}>
              reset
            </button>
            <Drawer
              open={true}
              setOpen={() => {}}
              snapPoints={[0, 0.25, 0.5, 0.75, 1]}
              activeSnapPoint={snap}
              onSnapPointChange={(value, index) => {
                onSnapPointChange(value, index);
                if (follow) setSnap(value);
              }}
            >
              <div>Controlled</div>
            </Drawer>
          </>
        );
      }

      // Parent that follows onSnapPointChange
      const { unmount } = render(<Controlled follow={true} />);
      let dialog = screen.getByRole('dialog');
      expect(dialog).toHaveStyle('height: 400px');
      fireEvent.mouseDown(screen.getByTestId('drawer-handle'), { button: 0, clientY: 400 });
      fireEvent.mouseMove(window, { clientY: 200 });
      act(() => {
        jest.advanceTimersByTime(200);
      });
      fireEvent.mouseUp(window);
      expect(onSnapPointChange).toHaveBeenLastCalledWith(0.75, 3);
      expect(dialog).toHaveStyle('height: 600px');

      // Re-setting the prop back to a previous value after a drag takes effect
      fireEvent.click(screen.getByTestId('reset'));
      expect(dialog).toHaveStyle('height: 400px');
      unmount();

      // Parent that ignores onSnapPointChange: drawer snaps back to the prop
      render(<Controlled follow={false} />);
      dialog = screen.getByRole('dialog');
      fireEvent.mouseDown(screen.getByTestId('drawer-handle'), { button: 0, clientY: 400 });
      fireEvent.mouseMove(window, { clientY: 200 });
      act(() => {
        jest.advanceTimersByTime(200);
      });
      fireEvent.mouseUp(window);
      expect(onSnapPointChange).toHaveBeenLastCalledWith(0.75, 3);
      expect(dialog).toHaveStyle('height: 400px');
    });

    it('routes snapTo through onSnapPointChange when activeSnapPoint is controlled', () => {
      const ref = React.createRef<DrawerRef>();
      const onSnapPointChange = jest.fn();
      const { rerender } = render(
        <Drawer
          ref={ref}
          open={true}
          setOpen={jest.fn()}
          snapPoints={[0, 0.5, 1]}
          activeSnapPoint={0.5}
          onSnapPointChange={onSnapPointChange}
        >
          <div>Ctl</div>
        </Drawer>
      );
      const dialog = screen.getByRole('dialog');
      act(() => ref.current?.snapTo(2));
      expect(onSnapPointChange).toHaveBeenCalledWith(1, 2);
      expect(dialog).toHaveStyle('height: 400px');
      rerender(
        <Drawer
          ref={ref}
          open={true}
          setOpen={jest.fn()}
          snapPoints={[0, 0.5, 1]}
          activeSnapPoint={1}
          onSnapPointChange={onSnapPointChange}
        >
          <div>Ctl</div>
        </Drawer>
      );
      expect(dialog).toHaveStyle('height: 800px');
    });

    it('closes only the topmost drawer on Escape when drawers are stacked', () => {
      const outerSetOpen = jest.fn();
      const innerSetOpen = jest.fn();
      const windowListener = jest.fn();
      window.addEventListener('keydown', windowListener);
      const { rerender } = render(
        <>
          <Drawer open={true} setOpen={outerSetOpen} aria-label="outer">
            <div>Outer</div>
          </Drawer>
          <Drawer open={false} setOpen={innerSetOpen} aria-label="inner">
            <div>Inner</div>
          </Drawer>
        </>
      );
      rerender(
        <>
          <Drawer open={true} setOpen={outerSetOpen} aria-label="outer">
            <div>Outer</div>
          </Drawer>
          <Drawer open={true} setOpen={innerSetOpen} aria-label="inner">
            <div>Inner</div>
          </Drawer>
        </>
      );

      fireEvent.keyDown(document, { key: 'Escape' });
      expect(innerSetOpen).toHaveBeenCalledWith(false);
      expect(outerSetOpen).not.toHaveBeenCalled();
      expect(windowListener).not.toHaveBeenCalled();

      rerender(
        <>
          <Drawer open={true} setOpen={outerSetOpen} aria-label="outer">
            <div>Outer</div>
          </Drawer>
          <Drawer open={false} setOpen={innerSetOpen} aria-label="inner">
            <div>Inner</div>
          </Drawer>
        </>
      );
      innerSetOpen.mockClear();
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(outerSetOpen).toHaveBeenCalledWith(false);
      expect(innerSetOpen).not.toHaveBeenCalled();
      window.removeEventListener('keydown', windowListener);
    });

    it('topmost drawer with closeOnEscape={false} swallows nothing and closes nothing below it', () => {
      const outerSetOpen = jest.fn();
      const { rerender } = render(
        <Drawer open={true} setOpen={outerSetOpen}>
          <div>Outer</div>
        </Drawer>
      );
      rerender(
        <>
          <Drawer open={true} setOpen={outerSetOpen}>
            <div>Outer</div>
          </Drawer>
          <Drawer open={true} setOpen={jest.fn()} closeOnEscape={false}>
            <div>Inner</div>
          </Drawer>
        </>
      );
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(outerSetOpen).not.toHaveBeenCalled();
    });

    it('ignores Escape that was already handled (defaultPrevented)', () => {
      const setOpen = jest.fn();
      render(
        <Drawer open={true} setOpen={setOpen}>
          <input data-testid="field" />
        </Drawer>
      );
      const field = screen.getByTestId('field');
      field.addEventListener('keydown', (e) => e.preventDefault());
      fireEvent.keyDown(field, { key: 'Escape' });
      expect(setOpen).not.toHaveBeenCalled();
    });

    it('restores focus to the trigger when unmounted while open', () => {
      const trigger = document.createElement('button');
      document.body.appendChild(trigger);
      trigger.focus();
      const { unmount } = render(
        <Drawer open={true} setOpen={jest.fn()}>
          <div>Focus</div>
        </Drawer>
      );
      expect(document.activeElement).toBe(screen.getByRole('dialog'));
      unmount();
      expect(document.activeElement).toBe(trigger);
      trigger.remove();
    });

    it('reflects the modal prop in aria-modal', () => {
      const { rerender } = render(
        <Drawer open={true} setOpen={jest.fn()}>
          <div>A</div>
        </Drawer>
      );
      expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
      rerender(
        <Drawer open={true} setOpen={jest.fn()} modal={false}>
          <div>A</div>
        </Drawer>
      );
      expect(screen.getByRole('dialog')).not.toHaveAttribute('aria-modal');
    });

    it('does not dismiss on swipe when snapPoints has no 0 (documented behaviour)', () => {
      const setOpen = jest.fn();
      const onSnapPointChange = jest.fn();
      render(
        <Drawer
          open={true}
          setOpen={setOpen}
          verticalRatio={50}
          snapPoints={[0.25, 0.5, 1]}
          onSnapPointChange={onSnapPointChange}
        >
          <div>No zero</div>
        </Drawer>
      );
      fireEvent.mouseDown(screen.getByTestId('drawer-handle'), { button: 0, clientY: 400 });
      fireEvent.mouseMove(window, { clientY: 790 });
      fireEvent.mouseUp(window);
      expect(setOpen).not.toHaveBeenCalled();
      expect(onSnapPointChange).toHaveBeenCalledWith(0.25, 0);
    });
  });
});
