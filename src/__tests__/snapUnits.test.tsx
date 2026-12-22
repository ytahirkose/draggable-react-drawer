import React, { useState } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { render, screen, fireEvent, act } from '@testing-library/react';
import Drawer from '../Drawer';
import type { DrawerRef, SnapPointValue } from '../types';

function flush(ms = 400) {
  act(() => {
    jest.advanceTimersByTime(ms);
  });
}

function setViewportHeight(height: number) {
  Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: height });
}

/** Slow drag (held before release, so velocity does not count as a flick) */
function slowDrag(fromY: number, toY: number) {
  const handle = screen.getByTestId('drawer-handle');
  fireEvent.mouseDown(handle, { button: 0, clientY: fromY });
  fireEvent.mouseMove(window, { clientY: toY });
  act(() => {
    jest.advanceTimersByTime(200);
  });
  fireEvent.mouseUp(window);
}

describe('px / rem snap points', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    setViewportHeight(800);
    document.documentElement.style.fontSize = '';
  });

  afterEach(() => {
    jest.useRealTimers();
    setViewportHeight(800);
    document.documentElement.style.fontSize = '';
  });

  it('opens at a px default snap point and reports its original index', () => {
    const ref = React.createRef<DrawerRef>();
    render(
      <Drawer ref={ref} open setOpen={() => {}} aria-label="px" snapPoints={[0, '200px', 1]} defaultSnapPoint="200px">
        <div>c</div>
      </Drawer>
    );
    flush();
    expect(ref.current?.element).toHaveStyle('height: 200px');
    expect(ref.current?.element).toHaveAttribute('data-snap-index', '1');
    expect(ref.current?.element).toHaveAttribute('data-expanded', 'false');
  });

  it('resolves rem against the root font size (16px fallback)', () => {
    const ref = React.createRef<DrawerRef>();
    const { unmount } = render(
      <Drawer ref={ref} open setOpen={() => {}} aria-label="rem" snapPoints={[0, '10rem', 1]} defaultSnapPoint="10rem">
        <div>c</div>
      </Drawer>
    );
    flush();
    expect(ref.current?.element).toHaveStyle('height: 160px');
    unmount();

    document.documentElement.style.fontSize = '20px';
    const ref2 = React.createRef<DrawerRef>();
    render(
      <Drawer ref={ref2} open setOpen={() => {}} aria-label="rem" snapPoints={[0, '10rem', 1]} defaultSnapPoint="10rem">
        <div>c</div>
      </Drawer>
    );
    flush();
    expect(ref2.current?.element).toHaveStyle('height: 200px');
  });

  it('clamps px snap points to the viewport', () => {
    const ref = React.createRef<DrawerRef>();
    render(
      <Drawer ref={ref} open setOpen={() => {}} aria-label="clamp" snapPoints={[0, '2000px']} defaultSnapPoint="2000px">
        <div>c</div>
      </Drawer>
    );
    flush();
    expect(ref.current?.element).toHaveStyle('height: 800px');
    expect(ref.current?.element).toHaveAttribute('data-expanded', 'true');
  });

  it('keeps a px snap point at its pixel size when the viewport resizes (one update per frame)', () => {
    const ref = React.createRef<DrawerRef>();
    const onHeightChange = jest.fn();
    render(
      <Drawer
        ref={ref}
        open
        setOpen={() => {}}
        aria-label="resize"
        snapPoints={[0, '200px', 0.5, 1]}
        defaultSnapPoint="200px"
        onHeightChange={onHeightChange}
      >
        <div>c</div>
      </Drawer>
    );
    flush();
    expect(ref.current?.element).toHaveStyle('height: 200px');
    onHeightChange.mockClear();

    // A keyboard-like shrink below the px size clamps to the viewport
    setViewportHeight(150);
    act(() => {
      for (let i = 0; i < 5; i++) window.dispatchEvent(new Event('resize'));
    });
    expect(onHeightChange).not.toHaveBeenCalled(); // batched into the next frame
    flush(16);
    expect(ref.current?.element).toHaveStyle('height: 150px');
    expect(onHeightChange.mock.calls).toEqual([[150]]);

    setViewportHeight(600);
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    flush(16);
    expect(ref.current?.element).toHaveStyle('height: 200px');
    expect(ref.current?.element).toHaveAttribute('data-snap-index', '1');

    // A fraction snap point still scales with the viewport
    act(() => {
      ref.current?.snapTo(2);
    });
    expect(ref.current?.element).toHaveStyle('height: 300px');
    setViewportHeight(800);
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    flush(16);
    expect(ref.current?.element).toHaveStyle('height: 400px');
  });

  it('sorts mixed px and fraction snap points and maps indices to the original array', () => {
    const onSnapPointChange = jest.fn();
    const ref = React.createRef<DrawerRef>();
    render(
      <Drawer
        ref={ref}
        open
        setOpen={() => {}}
        aria-label="mixed"
        snapPoints={[1, '500px', 0, 0.25]}
        defaultSnapPoint={0.25}
        onSnapPointChange={onSnapPointChange}
      >
        <div>c</div>
      </Drawer>
    );
    flush();
    expect(ref.current?.element).toHaveStyle('height: 200px');
    // 200px -> 480px: nearest is '500px' (0.625 of 800)
    slowDrag(600, 320);
    expect(onSnapPointChange).toHaveBeenLastCalledWith(0.625, 1);
    expect(ref.current?.element).toHaveStyle('height: 500px');
    expect(ref.current?.element).toHaveAttribute('data-snap-index', '1');

    act(() => {
      ref.current?.snapTo(0);
    });
    expect(ref.current?.element).toHaveStyle('height: 800px');
    expect(onSnapPointChange).toHaveBeenLastCalledWith(1, 0);
  });

  it('supports a controlled px activeSnapPoint via snapPoints[index]', () => {
    const points: SnapPointValue[] = [0, '240px', 1];
    const ref = React.createRef<DrawerRef>();
    function Controlled() {
      const [snap, setSnap] = useState<SnapPointValue>('240px');
      return (
        <Drawer
          ref={ref}
          open
          setOpen={() => {}}
          aria-label="controlled"
          snapPoints={points}
          activeSnapPoint={snap}
          onSnapPointChange={(_, index) => setSnap(points[index])}
        >
          <span data-testid="snap">{String(snap)}</span>
        </Drawer>
      );
    }
    render(<Controlled />);
    flush();
    expect(ref.current?.element).toHaveStyle('height: 240px');
    expect(ref.current?.element).toHaveAttribute('data-snap-index', '1');

    act(() => {
      ref.current?.snapTo(2);
    });
    flush();
    expect(screen.getByTestId('snap')).toHaveTextContent('1');
    expect(ref.current?.element).toHaveStyle('height: 800px');

    // Drag back down near 240px
    slowDrag(100, 640);
    flush();
    expect(screen.getByTestId('snap')).toHaveTextContent('240px');
    expect(ref.current?.element).toHaveStyle('height: 240px');
  });

  it('ignores invalid snap strings without shifting indices', () => {
    const ref = React.createRef<DrawerRef>();
    const onSnapPointChange = jest.fn();
    const invalid = ['abc', '10%', '-5px', '5 px', 'px', `${'9'.repeat(40)}px`] as unknown as SnapPointValue[];
    render(
      <Drawer
        ref={ref}
        open
        setOpen={() => {}}
        aria-label="invalid"
        snapPoints={[...invalid, 0, '.5rem', 1]}
        defaultSnapPoint={1}
        onSnapPointChange={onSnapPointChange}
      >
        <div>c</div>
      </Drawer>
    );
    flush();
    expect(ref.current?.element).toHaveStyle('height: 800px');
    expect(ref.current?.element).toHaveAttribute('data-snap-index', String(invalid.length + 2));
    act(() => {
      ref.current?.snapTo(0); // invalid entry: ignored
    });
    expect(ref.current?.element).toHaveStyle('height: 800px');
    act(() => {
      ref.current?.snapTo(invalid.length + 1); // '.5rem' = 8px
    });
    expect(ref.current?.element).toHaveStyle('height: 8px');
    expect(onSnapPointChange).toHaveBeenLastCalledWith(0.01, invalid.length + 1);
  });

  it('renders on the server and hydrates without mismatches when the client viewport differs', () => {
    const element = (
      <Drawer open setOpen={() => {}} aria-label="SSR px" snapPoints={[0, '500px', 1]} defaultSnapPoint="500px">
        <p>Server content</p>
      </Drawer>
    );
    const html = renderToString(element);
    expect(html).toContain('data-snap-index="1"');
    expect(html).toContain('data-expanded="false"');
    // On a 300px client, '500px' clamps to the full viewport
    setViewportHeight(300);
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.appendChild(host);

    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const recoverable: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    act(() => {
      root = hydrateRoot(host, element, {
        onRecoverableError: (err) => recoverable.push(err)
      });
    });
    flush();
    const mismatchLogs = errorSpy.mock.calls.filter((args) => /hydrat|did not match/i.test(String(args[0])));
    errorSpy.mockRestore();
    expect(recoverable).toEqual([]);
    expect(mismatchLogs).toEqual([]);
    const panel = host.querySelector('[role="dialog"]') as HTMLElement;
    expect(panel.style.height).toBe('300px');
    expect(panel).toHaveAttribute('data-expanded', 'true');
    act(() => root?.unmount());
    host.remove();
  });
});
