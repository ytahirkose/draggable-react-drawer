// Regression tests for 2.7.4.
import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import Drawer from '../Drawer';

const flush = (ms: number) => act(() => void jest.advanceTimersByTime(ms));
const height = () => parseInt(screen.getByRole('dialog').style.height, 10);
const resizeTo = (h: number) => {
  Object.defineProperty(window, 'innerHeight', { value: h, configurable: true, writable: true });
  fireEvent(window, new Event('resize'));
};

describe.each([true, false])('v2.7.4, spring: %s', (spring) => {
  const original = window.innerHeight;
  beforeEach(() => {
    jest.useFakeTimers();
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true, writable: true });
  });
  afterEach(() => {
    jest.useRealTimers();
    Object.defineProperty(window, 'innerHeight', { value: original, configurable: true, writable: true });
  });

  const complete = jest.fn();
  const ui = (open: boolean, props: Partial<React.ComponentProps<typeof Drawer>> = {}) => (
    <Drawer open={open} setOpen={() => {}} spring={spring} snapPoints={[0, 0.5, 1]} onOpenChangeComplete={complete} {...props}>
      content
    </Drawer>
  );
  const press = () => fireEvent.mouseDown(screen.getByTestId('drawer-handle'), { button: 0, clientY: 400 });
  const release = () => fireEvent.mouseUp(window);

  it('a viewport resize while opening settles on the new size', () => {
    complete.mockClear();
    const { rerender } = render(ui(false, { defaultSnapPoint: 0.5 }));
    rerender(ui(true, { defaultSnapPoint: 0.5 }));
    flush(100);
    resizeTo(500);
    flush(4000);
    expect(height()).toBe(250);
    expect(complete.mock.calls).toEqual([[true]]);
  });

  it('activeSnapPoint changed during a press is applied on release', () => {
    const { rerender } = render(ui(true, { activeSnapPoint: 0.5 }));
    flush(4000);
    press();
    rerender(ui(true, { activeSnapPoint: 1 }));
    flush(200);
    expect(height()).toBe(400);
    release();
    flush(4000);
    expect(height()).toBe(800);
  });

  it('a viewport resize during a press is applied on release', () => {
    render(ui(true, { defaultSnapPoint: 0.5 }));
    flush(4000);
    press();
    resizeTo(500);
    flush(200);
    release();
    flush(4000);
    expect(height()).toBe(250);
  });

  it('closing during the press wins over a missed update', () => {
    const { rerender } = render(ui(true, { activeSnapPoint: 0.5 }));
    flush(4000);
    press();
    rerender(ui(true, { activeSnapPoint: 1 }));
    rerender(ui(false, { activeSnapPoint: 1 }));
    release();
    flush(6000);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('closing a second drawer does not cancel the first drawer restore timer', () => {
    const wrapper = document.createElement('div');
    wrapper.setAttribute('data-drawer-wrapper', '');
    document.body.appendChild(wrapper);
    try {
      const { rerender } = render(
        <>
          <Drawer open={true} setOpen={() => {}} shouldScaleBackground spring={spring} aria-label="first">
            first
          </Drawer>
          <Drawer open={false} setOpen={() => {}} shouldScaleBackground spring={spring} aria-label="second">
            second
          </Drawer>
        </>
      );
      rerender(
        <>
          <Drawer open={false} setOpen={() => {}} shouldScaleBackground spring={spring} aria-label="first">
            first
          </Drawer>
          <Drawer open={false} setOpen={() => {}} shouldScaleBackground spring={spring} aria-label="second">
            second
          </Drawer>
        </>
      );
      flush(200);
      // Repeated release/rerender must keep the existing restore timer intact
      rerender(
        <>
          <Drawer open={false} setOpen={() => {}} shouldScaleBackground spring={spring} aria-label="first">
            first
          </Drawer>
          <Drawer open={false} setOpen={() => {}} shouldScaleBackground spring={spring} aria-label="second">
            second
          </Drawer>
        </>
      );
      flush(2000);
      expect(wrapper.style.transform).toBe('');
      expect(wrapper.style.transition).toBe('');
    } finally {
      wrapper.remove();
    }
  });

  it('preserves stylesheet body paddingRight when locking scroll', () => {
    const style = document.createElement('style');
    style.textContent = 'body { padding-right: 16px; }';
    document.head.appendChild(style);
    const origInnerWidth = Object.getOwnPropertyDescriptor(window, 'innerWidth');
    const origClientWidth = Object.getOwnPropertyDescriptor(document.documentElement, 'clientWidth');
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1000 });
    Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 985 });
    try {
      const { unmount } = render(ui(true));
      expect(document.body.style.paddingRight).toBe('calc(31px)');
      unmount();
      expect(document.body.style.paddingRight).toBe('');
    } finally {
      style.remove();
      if (origInnerWidth) Object.defineProperty(window, 'innerWidth', origInnerWidth);
      if (origClientWidth) Object.defineProperty(document.documentElement, 'clientWidth', origClientWidth);
    }
  });

  it('hands off horizontal drag on an RTL scrollable ancestor at its visual edge', () => {
    const onOpenChange = jest.fn();
    render(
      <Drawer open={true} onOpenChange={onOpenChange} position="right" snapPoints={[0, 1]} spring={spring}>
        <div data-testid="rtl-scroll" style={{ direction: 'rtl', overflowX: 'auto', width: 200 }}>
          wide content
        </div>
      </Drawer>
    );
    flush(4000);
    const scroller = screen.getByTestId('rtl-scroll');
    Object.defineProperty(scroller, 'scrollWidth', { configurable: true, value: 600 });
    Object.defineProperty(scroller, 'clientWidth', { configurable: true, value: 200 });
    // In RTL, left edge is scrollLeft = -400 (max negative)
    Object.defineProperty(scroller, 'scrollLeft', { configurable: true, value: 0 });
    fireEvent.mouseDown(scroller, { button: 0, clientX: 100, clientY: 100 });
    fireEvent.mouseMove(window, { clientX: 250, clientY: 100 });
    fireEvent.mouseUp(window);
    flush(4000);
    // Still at right edge (scrollLeft = 0), so pulling right must scroll instead of dismissing
    expect(onOpenChange).not.toHaveBeenCalled();

    Object.defineProperty(scroller, 'scrollLeft', { configurable: true, value: -400 });
    fireEvent.mouseDown(scroller, { button: 0, clientX: 100, clientY: 100 });
    fireEvent.mouseMove(window, { clientX: 400, clientY: 100 });
    fireEvent.mouseUp(window);
    flush(4000);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
