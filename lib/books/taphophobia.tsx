import TaphophobiaMenu from '@/components/screens/TaphophobiaMenu';
import type { BookAdapter, BookMenuContext } from './adapter';
import { taphophobiaPlugin } from './taphophobia/plugins';
import { simpleBookAdapter } from './simple';

/** Адаптер «Тафофобии»: сюжетная книга с собственным меню (могила, ворон, музыка). */
export const taphophobiaBookAdapter: BookAdapter = {
  ...simpleBookAdapter,

  prepareGame(core) {
    return { game: { ...core, runtimePlugins: [...(core.runtimePlugins ?? []), taphophobiaPlugin] }, saveProgress: true };
  },

  customMenu({ core, hasSave, assetVersion, onContinue, onStartNew, onAuthors }: BookMenuContext) {
    return (
      <TaphophobiaMenu
        assetBase={core.assetBase}
        assetVersion={assetVersion}
        hasSave={hasSave}
        onContinue={onContinue}
        onStartNew={onStartNew}
        onAuthors={onAuthors}
      />
    );
  },
};
