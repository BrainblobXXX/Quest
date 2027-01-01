/**
 * Декларативное описание оболочки книги (BookShell).
 * Никакой игровой логики — только id/строки/флаги; поведение живёт в адаптерах.
 */

export type BookSelect = {
  title: string;
  hint: string;
  roster: readonly { value: string; label: string; portrait: string }[];
};

export type BookSingleMode =
  | { id: string; label: string; savedLabel?: string; kind: 'story'; select?: BookSelect }
  | { id: string; label: string; kind: 'competition'; storyId: string; startScene: string }
  | { id: string; label: string; kind: 'arcade'; storyId: string; startScene: string; select?: BookSelect }
  | { id: string; label: string; kind: 'bot-battle'; startScene: string; select?: BookSelect }
  | { id: string; label: string; kind: 'menu'; items: readonly BookSingleMode[] };

export type BookOptionDef =
  | { id: string; kind: 'select'; label: string; values: readonly string[] }
  | { id: string; kind: 'toggle'; label: string };

export type BookNetwork =
  | { present: false }
  | { present: true; screen: 'duel' | 'rybalka' };

export type BookConfig = {
  /** Идентификатор книги (совпадает с id пакета). */
  id: string;
  /** Заголовок в меню (заголовок книги). */
  title: string;
  /** Подзаголовок над заголовком меню. */
  kicker: string;
  /** Пункт главного меню для одиночной игры. */
  singleLabel: string;
  /** Режимы одиночной игры (без «НАЗАД» — его добавляет оболочка). */
  singleModes: readonly BookSingleMode[];
  /** Вход в сеть. */
  network: BookNetwork;
  /** Пункт главного меню для сети (если есть). */
  networkLabel?: string;
  /** Опции (сложность/переключатели). */
  options: readonly BookOptionDef[];
  /** Логотип меню (относительно `${assetBase}assets/`). */
  logo?: string;
  /** Фон меню (относительно `${assetBase}assets/`). */
  menuBackground?: string;
  /** CSS background-position для фона меню (по умолчанию `center top`). */
  menuBackgroundPosition?: string;
  /** Дополнительный CSS-класс контейнера меню (например `rybalka-menu`). */
  menuClassName?: string;
  /** Сцена «Об авторах» (если у книги есть отдельный экран авторов). */
  authorsScene?: string;
};
