import type { BookSingleMode } from './types';

export type MenuFrame = { label: string; items: readonly BookSingleMode[] };
export type MenuStack = readonly MenuFrame[];

export function findSingleMode(modes: readonly BookSingleMode[], id: string): BookSingleMode | undefined {
  for (const mode of modes) {
    if (mode.id === id) return mode;
    if (mode.kind === 'menu') {
      const nested = findSingleMode(mode.items, id);
      if (nested) return nested;
    }
  }
  return undefined;
}

export function pushNestedMenu(stack: MenuStack, mode: BookSingleMode): MenuStack {
  if (mode.kind !== 'menu') return stack;
  return [...stack, { label: mode.label, items: mode.items }];
}

export function popNestedMenu(stack: MenuStack): MenuStack {
  return stack.length > 0 ? stack.slice(0, -1) : stack;
}

export function activeMenu(stack: MenuStack, modes: readonly BookSingleMode[]): MenuFrame {
  return stack.length > 0 ? stack[stack.length - 1] : { label: 'ОДИНОЧНАЯ ИГРА', items: modes };
}
