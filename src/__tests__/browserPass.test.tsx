import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Drawer } from '../index';

// Found by driving the drawer in real Chromium and WebKit; reproduced here with the events and
// geometry those browsers report.
const flush = (ms = 400) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const panel = () => document.querySelector<HTMLElement>('.draggable-react-drawer')!;

function scrollable(el: HTMLElement, sizes: Record<string, number>) {
  for (const [key, value] of Object.entries(sizes)) {
    Object.defineProperty(el, key, { configurable: true, value });
  }
}

afterEach(() => {
  document.head.querySelectorAll('style[data-test]').forEach((el) => el.remove());
  document.documentElement.removeAttribute('style');
});

function css(text: string) {
  const el = document.createElement('style');
  el.setAttribute('data-test', '');
  el.textContent = text;
  document.head.appendChild(el);
}

describe('touch on content that scrolls on the other axis', () => {
  const touch = (x: number, y: number) => ({ identifier: 1, clientX: x, clientY: y });
  async function setup() {
    render(
      <Drawer open setOpen={() => {}} snapPoints={[0, 0.5, 1]} defaultSnapPoint={0.5} aria-label="x">
        <div data-testid="car" style={{ overflowX: 'auto' }}>cards</div>
      </Drawer>
    );
    await flush();
    const car = screen.getByTestId('car');
    scrollable(car, { scrollWidth: 2000, clientWidth: 400 });
    return car;
  }

  it('leaves a sideways swipe in a carousel to the browser', async () => {
    const car = await setup();
    fireEvent.touchStart(car, { touches: [touch(300, 500)], changedTouches: [touch(300, 500)] });
    // fireEvent returns false when preventDefault() was called
    expect(fireEvent.touchMove(window, { touches: [touch(280, 497)], cancelable: true })).toBe(true);
    expect(fireEvent.touchMove(window, { touches: [touch(200, 480)], cancelable: true })).toBe(true);
    fireEvent.touchEnd(window, { touches: [] });
    expect(panel().style.height).toBe('400px');
  });

  it('still drags the drawer when the swipe is mostly vertical', async () => {
    const car = await setup();
    fireEvent.touchStart(car, { touches: [touch(300, 500)], changedTouches: [touch(300, 500)] });
    expect(fireEvent.touchMove(window, { touches: [touch(297, 480)], cancelable: true })).toBe(false);
    expect(panel().style.height).toBe('420px');
    fireEvent.touchEnd(window, { touches: [] });
  });
});

it('lets long content in a side drawer scroll by touch', async () => {
  render(
    <Drawer open setOpen={() => {}} position="left" aria-label="x"><p>nav</p></Drawer>
  );
  await flush();
  const width = panel().style.width;
  const content = screen.getByText('nav').parentElement!;
  scrollable(content, { scrollHeight: 3000, clientHeight: 800 });
  const at = (x: number, y: number) => ({ identifier: 1, clientX: x, clientY: y });
  fireEvent.touchStart(screen.getByText('nav'), { touches: [at(100, 600)], changedTouches: [at(100, 600)] });
  expect(fireEvent.touchMove(window, { touches: [at(97, 560)], cancelable: true })).toBe(true);
  fireEvent.touchEnd(window, { touches: [] });
  expect(panel().style.width).toBe(width);
});

describe('mouse gestures', () => {
  async function setup(onClick = jest.fn(), onDragEnd = jest.fn()) {
    render(
      <Drawer open setOpen={() => {}} snapPoints={[0, 0.5, 1]} defaultSnapPoint={0.5} onDragEnd={onDragEnd} aria-label="x">
        <div data-testid="row" onClick={onClick}>row</div>
      </Drawer>
    );
    await flush();
    return { row: screen.getByTestId('row'), onClick, onDragEnd };
  }

  it('does not click the row under the pointer when a drag is released', async () => {
    const { row, onClick } = await setup();
    fireEvent.mouseDown(row, { button: 0, buttons: 1, clientY: 500 });
    fireEvent.mouseMove(window, { buttons: 1, clientY: 440 });
    fireEvent.mouseUp(row, { button: 0, clientY: 440 });
    fireEvent.click(row);
    expect(onClick).not.toHaveBeenCalled();
    await flush(10);
    fireEvent.click(row);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('keeps clicks with a few pixels of jitter', async () => {
    const { row, onClick } = await setup();
    fireEvent.mouseDown(row, { button: 0, buttons: 1, clientY: 500 });
    fireEvent.mouseMove(window, { buttons: 1, clientY: 498 });
    fireEvent.mouseUp(row, { button: 0, clientY: 498 });
    fireEvent.click(row);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('ends the drag when the button is no longer pressed (lost mouseup)', async () => {
    const { row, onDragEnd } = await setup();
    fireEvent.mouseDown(row, { button: 0, buttons: 1, clientY: 500 });
    fireEvent.mouseMove(window, { buttons: 1, clientY: 480 });
    fireEvent.mouseMove(window, { buttons: 0, clientY: 200 });
    expect(onDragEnd).toHaveBeenCalledTimes(1);
    expect(onDragEnd.mock.calls[0][0].size).toBe(420);
    expect(panel()).toHaveAttribute('data-dragging', 'false');
  });
});

describe('focus', () => {
  it('treats a radio group as one tab stop at the ends of the focus trap', async () => {
    render(
      <Drawer open setOpen={() => {}} aria-label="Sort">
        <button>first</button>
        <label><input type="radio" name="sort" defaultChecked />New</label>
        <label><input type="radio" name="sort" />Old</label>
      </Drawer>
    );
    await flush();
    screen.getByLabelText('New').focus();
    expect(fireEvent.keyDown(document.activeElement!, { key: 'Tab' })).toBe(false);
    expect(screen.getByText('first')).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'Tab', shiftKey: true });
    expect(screen.getByLabelText('New')).toHaveFocus();
  });

  it('moves focus into the new panel when `container` changes while open', async () => {
    function App() {
      const [mounted, setMounted] = useState(false);
      useEffect(() => setMounted(true), []);
      return <Drawer open setOpen={() => {}} container={mounted ? document.body : null} aria-label="x">hi</Drawer>;
    }
    render(<App />);
    await flush();
    expect(panel()).toHaveFocus();
  });

  it('keeps focus in a drawer mounted open while another one closes', async () => {
    function App() {
      const [step, setStep] = useState(0);
      return (
        <>
          <button onClick={() => setStep(1)}>start</button>
          {step === 2 && <Drawer open onOpenChange={() => setStep(0)} aria-label="B">b</Drawer>}
          <Drawer open={step === 1} onOpenChange={() => setStep(0)} aria-label="A">
            <button onClick={() => setStep(2)}>next</button>
          </Drawer>
        </>
      );
    }
    render(<App />);
    screen.getByText('start').focus();
    fireEvent.click(screen.getByText('start'));
    await flush();
    screen.getByText('next').focus();
    fireEvent.click(screen.getByText('next'));
    await flush();
    expect(screen.getByRole('dialog', { name: 'B' })).toHaveFocus();
    // The button that opened B is gone with A, so focus returns to A's opener
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await flush();
    expect(screen.getByText('start')).toHaveFocus();
  });

  it('traps and restores focus inside a shadow root', async () => {
    const host = document.body.appendChild(document.createElement('div'));
    const shadow = host.attachShadow({ mode: 'open' });
    const mount = shadow.appendChild(document.createElement('div'));
    let setOpen!: (open: boolean) => void;
    function App() {
      const [open, set] = useState(false);
      setOpen = set;
      return (
        <>
          <button id="opener">open</button>
          <Drawer open={open} setOpen={set} aria-label="x"><button id="a">a</button><button id="b">b</button></Drawer>
        </>
      );
    }
    const root = createRoot(mount);
    act(() => root.render(<App />));
    shadow.getElementById('opener')!.focus();
    act(() => setOpen(true));
    await flush();
    shadow.getElementById('a')!.focus();
    // Not at the end of the panel: the browser moves focus, the trap stays out of it
    expect(fireEvent.keyDown(shadow.activeElement!, { key: 'Tab', composed: true })).toBe(true);
    shadow.getElementById('b')!.focus();
    fireEvent.keyDown(shadow.activeElement!, { key: 'Tab', composed: true });
    expect(shadow.activeElement!.id).toBe('a');
    act(() => setOpen(false));
    await flush();
    expect(shadow.activeElement!.id).toBe('opener');
    act(() => root.unmount());
    host.remove();
  });
});

describe('viewport and scroll lock', () => {
  it('keeps its size when the page is pinch-zoomed', async () => {
    const listeners: (() => void)[] = [];
    const vv = { height: 800, scale: 1, addEventListener: (_: string, f: () => void) => listeners.push(f), removeEventListener() {} };
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv });
    try {
      render(<Drawer open setOpen={() => {}} verticalRatio={50} aria-label="x">x</Drawer>);
      await flush();
      vv.height = 400;
      vv.scale = 2;
      act(() => listeners.forEach((f) => f()));
      await flush(50);
      expect(panel().style.height).toBe('400px');
      // On-screen keyboard: the scale stays 1 and the drawer does shrink
      vv.scale = 1;
      act(() => listeners.forEach((f) => f()));
      await flush(50);
      expect(panel().style.height).toBe('200px');
    } finally {
      delete (window as { visualViewport?: unknown }).visualViewport;
    }
  });

  it('locks <html> as well when it has its own overflow, and restores it', async () => {
    css('html { overflow-y: scroll }');
    const ui = (a: boolean, b: boolean) => (
      <>
        <Drawer open={a} setOpen={() => {}} animationDuration={0} aria-label="a">a</Drawer>
        <Drawer open={b} setOpen={() => {}} animationDuration={0} aria-label="b">b</Drawer>
      </>
    );
    const { rerender, unmount } = render(ui(true, true));
    await flush(50);
    expect(document.documentElement.style.overflowY).toBe('hidden');
    rerender(ui(false, true));
    await flush(50);
    expect(document.documentElement.style.overflowY).toBe('hidden');
    unmount();
    expect(document.documentElement.style.overflowY).toBe('');
  });

  it('adds no padding when scrollbar-gutter keeps the space', async () => {
    const real = window.getComputedStyle;
    const spy = jest.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
      const style = real(el, pseudo);
      if (el === document.documentElement) {
        const get = style.getPropertyValue.bind(style);
        style.getPropertyValue = (name) => (name === 'scrollbar-gutter' ? 'stable' : get(name));
      }
      return style;
    });
    Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: window.innerWidth - 15 });
    try {
      render(<Drawer open setOpen={() => {}} aria-label="x">x</Drawer>);
      await flush(50);
      expect(document.body.style.overflow).toBe('hidden');
      expect(document.body.style.paddingRight).toBe('');
    } finally {
      spy.mockRestore();
      delete (document.documentElement as { clientWidth?: number }).clientWidth;
    }
  });
});
