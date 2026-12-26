import TaphophobiaMenu from '@/components/screens/TaphophobiaMenu';
import type { BookAdapter, BookMenuContext } from './adapter';
import { simpleBookAdapter } from './simple';

/** Адаптер «Тафофобии»: сюжетная книга с собственным меню (могила, ворон, музыка). */
export const taphophobiaBookAdapter: BookAdapter = {
  ...simpleBookAdapter,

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
