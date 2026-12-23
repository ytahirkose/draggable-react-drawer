import React from 'react';
import * as ReactDOM from 'react-dom';
import * as JsxRuntime from 'react/jsx-runtime';
import { render, screen, fireEvent, act } from '@testing-library/react';
import Drawer from '../Drawer';

type DrawerComponent = typeof Drawer;

function flush(ms = 400) {
  act(() => {
    jest.advanceTimersByTime(ms);
  });
}

/** A second, independent copy of the library module (dual-package hazard / two installs) */
function loadSecondCopy(): DrawerComponent {
  let copy: DrawerComponent | undefined;
  jest.isolateModules(() => {
    jest.doMock('react', () => React);
    jest.doMock('react-dom', () => ReactDOM);
    jest.doMock('react/jsx-runtime', () => JsxRuntime);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    copy = require('../Drawer').default as DrawerComponent;
  });
  return copy as DrawerComponent;
}

function pressTab(shiftKey = false): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true });
  (document.activeElement ?? document.body).dispatchEvent(event);
  return event;
}

describe('v2.7.1 regression tests', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    document.body.style.overflow = '';
    document.body.style.paddingRight = '';
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('two copies of the library on one page', () => {
    it('share one body scroll lock (no leaked overflow: hidden)', () => {
      const Other = loadSecondCopy();
      expect(Other).not.toBe(Drawer);
      const view = (a: boolean, b: boolean) => (
        <>
          <Drawer open={a} setOpen={() => {}} aria-label="A">
            <p>A</p>
          </Drawer>
          <Other open={b} setOpen={() => {}} aria-label="B">
            <p>B</p>
          </Other>
        </>
      );
      const { rerender, unmount } = render(view(true, false));
      flush();
      rerender(view(true, true));
      flush();
      rerender(view(false, true));
      flush();
      expect(document.body.style.overflow).toBe('hidden');
      rerender(view(false, false));
      flush();
      expect(document.body.style.overflow).toBe('');
      unmount();
    });

    it('let only the topmost drawer react to Escape', () => {
      const Other = loadSecondCopy();
      const closeA = jest.fn();
      const closeB = jest.fn();
      const { unmount } = render(
        <>
          <Drawer open setOpen={closeA} aria-label="A">
            <p>A</p>
          </Drawer>
          <Other open setOpen={closeB} aria-label="B">
            <p>B</p>
          </Other>
        </>
      );
      flush();
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(closeA.mock.calls.length + closeB.mock.calls.length).toBe(1);
      expect(closeB).toHaveBeenCalledWith(false);
      unmount();
    });

    it('restore the background wrapper styles exactly', () => {
      const Other = loadSecondCopy();
      const wrapper = document.createElement('div');
      wrapper.setAttribute('data-drawer-wrapper', '');
      wrapper.style.transform = 'translateX(1px)';
      document.body.appendChild(wrapper);
      const view = (a: boolean, b: boolean) => (
        <>
          <Drawer open={a} setOpen={() => {}} aria-label="A" shouldScaleBackground animationDuration={0}>
            <p>A</p>
          </Drawer>
          <Other open={b} setOpen={() => {}} aria-label="B" shouldScaleBackground animationDuration={0}>
            <p>B</p>
          </Other>
        </>
      );
      const { rerender, unmount } = render(view(true, false));
      flush();
      rerender(view(true, true));
      flush();
      rerender(view(false, true));
      flush();
      rerender(view(false, false));
      flush();
      expect(wrapper.style.transform).toBe('translateX(1px)');
      unmount();
      wrapper.remove();
    });
  });

  describe('hostile shared state', () => {
    const KEY = Symbol.for('draggable-react-drawer.shared-state.v1');
    const holder = globalThis as unknown as Record<symbol, unknown>;

    function withSharedValue(value: unknown, run: () => void) {
      const saved = Object.getOwnPropertyDescriptor(holder, KEY);
      delete holder[KEY];
      Object.defineProperty(holder, KEY, { value, configurable: true });
      try {
        run();
      } finally {
        delete holder[KEY];
        if (saved) Object.defineProperty(holder, KEY, saved);
      }
    }

    it('falls back to per-copy state when the shared object is frozen', () => {
      const frozen = Object.freeze({
        nextId: 0,
        scrollLock: Object.freeze({ count: 0, savedOverflow: null, savedPaddingRight: null }),
        openDrawers: Object.freeze([]),
        scaledElements: new Map()
      });
      withSharedValue(frozen, () => {
        const Copy = loadSecondCopy();
        const setOpen = jest.fn();
        const { unmount } = render(
          <Copy open setOpen={setOpen} aria-label="Frozen">
            <p>x</p>
          </Copy>
        );
        flush();
        expect(document.body.style.overflow).toBe('hidden');
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(setOpen).toHaveBeenCalledWith(false);
        unmount();
        expect(document.body.style.overflow).toBe('');
      });
    });
  });

  describe('focus trap ignores tabbables that are not rendered', () => {
    function renderTrap() {
      const utils = render(
        <>
          <button>outside</button>
          <Drawer open setOpen={() => {}} aria-label="Trap">
            <button>first</button>
            <button>last visible</button>
            <button style={{ display: 'none' }}>display none</button>
            <div style={{ visibility: 'hidden' }}>
              <button>visibility hidden</button>
            </div>
          </Drawer>
          <button>after</button>
        </>
      );
      flush();
      return utils;
    }

    it('wraps Tab from the last rendered tabbable to the first', () => {
      renderTrap();
      screen.getByText('last visible').focus();
      const event = pressTab();
      expect(event.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(screen.getByText('first'));
    });

    it('wraps Shift+Tab from the first tabbable to the last rendered one', () => {
      renderTrap();
      screen.getByText('first').focus();
      const event = pressTab(true);
      expect(event.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(screen.getByText('last visible'));
    });

    it('focuses the panel when every tabbable is hidden', () => {
      render(
        <Drawer open setOpen={() => {}} aria-label="Hidden only">
          <button style={{ display: 'none' }}>hidden</button>
        </Drawer>
      );
      flush();
      const event = pressTab();
      expect(event.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(screen.getByRole('dialog'));
    });
  });

  describe('non-modal drawers', () => {
    function App({ open }: { open: boolean }) {
      return (
        <>
          <button>opener</button>
          <button>elsewhere</button>
          <Drawer open={open} modal={false} setOpen={() => {}} aria-label="Non-modal">
            <button>inside</button>
          </Drawer>
        </>
      );
    }

    it('return focus to the opener when closed with focus inside the panel', () => {
      const { rerender } = render(<App open={false} />);
      screen.getByText('opener').focus();
      rerender(<App open />);
      flush();
      screen.getByText('inside').focus();
      rerender(<App open={false} />);
      expect(document.activeElement).toBe(screen.getByText('opener'));
    });

    it('return focus without scrolling the page to the opener', () => {
      const { rerender } = render(<App open={false} />);
      const opener = screen.getByText('opener');
      opener.focus();
      rerender(<App open />);
      flush();
      screen.getByText('inside').focus();
      const focusSpy = jest.spyOn(opener, 'focus');
      rerender(<App open={false} />);
      expect(focusSpy).toHaveBeenCalledTimes(1);
      expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
      focusSpy.mockRestore();
    });

    it('do not move focus when it is outside the panel on close', () => {
      const { rerender } = render(<App open={false} />);
      screen.getByText('opener').focus();
      rerender(<App open />);
      flush();
      screen.getByText('elsewhere').focus();
      rerender(<App open={false} />);
      expect(document.activeElement).toBe(screen.getByText('elsewhere'));
    });
  });
});
