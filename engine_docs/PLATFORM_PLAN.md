# План платформы

Статус: Core Kernel работает на `game/1` + `story/1`; пакеты
(`rybalka`, `zombie-blood`, `duel-fight`, `magik-battle`, `steel-rat`)
используют общий runtime, activity-плагины и presentation registry.

## 1. Что уже сделано

### Ядро

- `CoreState`, `CoreStory`, `CoreSession`, `dispatch`;
- условия, эффекты, выборы, переходы, броски, концовки;
- RNG и seed;
- `CORE_STATE_VERSION = 2`, `CORE_SAVE_VERSION = 2`;
- сохранения `quest:core:<storyId>`;
- миграции состояния и activity-плагинов;
- `preActions` / `activityQueue`.

### UI

- ламповый story mode (`/`);
- `CoreGameScreen` — story mode и хост standalone-мини-игр;
- `CoreView`, `CombatView`, `GenericActivityView`;
- кастомные presentations `rybalka-competition` и `zombie-arcade`;
- клавиатурная навигация (стрелки + Enter) в соревновании и аркаде;
- `DialogueSceneView`;
- общий typewriter (`useTypewriter`) для истории и диалогов;
- появление ассетов: контур + заполнение снизу вверх;
- отложенные эффекты урона/лечения и item-change по тексту;
- мобильная адаптация диалогов и боя.

### Пакеты

- «Рыбалка»: 8 сцен, `rybalka-fishing`, лавка с динамическими ценами и
  диалогами Гали; соревнование с ботом — activity `duel-competition`
  (presentation `rybalka-competition`, story id `rybalka-competition`);
  добавлен сетевой PvP-режим через тот же `duel-competition` (`mode: pvp`)
  и PeerJS-комнату;
- «Кровь зомби»: 414 сцен, `zombie-combat` (включая `prebattleOnly`),
  `zombie-attrition`, двери, предметы, диалоги, смерть; аркада — activity
  `arcade-mini-battle` (presentation `zombie-arcade`, story id `zombie-arcade`);
- standalone-боевой режим `CoreBattleScreen` и кнопка «Сражение с зомби»
  удалены; сюжетные бои остались;
- в одиночной игре «Кровь зомби» добавлены опции сложности: стартовая
  выносливость 30 / 20 / 10 для «легко» / «норма» / «сложно»;
- в одиночной игре «Файтинг на районе» добавлены опции сложности: стартовые
  жизни игрока 4 / 3 / 2 для «легко» / «норма» / «сложно».

### Ассеты

- 33 предмета с иконками;
- 56 дверных файлов, 193 дверных пропса;
- покрыты white/metal/wooden/double/lift/fire/gate/garage/hatch/black-metal/
  glass/cage/secret/sliding/generic/passage;
- обложка остаётся в пакете, но в библиотеке не отображается (миниатюры и
  просмотр обложек удалены);
- музыка и SFX.

## 2. Ближайший backlog

### Контент

- [ ] уникальные спрайты врагов: armed zombie, Kong, rat, dog, Yurr;
- [ ] отдельные состояния `garage locked` и `hatch locked`;
- [ ] иллюстрации сцен — опционально, по инициативе сборщика.

### Движок

- [ ] типизированные actions activity вместо строк;
- [ ] общая migration-map для activity state;
- [ ] `storyHash` в сохранении;
- [ ] asset manifest с проверкой всех ссылок до запуска;
- [ ] убрать `generic` из реестра или назначить ему явного производителя;
- [ ] описать новые составные механики в отдельных ADR/документах;
- [ ] добавить общую migration-map для activity state.

### Инструменты

- [ ] CLI-отчёт по покрытию ассетов;
- [ ] автоматическая проверка состояний дверей по тексту;
- [ ] опциональный dev-просмотр сцен без публикации в основной UI.

## 3. Не входит в текущий этап

- marketplace и сторонние пакеты;
- iframe/WASM sandbox UI;
- мультиплеер;
- обязательная иллюстрация каждой сцены;
- возврат legacy `quest2` и `GameScreen`.

## 4. Критерий завершённости

- все ссылки пакета валидны;
- сборка и тесты проходят;
- сюжет проходим без тупиков;
- activity не оставляют «зависших» фаз;
- сохранения восстанавливаются или безопасно сбрасываются;
- ассеты покрывают все обязательные сцены, предметы и интерфейс.
