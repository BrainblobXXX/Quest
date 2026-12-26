# Темы книг

Книга может задать собственное оформление, не меняя общий стиль остальных игр.
Тема привязана к пакету `games/<id>/`.

## 1. Как задать

В `game.yaml` добавляется необязательное поле:

```yaml
format: game/1
id: taphophobia
title: Тафофобия
entry: start
theme: taphophobia
```

Рядом с `game.yaml` кладётся `theme.css`. Если `theme.css` есть, движок
подключает его при открытии книги; если файла нет, используется только
`data-book-theme` без дополнительных стилей.

`theme` — идентификатор темы. Он не обязан совпадать с `id` книги: одну и ту
же тему можно объявить в нескольких пакетах, положив рядом `theme.css`.
Если `theme` не задан, в `data-book-theme` попадает `id` книги — это удобно
для будущих тем, которые пока не описаны в манифесте.

## 2. Как это работает

- `lib/core/package.ts` читает `theme` из `game.yaml` и кладёт в `CoreStory`.
- `lib/games-core.ts` проверяет наличие `theme.css` в пакете и добавляет
  `LoadedCoreGame.themeCssText`.
- Единая точка инъекции — `lib/useBookTheme.ts` (`useBookTheme`):
  - ставит `body[data-book-theme="<theme>"]` и
    `data-book-theme`/`data-book-id` на корневой экран;
  - подключает `theme.css` в `<head>`;
  - при выходе удаляет стиль и возвращает `body` к прежнему состоянию.
- Хук используют и `CoreGameScreen`, и `BookShell`; оболочка отключает
  инъекцию (`enabled=false`) на время рендера `CoreGameScreen`, чтобы тема
  не применялась дважды.
- В каждый момент активен один экран игры, поэтому тема не протекает в
  библиотеку, настройки и другие книги.

`body[data-book-theme]` выбран потому, что так стили применяются и к
порталам: модалкам, правилам, карте и инвентарю, которые рендерятся вне
`.core-lamp-screen`.

## 3. Как писать theme.css

Стили должны быть ограничены своей темой:

```css
body[data-book-theme="taphophobia"] .core-lamp-screen {
  background: #050505;
  color: #f4f1e8;
}

body[data-book-theme="taphophobia"] .core-lamp-screen .choice {
  text-decoration: underline;
}
```

Не используйте глобальные селекторы без `[data-book-theme="..."]`: они
попадут в другие книги и в библиотеку.

## 4. Что стилизуется

Тема может менять:

- фон и палитру экрана;
- шрифты и размеры текста;
- шапку главы, вензеля и разделители;
- кнопки, выборы, инвентарь, HUD, логи;
- изображения (например, `filter: grayscale(1)`);
- будущие компоненты конкретной игры — через собственные классы или
  CSS-токены с префиксом темы (`--tapho-*`).

Тему не нужно использовать для изменения логики игры: это только CSS и
разметка. Если игре нужны свои React-компоненты, они получают общий
`data-book-theme` и могут читать CSS-токены темы.

### Токены общих компонентов

Базовые стили движка рассчитаны на тёмную палитру, но общие компоненты
читают CSS-переменные с тёмными значениями по умолчанию. Светлая тема может
переопределить их у себя, не трогая `globals.css`:

- картинка сцены: `--scene-image-bg`, `--scene-image-border`,
  `--scene-image-shadow`, `--scene-image-filter`;
- фон диалога: `--dialogue-backdrop-filter`;
- мини-игра «рыбалка»: `--fishing-stage-bg`, `--fishing-stage-border`,
  `--fishing-glyph-color`, `--fishing-glyph-shadow`;
- шкала остановки шанса: `--chance-panel-*`, `--chance-head-color`,
  `--chance-hint-color`, `--chance-track-*`, `--chance-zone-*`,
  `--chance-center-bg`, `--chance-marker-*`, `--chance-scale-color`,
  `--chance-result-*`, `--chance-success-*`, `--chance-failure-*`,
  `--chance-cell-*`, `--chance-cue-*`, `--chance-odds-color`;
- полоса вероятности/результата: `--resolution-head-color`,
  `--resolution-odds-color`, `--resolution-track-*`, `--resolution-scale-color`,
  `--resolution-result-color`, `--resolution-success-*`,
  `--resolution-failure-color`, `--resolution-sprite-*`.

Пример: светлая тема «Рыбалки» задаёт эти токены в `games/rybalka/theme.css`,
поэтому стандартные панели и картинки не выглядят тёмными пятнами на светлом
фоне.

## 5. Текущая тема

Для «Тафофобии» подготовлена монохромная тема:

- `games/taphophobia/theme.css`
- `games/taphophobia/assets/ornament.svg`

Она рассчитана на чёрную страницу, белую гравюру, книжный шрифт с засечками,
вензель в шапке главы и ссылки-выборы с подчёркиванием. Когда у книги
появится `game.yaml`, достаточно добавить `theme: taphophobia` и `entry`.
