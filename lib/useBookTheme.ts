'use client';

import { useEffect, useLayoutEffect } from 'react';

export type BookThemeSource = {
  id: string;
  theme?: string;
  themeCssText?: string;
};

/**
 * Единая точка инъекции темы книги: data-атрибут + CSS-стиль.
 * `enabled=false` отключает инъекцию — так оболочка и CoreGameScreen
 * не применяют одну тему дважды, когда игра рендерится внутри оболочки.
 */
export function useBookTheme(core: BookThemeSource, storyTheme: string | undefined, enabled = true): void {
  const layoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;
  layoutEffect(() => {
    if (!enabled) return;
    const theme = core.theme ?? storyTheme ?? core.id;
    const previousTheme = document.body.dataset.bookTheme;
    document.body.dataset.bookTheme = theme;
    let style: HTMLStyleElement | undefined;
    if (core.themeCssText) {
      style = document.createElement('style');
      style.dataset.bookTheme = theme;
      style.textContent = core.themeCssText;
      document.head.appendChild(style);
    }
    return () => {
      style?.remove();
      if (previousTheme) document.body.dataset.bookTheme = previousTheme;
      else delete document.body.dataset.bookTheme;
    };
  }, [core.id, core.theme, core.themeCssText, storyTheme, enabled]);
}
