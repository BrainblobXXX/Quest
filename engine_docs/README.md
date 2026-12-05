# Документация Core Kernel

Единая точка входа в документацию нового движка.

## Статус

- формат: `game/1` + `story/1`;
- runtime: `lib/core`;
- UI: `/` — ламповый story mode;
- пакеты: `games/rybalka`, `games/zombie-blood`;
- тесты: `npx tsx --test test/*.test.ts`;
- проверка пакета: `npm run core:validate -- <game-id>`.

## Актуальные документы

- [ARCHITECTURE.md](ARCHITECTURE.md) — слои Core Kernel, пакет, activity, UI.
- [ACTIVITY_API.md](ACTIVITY_API.md) — контракт механик и activity lifecycle.
- [PRESENTATION.md](PRESENTATION.md) — presentation profiles и UI-registry.
- [SAVE_MIGRATIONS.md](SAVE_MIGRATIONS.md) — сохранения и версии.
- [PLATFORM_PLAN.md](PLATFORM_PLAN.md) — план развития платформы.
- [SANDBOX.md](SANDBOX.md) — sandbox activity.
- [schemas/](schemas/) — JSON Schema пакета.
- [schemas/README.md](schemas/README.md) — как проверять схемы.

## Пакеты

- [../games/rybalka](../games/rybalka) — рыбалка, 5 сцен;
- [../games/zombie-blood](../games/zombie-blood) — «Кровь зомби», 411 сцен.
