import { createContext, useContext } from 'react';
import type { NestedDrawerContextValue } from './types';

/**
 * Coordinates drawers rendered inside another `<Drawer>` so nested stacks
 * automatically set `data-nested-open="true"` on ancestors, apply reversible
 * depth scaling, and yield drag / Escape / focus-trap ownership to the topmost
 * open drawer.
 */
export const NestedDrawerContext = createContext<NestedDrawerContextValue | null>(null);

NestedDrawerContext.displayName = 'NestedDrawerContext';

export function useNestedDrawerContext(): NestedDrawerContextValue | null {
  return useContext(NestedDrawerContext);
}
