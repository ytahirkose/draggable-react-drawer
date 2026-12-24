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
});
