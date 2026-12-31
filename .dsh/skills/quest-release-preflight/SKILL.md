---
name: quest-release-preflight
description: Run the standard release gate for an engine/book package with typecheck, lint, core-validate, tests and optional production build, with a single preflight report. Use before marking a game release or handing off a package.
---

# Release preflight

## Запуск

Из корня engine-репозитория (где есть `package.json` и `scripts/core-validate.ts`):

```bash
python3 .dsh/skills/quest-release-preflight/scripts/preflight.py \
  --root . \
  --game-id steel-rat \
  --out preflight-report
```

Флаги:

- `--skip-typecheck`, `--skip-lint`, `--skip-validate`, `--skip-tests`;
- `--build` — дополнительно запустить `npm run build`.

## Что проверяется

- `typecheck`;
- `lint`;
- `npx tsx scripts/core-validate.ts <game-id>`;
- все `test/*.test.ts`;
- опционально production-build.

## Результат

- `preflight.md` — итог OK/блокеры;
- `preflight.json` — команды, коды, хвосты вывода.

Скрипт не меняет статус книги и не «исправляет» код. Если что-то упало — сначала разобрать причину, потом повторять.
