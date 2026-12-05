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
});
