---
name: quest-book-type-classifier
description: Classify a gamebook source as storybook, fighting-fantasy, rpg or hybrid and choose the QuestParser mechanics profile. Use at the start of conversion before extracting stats, combat or inventory.
---

# Book type classifier

Скилл определяет тип книги и профиль механик до глубокой разметки.

## Признаки

- `storybook`: ветвление, выборы, иногда предметы; нет листа персонажа.
- `fighting-fantasy`: `skill`/`stamina`/`luck`, бои по раундам, зелья, проверки.
- `rpg`: характеристики, навыки, опыт, торговля, инвентарь, проверки.
- `hybrid`: сочетание; перечислить, какие подсистемы реально есть.

## Выход

Короткий отчёт:

- тип и уверенность;
- доказательства (цитаты/секции);
- какие механики поддерживать;
- какие механики игнорировать;
- вопросы человеку до начала разметки.

Не начинать глубокую разметку, пока тип не подтверждён (шаг 0.5 `docs/conversion.md`).
