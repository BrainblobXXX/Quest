import TaphophobiaMenu from '@/components/screens/TaphophobiaMenu';
import type { BookAdapter, BookMenuContext } from './adapter';
import { taphophobiaPlugin } from './taphophobia/plugins';
import { taphophobiaInstruction } from './instructions';
import { simpleBookAdapter } from './simple';

/** Адаптер «Тафофобии»: сюжетная книга с собственным меню (могила, ворон, музыка). */
export const taphophobiaBookAdapter: BookAdapter = {
  ...simpleBookAdapter,

  prepareGame(core) {
    return { game: { ...core, runtimePlugins: [...(core.runtimePlugins ?? []), taphophobiaPlugin] }, saveProgress: true };
  },

  instruction(core) { return taphophobiaInstruction(core.story); },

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
