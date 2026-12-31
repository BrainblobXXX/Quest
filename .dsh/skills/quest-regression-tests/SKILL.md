---
name: quest-regression-tests
description: Turn a converted book/package audit into stable regression tests covering scene count, endings reachability, asset references, soundtrack zones, and parser/package validation. Use after fixing structural or text regressions.
---

# Regression tests

Скилл помогает превратить разовый отчёт в защиту от регрессий.

## Что тестировать

- число сцен и концовок;
- достижимость сцен из `story.start`;
- отсутствие битых переходов;
- критические ветки и механики (предметы, счётчики, условия);
- ссылки на ассеты и их наличие;
- музыкальные зоны/фазы;
- текстовые инварианты (запрещённые добавления/удаления);
- для UI — мобильную/десктопную раскладку, если есть Playwright.

## Правила

- тест должен ловить конкретную регрессию, а не «всё сразу»;
- ожидаемые числа и списки должны быть явными;
- тесты не должны зависеть от случайного seed, если проверяется структура;
- после исправления бага добавить минимальный тест-воспроизведение;
- прогонять `npx tsx --test test/*.test.ts` вместе с `core-validate`.

## Пример

```ts
// Проверка, что все сцены достижимы и новые сироты не появились
assert.equal(reachable.size, story.scenes.size - serviceScenes.length);
```
