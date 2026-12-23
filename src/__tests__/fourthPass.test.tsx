import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import Drawer from '../Drawer';

function flush(ms = 400) {
  act(() => {
    jest.advanceTimersByTime(ms);
  });
}

type FakeTouch = { identifier: number; clientX: number; clientY: number };

function dispatchTouch(type: string, touches: FakeTouch[], changedTouches: FakeTouch[]): Event {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'touches', { value: touches });
  Object.defineProperty(event, 'changedTouches', { value: changedTouches });
  act(() => {
    window.dispatchEvent(event);
  });
  return event;
}

function dispatchMouse(type: string, clientY: number) {
  act(() => {
    window.dispatchEvent(
      Object.assign(new Event(type, { cancelable: true }), { clientX: 0, clientY, button: 0 })
    );
  });
}

describe('v2.7.2 regression tests', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('multi-touch drags follow the finger that started the gesture', () => {
    const renderSheet = () =>
      render(
        <Drawer open setOpen={() => {}} verticalRatio={50} snapPoints={[0, 0.25, 0.5, 0.75, 1]}>
          <div>content</div>
        </Drawer>
      );

    it('does not jump when the first finger lifts and a second finger stays down', () => {
      renderSheet();
      const dialog = screen.getByRole('dialog');
      const a0 = { identifier: 1, clientX: 0, clientY: 400 };
      fireEvent.touchStart(screen.getByTestId('drawer-handle'), { touches: [a0], changedTouches: [a0] });
      const a1 = { ...a0, clientY: 300 };
      dispatchTouch('touchmove', [a1], [a1]);
      expect(dialog).toHaveStyle('height: 500px');

      // A second finger lands on the panel 200px above the first one
      const b0 = { identifier: 2, clientX: 0, clientY: 100 };
      fireEvent.touchStart(screen.getByText('content'), { touches: [a1, b0], changedTouches: [b0] });
      dispatchTouch('touchmove', [a1, b0], [b0]);
      expect(dialog).toHaveStyle('height: 500px');

      // The first finger lifts: the gesture ends (settling on a snap point) and the second
      // finger, 200px away, does not take over the gesture
      dispatchTouch('touchend', [b0], [a1]);
      const settled = dialog.style.height;
      expect(['400px', '600px']).toContain(settled);
      const b1 = { ...b0, clientY: 99 };
      const move = dispatchTouch('touchmove', [b1], [b1]);
      expect(dialog.style.height).toBe(settled);
      expect(move.defaultPrevented).toBe(false);
    });

    it('keeps following the first finger when a second finger lifts', () => {
      renderSheet();
      const dialog = screen.getByRole('dialog');
      const a0 = { identifier: 7, clientX: 0, clientY: 400 };
      fireEvent.touchStart(screen.getByTestId('drawer-handle'), { touches: [a0], changedTouches: [a0] });
      const b0 = { identifier: 8, clientX: 0, clientY: 700 };
      fireEvent.touchStart(screen.getByText('content'), { touches: [a0, b0], changedTouches: [b0] });
      dispatchTouch('touchend', [a0], [b0]);
      // Touch lists are not ordered by finger: the tracked finger is found by identifier
      const a1 = { ...a0, clientY: 350 };
      const b1 = { ...b0, clientY: 650 };
      dispatchTouch('touchmove', [b1, a1], [a1]);
      expect(dialog).toHaveStyle('height: 450px');
    });
  });

  it('starts a new touch drag when the previous finger\'s touchend never arrived', () => {
    // A row re-keyed during the gesture: its touchend goes to the detached node, not to window
    function Row() {
      const [key, setKey] = React.useState(0);
      (globalThis as unknown as { bumpRow: () => void }).bumpRow = () => setKey((k) => k + 1);
      return <div key={key} data-testid="row">row {key}</div>;
    }
    const onDragStart = jest.fn();
    const onDragEnd = jest.fn();
    render(
      <Drawer
        open
        setOpen={() => {}}
        verticalRatio={50}
        snapPoints={[0, 0.25, 0.5, 0.75, 1]}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
      >
        <Row />
      </Drawer>
    );
    flush();
    const dialog = screen.getByRole('dialog');
    const row = screen.getByTestId('row');
    const a0 = { identifier: 1, clientX: 0, clientY: 400 };
    fireEvent.touchStart(row, { touches: [a0], changedTouches: [a0] });
    dispatchTouch('touchmove', [{ ...a0, clientY: 390 }], [{ ...a0, clientY: 390 }]);
    act(() => (globalThis as unknown as { bumpRow: () => void }).bumpRow());
    const lostEnd = new Event('touchend', { bubbles: true, cancelable: true });
    Object.defineProperty(lostEnd, 'touches', { value: [] });
    Object.defineProperty(lostEnd, 'changedTouches', { value: [{ ...a0, clientY: 390 }] });
    act(() => {
      row.dispatchEvent(lostEnd);
    });
    flush(1000);
    expect(dialog).toHaveStyle('height: 410px');

    const b0 = { identifier: 2, clientX: 0, clientY: 400 };
    fireEvent.touchStart(screen.getByTestId('drawer-handle'), { touches: [b0], changedTouches: [b0] });
    dispatchTouch('touchmove', [{ ...b0, clientY: 300 }], [{ ...b0, clientY: 300 }]);
    // The orphaned gesture is ended first (it settles on the 0.5 snap point, 400px), then the
    // new finger drags 100px from there
    expect(dialog).toHaveStyle('height: 500px');
    // Callbacks stay paired
    expect(onDragEnd).toHaveBeenCalledTimes(1);
    expect(onDragStart).toHaveBeenCalledTimes(2);
  });

  describe('closing the drawer during a drag', () => {
    const renderControlled = (open: boolean, props: Partial<React.ComponentProps<typeof Drawer>>) => (
      <Drawer open={open} setOpen={() => {}} verticalRatio={50} animationDuration={300} {...props}>
        <div>content</div>
      </Drawer>
    );

    it('ends the gesture: later moves do not resize the closing panel and no snap is reported', () => {
      const onSnapPointChange = jest.fn();
      const onDragEnd = jest.fn();
      const props = { onSnapPointChange, onDragEnd };
      const { rerender } = render(renderControlled(true, props));
      flush();
      const dialog = screen.getByRole('dialog');
      fireEvent.mouseDown(screen.getByTestId('drawer-handle'), { clientX: 0, clientY: 400, button: 0 });
      dispatchMouse('mousemove', 350);
      expect(dialog).toHaveStyle('height: 450px');

      rerender(renderControlled(false, props));
      expect(dialog).toHaveStyle('height: 0px');
      expect(dialog.getAttribute('data-dragging')).toBe('false');
      // onDragStart / onDragEnd stay paired: the aborted gesture reports a dismissal
      expect(onDragEnd).toHaveBeenCalledTimes(1);
      expect(onDragEnd.mock.calls[0][0]).toMatchObject({ dismissed: true, snapPoint: 0, velocity: 0 });

      dispatchMouse('mousemove', 100);
      expect(dialog).toHaveStyle('height: 0px');
      dispatchMouse('mouseup', 100);
      expect(onSnapPointChange).not.toHaveBeenCalled();
      expect(onDragEnd).toHaveBeenCalledTimes(1);
    });

    it('reopens from 0 instead of from the size the aborted drag left behind', () => {
      const { rerender } = render(renderControlled(true, {}));
      flush();
      fireEvent.mouseDown(screen.getByTestId('drawer-handle'), { clientX: 0, clientY: 400, button: 0 });
      dispatchMouse('mousemove', 350);
      rerender(renderControlled(false, {}));
      dispatchMouse('mousemove', 100);
      dispatchMouse('mouseup', 100);
      flush(1000);
      expect(screen.queryByRole('dialog', { hidden: true })).toBeNull();

      rerender(renderControlled(true, {}));
      expect(screen.getByRole('dialog')).toHaveStyle('height: 0px');
      flush();
      expect(screen.getByRole('dialog')).toHaveStyle('height: 400px');
    });

    it('does not report a drag end when the closed drawer was only pressed, not dragged', () => {
      const onDragEnd = jest.fn();
      const { rerender } = render(renderControlled(true, { onDragEnd }));
      flush();
      fireEvent.mouseDown(screen.getByTestId('drawer-handle'), { clientX: 0, clientY: 400, button: 0 });
      rerender(renderControlled(false, { onDragEnd }));
      dispatchMouse('mouseup', 400);
      expect(onDragEnd).not.toHaveBeenCalled();
    });
  });
});
