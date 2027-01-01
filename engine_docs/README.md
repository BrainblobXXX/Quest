# Документация Core Kernel

Единая точка входа в документацию движка.

## Статус

- формат пакета: `game/1` + `story/1`;
- runtime: `lib/core`;
- UI: `/` — ламповый story mode;
- пакеты: `games/rybalka`, `games/zombie-blood`, `games/duel-fight`, `games/magik-battle`, `games/steel-rat`, `games/taphophobia`;
- новые core-механики: `duel-competition` (соревнования) и `arcade-mini-battle` (аркадная мини-битва);
- тесты: `npx tsx --test test/*.test.ts`;
- проверка пакета: `npm run core:validate -- <game-id>` или
  `npm run core:validate -- games/<game-id>` (оба варианта принимают id и путь).

## Актуальные документы

- [ARCHITECTURE.md](ARCHITECTURE.md) — слои Core Kernel, пакет, activity и UI.
- [ACTIVITY_API.md](ACTIVITY_API.md) — контракт механик и lifecycle activity.
- [CORE_PRIMITIVES.md](CORE_PRIMITIVES.md) — roll-under/opposed, коды-смещения, глобальные переходы и стартовые броски.
- [PRESENTATION.md](PRESENTATION.md) — presentation-профили и UI-реестр.
- [SAVE_MIGRATIONS.md](SAVE_MIGRATIONS.md) — сохранения и версии.
- [ASSETS.md](ASSETS.md) — правила путей и форматов ассетов.
- [SKILLS.md](SKILLS.md) — проектные скиллы движка и их использование (нарезка спрайт-листов и др.).
- [STORY_UI.md](STORY_UI.md) — typewriter, появление ассетов, эффекты и диалоги.
- [BOOKSHELL_PLAN.md](BOOKSHELL_PLAN.md) — data-driven оболочка книг (BookShell).
- [PLATFORM_PLAN.md](PLATFORM_PLAN.md) — текущее состояние и backlog.
- [FIX_PLAN.md](FIX_PLAN.md) — план устранения проблем движка (передаётся исполнителю).
- [PERSPECTIVES.md](PERSPECTIVES.md) — перспективные направления (исследование, не текущий этап).
- [SANDBOX.md](SANDBOX.md) — runtime Worker-sandbox без UI-страниц.
- [DOOR_ILLUSTRATION_TRANSITIONS.md](DOOR_ILLUSTRATION_TRANSITIONS.md) — карта дверных сцен.
- [COMIC_SOUND_LIBRARY.md](COMIC_SOUND_LIBRARY.md) — библиотека комиксных звукоподражаний для плашек и эффектов.
- [schemas/](schemas/) — JSON Schema пакета.
- [schemas/README.md](schemas/README.md) — как проверять схемы.

## Пакеты

- [../games/rybalka](../games/rybalka) — «Рыбалка», 8 сцен, activity `rybalka-fishing`.
- [../games/zombie-blood](../games/zombie-blood) — «Кровь зомби», 414 сцен, `zombie-combat`, `zombie-attrition`, диалоги и двери; аркада — activity `arcade-mini-battle`.
- [../games/duel-fight](../games/duel-fight) — «Файтинг на районе», `duel-arena` / `duel-team`.
- [../games/magik-battle](../games/magik-battle) — «Магическая битва», тактическая мини-игра (замороженная демка).
- [../games/steel-rat](../games/steel-rat) — «Стань стальной крысой!», 357 сцен, диалоги, броски, 9 концовок; мини-игра «Драка» — activity `brawl`, тир — activity `tir`.
- [../games/taphophobia](../games/taphophobia) — «Тафофобия», 378 сцен, хоррор с мини-играми `taphophobia`.

## Удалённые dev-страницы

`/dev/studio` и `/dev/sandbox` удалены. Sandbox-runtime (`lib/core/async-activity.ts`,
`lib/sandbox/*`) сохранён как библиотечный слой, но отдельных UI-маршрутов у него нет.
