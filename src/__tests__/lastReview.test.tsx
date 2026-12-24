// Regression tests for the last review pass (2.7.3).
import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import Drawer from '../Drawer';

const flush = (ms: number) => act(() => void jest.advanceTimersByTime(ms));
const height = () => parseInt(screen.getByRole('dialog').style.height, 10);

describe('v2.7.3: a tap during a spring animation', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const setup = (props: Partial<React.ComponentProps<typeof Drawer>> = {}) => {
    const events: string[] = [];
    const ui = (open: boolean) => (
      <Drawer
        open={open}
        setOpen={() => {}}
        spring
        snapPoints={[0, 0.5, 1]}
        defaultSnapPoint={0.5}
        onDragStart={() => events.push('start')}
        onDragEnd={() => events.push('end')}
        onOpenChangeComplete={(open) => events.push(`complete:${open}`)}
        {...props}
      >
        <div data-testid="inner">content</div>
      </Drawer>
    );
    // Mounted closed first: a drawer that is open on its first render does not animate
    const { rerender } = render(ui(false));
    rerender(ui(true));
    return events;
  };

  it('while opening: the panel still reaches its snap point', () => {
    const events = setup();
    flush(70);
    expect(height()).toBeGreaterThan(0);
    expect(height()).not.toBe(400);
    fireEvent.mouseDown(screen.getByTestId('drawer-handle'), { button: 0, clientY: 700 });
    const stopped = height();
    flush(100);
    expect(height()).toBe(stopped); // held while pressed
    fireEvent.mouseUp(window);
    flush(3000);
    expect(height()).toBe(400);
    expect(events).toEqual(['complete:true']);
  });

  it('while settling after a drag: continues to the new snap point', () => {
    setup();
    flush(3000);
    const handle = screen.getByTestId('drawer-handle');
    fireEvent.mouseDown(handle, { button: 0, clientY: 400 });
    fireEvent.mouseMove(window, { clientY: 100 });
    fireEvent.mouseUp(window);
    flush(50);
    fireEvent.mouseDown(handle, { button: 0, clientY: 100 });
    fireEvent.mouseUp(window);
    flush(3000);
    expect(height()).toBe(800);
  });

  it('a tap on a resting panel starts no animation', () => {
    setup();
    flush(3000);
    const raf = jest.spyOn(globalThis, 'requestAnimationFrame');
    fireEvent.mouseDown(screen.getByTestId('drawer-handle'), { button: 0, clientY: 400 });
    fireEvent.mouseUp(window);
    expect(raf).not.toHaveBeenCalled();
    raf.mockRestore();
    expect(height()).toBe(400);
  });

  it('a press that turns into a drag still snaps from where the finger is', () => {
    const events = setup();
    flush(70);
    fireEvent.mouseDown(screen.getByTestId('drawer-handle'), { button: 0, clientY: 700 });
    fireEvent.mouseMove(window, { clientY: 100 });
    fireEvent.mouseUp(window);
    flush(3000);
    expect(height()).toBe(800);
    expect(events).toEqual(['complete:true', 'start', 'end']);
  });
});
