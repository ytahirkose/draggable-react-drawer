import React, { useRef, useState } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { render, screen, fireEvent, act } from '@testing-library/react';
import Drawer from '../Drawer';
import type { DrawerRef } from '../types';

function flush(ms = 50) {
  act(() => {
    jest.advanceTimersByTime(ms);
  });
}

describe('v2.6 regression tests', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    document.body.style.overflow = '';
    document.body.style.paddingRight = '';
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('SSR hydration', () => {
    it('hydrates an initially open drawer without attribute mismatches', () => {
      const element = (
        <Drawer open setOpen={() => {}} aria-label="SSR">
          <p>Server content</p>
        </Drawer>
      );
      // jsdom exposes `window` during renderToString, so emulate a server/client size
      // difference (a real server renders size 0) by changing the viewport in between.
      const html = renderToString(element);
      Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: 600 });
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
      const mismatchLogs = errorSpy.mock.calls.filter((args) =>
        /hydrat|did not match/i.test(String(args[0]))
      );
      errorSpy.mockRestore();
      expect(recoverable).toEqual([]);
      expect(mismatchLogs).toEqual([]);
      // After hydration the drawer still reaches its open size.
      const panel = host.querySelector('[role="dialog"]') as HTMLElement;
      expect(panel.style.height).toBe('600px');
      act(() => root?.unmount());
      host.remove();
      Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: 800 });
    });
  });

  describe('focus management', () => {
    it('keeps focus on an autoFocus child instead of stealing it for the panel', () => {
      function Harness() {
        const [open, setOpen] = useState(false);
        return (
          <>
            <button onClick={() => setOpen(true)}>trigger</button>
            <Drawer open={open} setOpen={setOpen} aria-label="Form">
              <input aria-label="name" autoFocus />
            </Drawer>
          </>
        );
      }
      render(<Harness />);
      const trigger = screen.getByText('trigger');
      trigger.focus();
      fireEvent.click(trigger);
      flush();
      expect(document.activeElement).toBe(screen.getByLabelText('name'));

      // Focus must be restored to the trigger, not to the autoFocus input
      fireEvent.keyDown(document, { key: 'Escape' });
      flush(400);
      expect(document.activeElement).toBe(trigger);
    });

    it('focuses `initialFocus` when provided', () => {
      function Harness() {
        const ref = useRef<HTMLButtonElement>(null);
        return (
          <Drawer open setOpen={() => {}} aria-label="x" initialFocus={ref}>
            <button>first</button>
            <button ref={ref}>target</button>
          </Drawer>
        );
      }
      render(<Harness />);
      flush();
      expect(document.activeElement).toBe(screen.getByText('target'));
    });

    it('Tab trap ignores elements with a negative tabIndex when picking first/last', () => {
      render(
        <Drawer open setOpen={() => {}} aria-label="trap">
          <button>first</button>
          <button>last</button>
          <a href="#skip" tabIndex={-1}>
            not tabbable
          </a>
        </Drawer>
      );
      flush();
      const last = screen.getByText('last');
      last.focus();
      fireEvent.keyDown(document, { key: 'Tab' });
      expect(document.activeElement).toBe(screen.getByText('first'));
    });

    it('Tab trap skips controls inside a disabled fieldset', () => {
      render(
        <Drawer open setOpen={() => {}} aria-label="trap">
          <button>first</button>
          <button>last</button>
          <fieldset disabled>
            <input aria-label="disabled-input" />
          </fieldset>
        </Drawer>
      );
      flush();
      screen.getByText('last').focus();
      fireEvent.keyDown(document, { key: 'Tab' });
      expect(document.activeElement).toBe(screen.getByText('first'));
    });
  });

  describe('Escape', () => {
    it('does not close while an IME composition is in progress', () => {
      const setOpen = jest.fn();
      render(
        <Drawer open setOpen={setOpen} aria-label="ime">
          <input aria-label="ime-input" />
        </Drawer>
      );
      fireEvent.keyDown(document, { key: 'Escape', isComposing: true });
      expect(setOpen).not.toHaveBeenCalled();
      fireEvent.keyDown(document, { key: 'Escape', keyCode: 229 });
      expect(setOpen).not.toHaveBeenCalled();
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(setOpen).toHaveBeenCalledWith(false);
    });
  });

  describe('onOpenChange alias', () => {
    it('calls onOpenChange (without setOpen) on Escape and backdrop click', () => {
      const onOpenChange = jest.fn();
      render(
        <Drawer open onOpenChange={onOpenChange} aria-label="alias">
          content
        </Drawer>
      );
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(onOpenChange).toHaveBeenCalledWith(false);
      fireEvent.click(document.querySelector('.draggable-react-drawer-backdrop')!);
      expect(onOpenChange).toHaveBeenCalledTimes(2);
    });

    it('calls both setOpen and onOpenChange when both are given', () => {
      const setOpen = jest.fn();
      const onOpenChange = jest.fn();
      const ref = React.createRef<DrawerRef>();
      render(
        <Drawer ref={ref} open setOpen={setOpen} onOpenChange={onOpenChange} aria-label="both">
          content
        </Drawer>
      );
      act(() => ref.current!.close());
      expect(setOpen).toHaveBeenCalledWith(false);
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
  });

  describe('dismissible={false}', () => {
    it('ignores Escape, backdrop click, and swipe-to-dismiss', () => {
      const setOpen = jest.fn();
      render(
        <Drawer open setOpen={setOpen} dismissible={false} aria-label="persistent">
          content
        </Drawer>
      );
      flush();
      fireEvent.keyDown(document, { key: 'Escape' });
      fireEvent.click(document.querySelector('.draggable-react-drawer-backdrop')!);

      const handle = screen.getByTestId('drawer-handle');
      fireEvent.mouseDown(handle, { button: 0, clientY: 0 });
      fireEvent.mouseMove(window, { clientY: 790 });
      fireEvent.mouseUp(window);
      flush();
      expect(setOpen).not.toHaveBeenCalled();
      const panel = screen.getByRole('dialog');
      // Settles on the smallest non-zero snap point instead of closing
      expect(panel.style.height).toBe('200px');
    });

    it('still allows the imperative close()', () => {
      const setOpen = jest.fn();
      const ref = React.createRef<DrawerRef>();
      render(
        <Drawer ref={ref} open setOpen={setOpen} dismissible={false} aria-label="p">
          content
        </Drawer>
      );
      act(() => ref.current!.close());
      expect(setOpen).toHaveBeenCalledWith(false);
    });
  });

  describe('handleOnly', () => {
    it('does not start a drag from the panel body', () => {
      const onHeightChange = jest.fn();
      render(
        <Drawer open setOpen={() => {}} handleOnly onHeightChange={onHeightChange} aria-label="h">
          <p>body text</p>
        </Drawer>
      );
      flush();
      onHeightChange.mockClear();
      fireEvent.mouseDown(screen.getByText('body text'), { button: 0, clientY: 100 });
      fireEvent.mouseMove(window, { clientY: 300 });
      fireEvent.mouseUp(window);
      expect(onHeightChange).not.toHaveBeenCalled();

      fireEvent.mouseDown(screen.getByTestId('drawer-handle'), { button: 0, clientY: 100 });
      fireEvent.mouseMove(window, { clientY: 300 });
      expect(onHeightChange).toHaveBeenCalled();
      fireEvent.mouseUp(window);
    });
  });

  describe('drag lifecycle callbacks', () => {
    it('fires onDragStart once movement begins and onDragEnd on release', () => {
      const onDragStart = jest.fn();
      const onDragEnd = jest.fn();
      render(
        <Drawer
          open
          setOpen={() => {}}
          snapPoints={[0.5, 1]}
          onDragStart={onDragStart}
          onDragEnd={onDragEnd}
          aria-label="cb"
        >
          content
        </Drawer>
      );
      flush();
      const handle = screen.getByTestId('drawer-handle');
      fireEvent.mouseDown(handle, { button: 0, clientY: 0 });
      expect(onDragStart).not.toHaveBeenCalled();
      fireEvent.mouseMove(window, { clientY: 100 });
      fireEvent.mouseMove(window, { clientY: 200 });
      expect(onDragStart).toHaveBeenCalledTimes(1);
      fireEvent.mouseUp(window);
      expect(onDragEnd).toHaveBeenCalledTimes(1);
      const info = onDragEnd.mock.calls[0][0];
      expect(info.size).toBe(600);
      expect(info.snapPoint).toBe(0.5);
      expect(info.snapIndex).toBe(0);
      expect(info.dismissed).toBe(false);
      expect(typeof info.velocity).toBe('number');
    });

    it('does not fire callbacks for a click without movement', () => {
      const onDragStart = jest.fn();
      const onDragEnd = jest.fn();
      render(
        <Drawer open setOpen={() => {}} onDragStart={onDragStart} onDragEnd={onDragEnd} aria-label="c">
          content
        </Drawer>
      );
      flush();
      fireEvent.mouseDown(screen.getByTestId('drawer-handle'), { button: 0, clientY: 0 });
      fireEvent.mouseUp(window);
      expect(onDragStart).not.toHaveBeenCalled();
      expect(onDragEnd).not.toHaveBeenCalled();
    });
  });

  describe('scroll lock', () => {
    it('compensates for the removed scrollbar width and restores padding', () => {
      const originalInnerWidth = window.innerWidth;
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1015 });
      Object.defineProperty(document.documentElement, 'clientWidth', {
        configurable: true,
        value: 1000
      });
      document.body.style.paddingRight = '4px';
      const { rerender } = render(
        <Drawer open setOpen={() => {}} aria-label="lock">
          content
        </Drawer>
      );
      expect(document.body.style.overflow).toBe('hidden');
      // jsdom folds calc(4px + 15px) to calc(19px)
      expect(document.body.style.paddingRight).toMatch(/calc\((4px \+ 15px|19px)\)/);
      rerender(
        <Drawer open={false} setOpen={() => {}} aria-label="lock">
          content
        </Drawer>
      );
      flush(400);
      expect(document.body.style.overflow).toBe('');
      expect(document.body.style.paddingRight).toBe('4px');
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalInnerWidth });
      // @ts-expect-error cleanup of test-only override
      delete document.documentElement.clientWidth;
    });
  });

  describe('dev warnings', () => {
    it('warns once when the dialog has no accessible name', () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
      const { unmount } = render(
        <Drawer open setOpen={() => {}}>
          content
        </Drawer>
      );
      expect(warn.mock.calls.some((c) => String(c[0]).includes('aria-label'))).toBe(true);
      unmount();
      warn.mockRestore();
    });

    it('warns when neither setOpen nor onOpenChange is provided', () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
      const { unmount } = render(
        <Drawer open aria-label="no handler">
          content
        </Drawer>
      );
      expect(warn.mock.calls.some((c) => String(c[0]).includes('onOpenChange'))).toBe(true);
      unmount();
      warn.mockRestore();
    });
  });
});
