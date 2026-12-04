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
});
