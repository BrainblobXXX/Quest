# Architecture Decision Records

- **ADR-001 — микроядро.** `lib/core` не импортирует React/DOM/localStorage;
  состояние меняется командами; ядро запускается headless.
- **ADR-002 — формат пакета.** `game.yaml` + `story.yaml` + `assets/`; метаданные,
  сцены, activity и ассеты лежат в одном каталоге книги.
- **ADR-003 — плагины.** Activity-механики возвращают `PluginResult` и
  `CoreViewModel`; UI выбирает renderer по `presentation`.
- **ADR-004 — визуальная новелла.** Диалоги — часть story UI, а не отдельный
  activity-плагин; typewriter и случайные реплики общие для историй.
- **ADR-005 — безопасность.** В обычной игре исполняются только встроенные
  плагины. Worker-sandbox-runtime существует как библиотечный слой, но без
  пользовательского UI.

Актуальная архитектура: [ARCHITECTURE.md](../ARCHITECTURE.md).
Текущий backlog: [PLATFORM_PLAN.md](../PLATFORM_PLAN.md).
