# План устранения проблем движка

Статус: **исходный аудит; дефекты закрыты в `STABILIZATION_PLAN.md`**. Снимок
зафиксирован на `HEAD d20924c`, рабочее дерево было чистым. Это итог глубокого
аудита ядра, UI, сети и встроенных механик. Актуальное состояние и что именно
сделано — в [STABILIZATION_PLAN.md](STABILIZATION_PLAN.md); этот файл оставлен
как перечень найденных проблем и обоснований.

Файл описывает: найденные проблемы, почему они важны, предполагаемые решения,
порядок работ и критерии приёмки. Правки кода в этом документе не выполняются —
он является заданием.

---

## 1. Как читать документ

- **P0** — эксплуатируемый/критичный дефект: потеря данных, краш хоста,
  произвольное действие за другого игрока. Чинить в первую очередь.
- **P1** — серьёзный дефект: рассинхрон состояния, soft-lock, недетерминизм,
  неработоспособность механики. Чинить до релиза соответствующих режимов.
- **P2** — архитектурный долг, латентный баг, UX/инструментальный долг.
  Можно в backlog, но фиксировать и не накапливать.

Идентификаторы: `CORE-*` — ядро, `MECH-*` — механики, `NET-*` — сеть,
`UI-*` — UI/состояние, `OPS-*` — инструменты/процессы.

Ссылки на файлы относительны к корню репозитория и даны от `engine_docs/`.
Например `[save.ts](../lib/core/save.ts#L45-L49)`.

---

## 2. Текущее состояние

- Тесты: `237/237` проходят (`TSX_DISABLE_CACHE=1 node --import tsx --test test/*.test.ts`).
- `npm run typecheck` — чисто.
- `npm run build` — в песочнице не проверен (read-only `.next/`, `EROFS`).
- `npm run lint` — **сломан** (`next lint` падает: `Invalid project directory ... /MVP/lint`).
- Проверка пакетов: проходит для всех шести пакетов, если вызывать с путём
  `games/<id>`. Документированная команда `npm run core:validate -- <game-id>` неверна.

---

## 3. Сводный реестр проблем

### 3.1. Ядро — `CORE`

| ID | Sev | Проблема | Где | Воспроизведение |
|---|---|---|---|---|
| CORE-1 | P1 | Миграция activity теряет `logStart`, `stateVersion`, `sandbox` и запускается на каждом restore | [migrations.ts](../lib/core/migrations.ts#L35-L47), [save.ts](../lib/core/save.ts#L45-L49) | подтверждено: после save→restore `activity.logStart === undefined` |
| CORE-2 | P1 | `save.version` не проверяется; forward-несовместимый сейв грузится молча | [save.ts](../lib/core/save.ts#L32-L44) | по коду |
| CORE-3 | P1 | Soft-lock при отсутствующем/старом плагине; `migrate` получает `pluginVersion` вместо `stateVersion` | [save.ts](../lib/core/save.ts#L49-L70), [plugin-host.ts](../lib/core/plugin-host.ts#L125-L126) | подтверждено: сейв `p@1.0.0` + реестр `p@2.0.0` без migrate → `E_PLUGIN_MISSING` |
| CORE-4 | P1 | `choose()` теряет `rng`: случайные эффекты выбора используют `Math.random` | [story.ts](../lib/core/story.ts#L251) | подтверждено: фиксированный rng даёт разные значения |
| CORE-5 | P1 | `restart` считает стартовую сцену старым rng, потом сбрасывает seed | [session.ts](../lib/core/session.ts#L36-L43) | подтверждено: `createSession(seed)` и `restart` расходятся |
| CORE-6 | P1 | Автолечение vital-статов: единый `depleted` + хардкод `stamina`; vital без `initial` убивает на старте | [story.ts](../lib/core/story.ts#L212-L242) | подтверждено: hp=0+аптечка → жив с hp=0; vital без initial → `lost` |
| CORE-7 | P1 | `goto`-эффект только меняет `state.scene`, не делает `enterScene` | [effects.ts](../lib/core/effects.ts#L194-L195) | подтверждено на steel-rat сцена 29→349 и zombie 218→218_death |
| CORE-8 | P1 | `validateStory` не проверяет `transitionCosts[].deathScene`, ссылки на items/stats/flags/actors/plugins/activity | [story.ts](../lib/core/story.ts#L289-L317) | подтверждено: битые ссылки и `deathScene` проходят валидацию |
| CORE-9 | P2 | Самописный JSON Schema валидатор не поддерживает `oneOf` для объектов/массивов и `allOf`/`anyOf`; битый `$ref` игнорируется | [schema.ts](../lib/core/schema.ts#L78-L117) | подтверждено |
| CORE-10 | P1 | `applyEffect` без `default` → неизвестный тип возвращает `undefined` и роняет следующий `reduce` | [effects.ts](../lib/core/effects.ts#L33-L200) | подтверждено |
| CORE-11 | P2 | `PluginContext` передаёт живые ссылки на `items`/`flags`/`encounters` | [plugin-host.ts](../lib/core/plugin-host.ts#L17-L23) | по коду |
| CORE-12 | P1 | Очередь `activityQueue` протекает после `goto`; `optional` preAction игнорируется | [plugin-host.ts](../lib/core/plugin-host.ts#L158-L176) | подтверждено |
| CORE-13 | P2 | Команда `roll` игнорирует `counter.actor` | [session.ts](../lib/core/session.ts#L92-L104) | по коду |
| CORE-14 | P2 | `async-activity` применяет эффекты без `rng` | [async-activity.ts](../lib/core/async-activity.ts#L109) | по коду |
| CORE-15 | P2 | Миграция нормализует статус activity в `active` для всего, кроме completed/cancelled; `flags`/`quests` не проверяются | [migrations.ts](../lib/core/migrations.ts#L44) | по коду |
| CORE-16 | P2 | `parseDice`/`damageScore` зажимают `d1→d2`, `0dN→1dN`; `random_counter` может выйти за max при rng==1 | [rng.ts](../lib/rng.ts), [effects.ts](../lib/core/effects.ts#L25-L30) | подтверждено для dice |
| CORE-17 | P2 | `conformance`/host не валидируют содержимое `PluginResult.effects` | [conformance.ts](../lib/core/conformance.ts#L78-L98) | по коду |
| CORE-18 | P1 | Нет JSON-схем конфигов для `tactical`, `taphophobia`, `duel-arena`, `duel-team` | [plugin-schemas.ts](../lib/core/plugin-schemas.ts#L11-L20) | по коду |

### 3.2. Механики — `MECH`

| ID | Sev | Проблема | Где |
|---|---|---|---|
| MECH-1 | P1 | Дуэль: ничья уменьшает внутренний `playerHp`, но не мировой hp → рассинхрон | [duel.ts](../lib/mechanics/duel.ts#L116-L125) |
| MECH-2 | P1 | Комментатор: `Math.random` + модульный `lastPick`, протекает между боями | [commentator.ts](../lib/mechanics/duel-arena/commentator.ts#L191-L198) |
| MECH-3 | P1 | `tactical` объявляет `stateVersion: 2` без `migrate` — старые сейвы падают | [tactical.ts](../lib/mechanics/tactical.ts#L246) |
| MECH-4 | P1 | `duel-competition` игнорирует `targetScore` | [plugin.ts](../lib/books/rybalka/plugins/duel-competition/plugin.ts#L114), [rybalkaCompetition.ts](../lib/rybalkaCompetition.ts#L69-L73) |
| MECH-5 | P1 | `zombieCombat.migrate` теряет `prebattle` — сейв посреди предбоя застревает | [zombieCombat.ts](../lib/books/zombie/plugins/zombieCombat.ts#L459-L500) |
| MECH-6 | P1 | `duel-team` при ничьей не завершает бой и даёт пустой order | [rules.ts](../lib/mechanics/duel-team/rules.ts#L255-L273) |
| MECH-7 | P1 | `duel-team`: `baseDefenseLimit` теряется после раунда (`? undefined : undefined`) | [rules.ts](../lib/mechanics/duel-team/rules.ts#L130) |
| MECH-8 | P2 | `duel-arena` rematch/restart хардкодит `mode:'bot'` и теряет конфиг | [plugin.ts](../lib/mechanics/duel-arena/plugin.ts#L120-L121) |
| MECH-9 | P2 | `duel-team` shuffle через `sort(() => rng()-0.5)` смещён | [rules.ts](../lib/mechanics/duel-team/rules.ts#L10) |
| MECH-10 | P2 | `duel-team` хардкодит флаги/юнитов и не проверяет character по ростеру | [plugin.ts](../lib/mechanics/duel-team/plugin.ts#L39-L50), [rules.ts](../lib/mechanics/duel-team/rules.ts#L8-L14) |
| MECH-11 | P1 | `arcade-mini-battle` отбрасывает `result.effects`/`status` вложенного боя; аммуниция/`usableWeaponIds` устаревают | [plugin.ts](../lib/books/zombie/plugins/arcade-mini-battle/plugin.ts#L166-L171) |
| MECH-12 | P2 | `arcade-mini-battle` и `duel-competition` никогда не завершаются (`completed`/`goto`) — выход только UI-level | [plugin.ts](../lib/books/zombie/plugins/arcade-mini-battle/plugin.ts#L251), [duel-competition/plugin.ts](../lib/books/rybalka/plugins/duel-competition/plugin.ts#L384) |
| MECH-13 | P2 | `rybalkaFishing` хардкодит id предметов; дефолт `maxFatigue` 5 vs 10; `bait:` без phase-guard | [rybalkaFishing.ts](../lib/books/rybalka/plugins/rybalkaFishing.ts#L469) |
| MECH-14 | P2 | `taphophobia`: расходящиеся дефолты `steps`, мёртвый тернарник `charge`, `breath:penalty` игнорирует `failureWarning` | [taphophobia.ts](../lib/books/taphophobia/plugins/taphophobia.ts#L382) |
| MECH-15 | P2 | `taphophobia` мутирует `state.log` в `addLog` до возврата нового state (нарушение чистоты) | [taphophobia.ts](../lib/books/taphophobia/plugins/taphophobia.ts#L244-L247) |

### 3.3. Сеть — `NET`

| ID | Sev | Проблема | Где |
|---|---|---|---|
| NET-1 | P0 | Нет аутентификации отправителя: гость может ходить за хоста (`side`/`slot` берутся из payload) | [CoreRoomAdapter.ts](../lib/room/CoreRoomAdapter.ts#L129-L133), [duel-team/plugin.ts](../lib/mechanics/duel-team/plugin.ts#L107-L110), [duel-competition/plugin.ts](../lib/books/rybalka/plugins/duel-competition/plugin.ts#L66-L69) |
| NET-2 | P0 | Краш хоста: `dispatch` без `try/catch`; `TypeError` на невалидных `defenseZones` | [CoreRoomAdapter.ts](../lib/room/CoreRoomAdapter.ts#L130), [duel-arena/rules.ts](../lib/mechanics/duel-arena/rules.ts#L49-L54) |
| NET-3 | P1 | Перехват комнаты: второе входящее соединение заменяет первое без токена/лимита | [peer.ts](../lib/net/peer.ts#L48-L57) |
| NET-4 | P1 | Нет протокола/версии/игры; `RoomAdapter` объявлен, но не используется; один `PEER_ROOM_PREFIX` на все игры | [room/types.ts](../lib/room/types.ts#L18-L34), [peer.ts](../lib/net/peer.ts#L5) |
| NET-5 | P1 | Гость принимает `state` без валидации; хост шлёт полный `CoreState` | [CoreRoomAdapter.ts](../lib/room/CoreRoomAdapter.ts#L219-L221) |
| NET-6 | P1 | Молчаливый фолбэк на публичный PeerJS без env | [peer-config/route.ts](../app/api/peer-config/route.ts#L19-L22) |
| NET-7 | P1 | Нет phase-guard: события переигрываются в любой фазе | [duel-team/plugin.ts](../lib/mechanics/duel-team/plugin.ts#L97-L129) |
| NET-8 | P1 | `restart`/`next-round` не ограничены ролью/фазой | [duel-competition/plugin.ts](../lib/books/rybalka/plugins/duel-competition/plugin.ts#L379-L383) |
| NET-9 | P1 | `character` от гостя не валидируется по ростеру | [DuelNetworkScreen.tsx](../components/duel/DuelNetworkScreen.tsx#L154-L158) |
| NET-10 | P2 | Код комнаты ~30 бит, нет rate-limit/lockout | [peer.ts](../lib/net/peer.ts#L5) |
| NET-11 | P2 | Нет TURN — симметричный NAT не пробьётся | [peer-config/route.ts](../app/api/peer-config/route.ts#L5-L15) |
| NET-12 | P2 | Нет обработки `unavailable-id` на хосте | [peer.ts](../lib/net/peer.ts#L78) |
| NET-13 | P2 | `send()` молча дропает сообщение при закрытом соединении | [peer.ts](../lib/net/peer.ts#L90-L91) |
| NET-14 | P2 | Нет документации/`.env.example` по `PEER_*` и деплою peer-server | — |
| NET-15 | P1 | Нет ни одного теста на `lib/room`, протокол, реконнект | — |

### 3.4. UI и состояние — `UI`

| ID | Sev | Проблема | Где |
|---|---|---|---|
| UI-1 | P1 | Эффекты диалога применяются повторно после перезагрузки/повторного входа: курсор диалога не сохраняется | [DialogueSceneView.tsx](../components/platform/DialogueSceneView.tsx#L146-L150) |
| UI-2 | P1 | Случайные реплики/ответы через `Math.random`, не сохраняются | [DialogueSceneView.tsx](../components/platform/DialogueSceneView.tsx#L541-L549) |
| UI-3 | P2 | Видимость строк диалога фильтруется по замороженному `initialState`, а ответы — по текущему `state` | [DialogueSceneView.tsx](../components/platform/DialogueSceneView.tsx#L113-L116) |
| UI-4 | P1 | Семантика `assetBase` расходится: дуэль передаёт base с `/assets/`, ядро дописывает `assets/` | [games-core.ts](../lib/games-core.ts#L73), [DuelBookScreen.tsx](../components/duel/DuelBookScreen.tsx#L53) |
| UI-5 | P1 | Per-book оболочки и контентная логика в общем коде (`core.story.id`, импорты игр) | [page.tsx](../app/page.tsx#L196-L218), [CoreGameScreen.tsx](../components/screens/CoreGameScreen.tsx#L281-L294) |
| UI-6 | P2 | Двойная инъекция `theme.css` (оболочка + `CoreGameScreen`) | [DuelBookScreen.tsx](../components/duel/DuelBookScreen.tsx#L60-L76), [CoreGameScreen.tsx](../components/screens/CoreGameScreen.tsx#L234-L249) |
| UI-7 | P2 | Мёртвые/заглушечные ветки сети в Rybalka/Zombie | [RybalkaBookScreen.tsx](../components/rybalka/RybalkaBookScreen.tsx#L227-L229), [ZombieBookScreen.tsx](../components/zombie/ZombieBookScreen.tsx#L349-L381) |
| UI-8 | P1 | `localStorage` переполнение глотается молча; `log`/`events` растут без границ | [coreStorage.ts](../lib/coreStorage.ts#L33-L39) |
| UI-9 | P2 | Сложность не входит в сейв | [duel/difficulty.ts](../lib/duel/difficulty.ts#L47-L70), [ZombieBookScreen.tsx](../components/zombie/ZombieBookScreen.tsx#L94-L106) |
| UI-10 | P2 | Несогласованный `saveProgress` для соревнования Rybalka | [RybalkaBookScreen.tsx](../components/rybalka/RybalkaBookScreen.tsx#L232) |
| UI-11 | P2 | Latent StrictMode double-apply эффектов диалога | [DialogueSceneView.tsx](../components/platform/DialogueSceneView.tsx#L136-L144) |
| UI-12 | P2 | `useTypewriter` мутирует refs в рендере; `SpriteView` кэш без версии | [useTypewriter.ts](../lib/useTypewriter.ts#L39-L43) |
| UI-13 | P2 | `TaphophobiaMenu` всегда открывается, даже при наличии сейва | [CoreGameScreen.tsx](../components/screens/CoreGameScreen.tsx#L215) |

### 3.5. Инструменты и процессы — `OPS`

| ID | Sev | Проблема | Где |
|---|---|---|---|
| OPS-1 | P1 | `npm run lint` сломан | [package.json](../package.json#L15) |
| OPS-2 | P1 | `next build` игнорирует ошибки типов | [next.config.ts](../next.config.ts#L19) |
| OPS-3 | P2 | Нет CI | — |
| OPS-4 | P2 | Команда валидатора задокументирована неверно | [scripts/core-validate.ts](../scripts/core-validate.ts#L7) |
| OPS-5 | P2 | Мёртвый legacy-код остаётся и прогоняется в тестах | `lib/engine.ts`, `lib/parse.ts`, `lib/actions.ts`, `lib/combat.ts`, `lib/mechanics/*`, `components/screens/GameScreen.tsx` |
| OPS-6 | P2 | Нет тестов на сеть и UI-маршруты | — |
| OPS-7 | P2 | Документация отстаёт: нет taphophobia/сети/оболочек; README описывает удалённые режимы | [README.md](../README.md#L45-L46), [engine_docs/README.md](../engine_docs/README.md) |

---

## 4. Предполагаемые решения

### 4.1. Ядро (`CORE`)

#### CORE-1 — полная миграция activity

- Добавить быстрый путь в `migrateState`: если `state.version === CORE_STATE_VERSION`, не реконструировать `activity`, а вернуть состояние как есть (после поверхностной нормализации).
- Для старых версий переносить `logStart`, `stateVersion`, `sandbox` из `source.activity`.
- Приёмка: тест «save/restore сохраняет `logStart`, `stateVersion`, `sandbox`»; после restore эти поля совпадают.

#### CORE-2 — версия сейва

- В `restoreSession` проверять `save.version <= CORE_SAVE_VERSION`; при `>` бросать `E_SAVE_VERSION_FUTURE`.
- Приёмка: тест на будущую версию сейва.

#### CORE-3 — восстановление без плагина и корректный `fromVersion`

- Если плагин не найден и activity активна: либо безопасно завершить/сбросить activity с диагностикой, либо показать явную ошибку с восстановлением в story, но не оставлять мягкий лок.
- `migrate(state, fromStateVersion)` передавать `stateVersion` (строкой), а не `pluginVersion`.
- В `sendActivityEvent` при отсутствии точной версии плагина использовать fallback на текущую версию (как в restore) и логировать.
- Приёмка: тесты на «плагин удалён», «старая версия без migrate», «версия изменилась с migrate».

#### CORE-4 / CORE-5 — детерминированный RNG

- Передавать `rng` во все вызовы `applyEffects` в `choose`/`advance`.
- В `restart`: сначала создавать новый rng из seed, затем входить в стартовую сцену.
- Если нужен replay после save: хранить состояние PRNG в `CoreSave` или отказаться от seed для production (явно задокументировать). Минимум — устранить расхождение.
- Приёмка: тесты «`choose` с fixed rng детерминирован», «`restart` равен свежему `createSession(seed)`».

#### CORE-6 — vital-статы и стартовые броски

- Хранить, какой vital-стат истощён, а не один boolean.
- Автолечение применять только к истощённому vital, для которого оно объявлено (убрать хардкод `stamina`/`medkit` в общий конфиг, например `story.deathRules`).
- Инициализировать счётчики из `story.stats[id].initial`, если их нет в `game.yaml.initial`.
- Решить, кто выполняет `stat.roll`: либо core при создании сессии, либо явная команда `roll:initial`, но не React-обход.
- Приёмка: тест «hp=0 + аптечка не лечит stamina и не воскрешает»; «vital с initial стартует живым».

#### CORE-7 — `goto` как настоящий переход

- Либо сделать `goto`-эффект вызовом `enterScene` через единый оркестратор, либо запретить `goto` в `onEnter`/dialogue-эффектах и заменить на явный `to`/`nextRoute`.
- Учесть, что сейчас `goto` используется в steel-rat и zombie-blood.
- Приёмка: после `goto` корректны `visited`, `sceneLogStart`, `onEnter` цели, `transitionCost`, `bleeding`.

#### CORE-8 — расширить `validateStory`

- Проверять: `transitionCosts[].deathScene` и `bleeding.deathScene/medkit`; существование `counter`/`item`/`flag` в эффектах и условиях; `actor`/`counter.actor`; `scene.activity.type` в зарегистрированных плагинах; `prop`/`props` и `story.assets`; `roll.counter.id`; `nextRoute.counter/item`.
- Приёмка: пакеты с битыми ссылками не проходят `parsePackageYaml`; тест на каждый тип ссылки.

#### CORE-9 — настоящий JSON Schema

- Заменить самописный валидатор на полноценную реализацию (например `ajv`) или дописать `oneOf`/`allOf`/`anyOf`/`$ref` корректно.
- Не игнорировать нерезолвимый `$ref`.
- Приёмка: тесты «object `oneOf`», «object `allOf`», «битый `$ref`».

#### CORE-10 — безопасный `applyEffect`

- Добавить `default` с `throw new CoreStoryError('E_EFFECT_TYPE', effect.type)` или валидацию эффекта до применения.
- В host/conformance проверять каждый эффект.
- Приёмка: неизвестный тип не возвращает `undefined`, а даёт диагностику.

#### CORE-11 — неизменяемый `PluginContext`

- Передавать копии/`Object.freeze` для `items`/`flags`/`encounters`/`initialCounters` (в dev — обязательно, в prod — по крайней мере копии).
- Задокументировать контракт «плагин не мутирует мир напрямую».
- Приёмка: мутация `ctx.items` не меняет `CoreState`.

#### CORE-12 — очередь activity

- Очищать `activityQueue` при любом завершении/`goto`.
- Реализовать `CorePreActionRef.optional` (пропускать отсутствующий плагин с предупреждением, а не падать).
- Держать очередь внутри host, не в публичном `CoreState`, либо добавить инвариант и тест.

#### CORE-13 / CORE-14 — rng для roll и async

- `roll` учитывать `counter.actor`.
- `async-activity` передавать `rng` в `applyEffects`.
- Приёмка: тест roll по actor; sandbox random-эффект детерминирован.

#### CORE-15 / CORE-16 / CORE-17 — строгие миграции и валидация результата

- Нормализовать `status` без превращения произвольного значения в `active`.
- Не молча менять dice (`d1` оставлять `d1`, `0dN` — ошибка валидации), `random_counter` использовать `min + floor(rng*(max-min+1))` с защитой от `rng===1`.
- В host валидировать `PluginResult`: `state` сериализуем, `effects` — массив валидных эффектов, `status` из enum.

#### CORE-18 — схемы плагинов

- Добавить JSON-схемы для `tactical`, `taphophobia`, `duel-arena`, `duel-team`.
- Приёмка: пакеты с невалидным конфигом падают на `validatePluginConfig`.

### 4.2. Механики (`MECH`)

- **MECH-1 (duel draw):** не уменьшать `playerHp` при ничье; привязать внутренний HP и мировой счётчик к одному источнику.
- **MECH-2 (commentator):** принимать `rng` в `buildBattleScript`/`pickCommentator`; убрать module-level `lastPick` или перенести в state.
- **MECH-3 (tactical migrate):** написать `migrate` с версии 1 на 2 (дозаполнить `corpses`/`walls`/`facing`) либо сбрасывать activity с предупреждением.
- **MECH-4 (targetScore):** передавать `targetScore` в `duelWinner`.
- **MECH-5 (zombie prebattle):** сохранять/восстанавливать `prebattle` в `migrate` и `view`/`reduce`.
- **MECH-6 (duel-team draw):** при `winnerSide === null` и отсутствии живых юнитов завершать раунд явно (`draw`/`battle-done`), а не давать пустой order.
- **MECH-7 (baseDefenseLimit):** в `applyPair` сохранять `host.baseDefenseLimit`/`guest.baseDefenseLimit` из юнита.
- **MECH-8 (rematch):** хранить исходный конфиг боя в state и пересоздавать из него, не зашивая `mode:'bot'`.
- **MECH-9 (shuffle):** заменить на Fisher–Yates.
- **MECH-10 (generic units/flags):** вынести имена флагов/юнитов в конфиг; проверять `character` по ростеру.
- **MECH-11 (arcade nesting):** либо пробрасывать `result.effects`/`status`, либо явно документировать и синхронизировать все эффекты; пересчитывать `usableWeaponIds`/ammo на каждое действие.
- **MECH-12 (activity completion):** позволить `arcade-mini-battle`/`duel-competition` возвращать `completed`/`goto`; отделить «выход UI» от «завершения activity».
- **MECH-13 (rybalka):** id предметов из конфига; единый источник `maxFatigue`; phase-guard для `bait:`.
- **MECH-14/15 (taphophobia):** единый дефолт `steps`; убрать мёртвый код; `breath:penalty` учитывать `failureWarning`; сделать `addLog` чистой (не мутировать входной state).

### 4.3. Сеть (`NET`)

Приоритет: **без NET-1/NET-2 сеть нельзя включать в публичный доступ.**

- **NET-1:** связать каждое соединение с ролью (`host`/`guest`) и передавать роль в `reduce`, а не брать `side`/`slot` из payload. Хост валидирует команду от имени конкретного участника.
- **NET-2:** обернуть `dispatch` в `try/catch`; отклонять `defenseZones` не-массив; возвращать гостю ошибку, а не ронять обработчик.
- **NET-3:** допускать одного гостя с токеном сессии/переподключения; второе соединение отклонять или требовать rejoin-токен.
- **NET-4:** реализовать handshake `protocolVersion`/`gameId`/`gameVersion`; префикс комнаты делать уникальным по игре.
- **NET-5:** валидировать входящий `state`; по возможности слать не полный `CoreState`, а необходимый view-state.
- **NET-6:** не падать молча на публичный PeerJS — явно выбирать конфиг и предупреждать/отключать сеть, если своего сервера нет.
- **NET-7/NET-8:** phase-guard в `reduce`; ограничить `restart`/`next-round` ролью и фазой.
- **NET-9:** валидировать `character` по ростеру на хосте.
- **NET-10..NET-14:** длиннее код, rate-limit/lockout, TURN, обработка `unavailable-id`, буферизация/ack `send`, `.env.example` и README.
- **NET-15:** добавить тесты на `CoreRoomHost`/`CoreRoomGuest` (хотя бы headless с фейковым транспортом): роль, phase-guard, реконнект, таймаут.

### 4.4. UI и состояние (`UI`)

- **UI-1/UI-2:** перенести курсор диалога и выбранные случайные варианты в `CoreState` (или применять эффекты только при завершении диалога одной транзакцией). Случайность через session rng.
- **UI-3:** фильтровать строки диалога по текущему `state`, а не по `initialState`.
- **UI-4:** зафиксировать единый `assetBase` (рекомендация: всегда корень пакета без `/assets/`); дуэльные пути привести к общему соглашению.
- **UI-5:** заменить per-book экраны на data-driven `BookShell`/`book config`; убрать `core.story.id` из `CoreGameScreen`.
- **UI-6:** одна точка инъекции темы.
- **UI-7:** удалить мёртвые `network-host`/`network-join` и заглушку «не реализовано»; единая точка входа в сеть.
- **UI-8:** ограничить `log`/`events` (кольцевой буфер), перехватывать `QuotaExceededError` и показывать пользователю.
- **UI-9:** хранить сложность/опции как отдельный run-параметр или валидировать при «ПРОДОЛЖИТЬ».
- **UI-10:** единый флаг сохранения для standalone-режимов.
- **UI-11:** сделать применение эффектов устойчивым к StrictMode.
- **UI-12:** исправить render-mutation в `useTypewriter`, добавить инвалидацию кэша `SpriteView`.
- **UI-13:** показывать `TaphophobiaMenu` только при отсутствии сейва или по явному выбору.

### 4.5. Инструменты (`OPS`)

- **OPS-1:** починить `lint` (добавить ESLint-конфиг и корректный скрипт).
- **OPS-2:** включить `ignoreBuildErrors: false` после приведения кода в порядок (или хотя бы добавить обязательный `typecheck` в CI).
- **OPS-3:** добавить CI: `typecheck`, `lint`, `test`, `build` (или первые три + typecheck).
- **OPS-4:** исправить `core-validate`/документацию: команда должна принимать `games/<id>` или резолвить `games/`.
- **OPS-5:** удалить legacy-код и его тесты, либо вынести в отдельный архив.
- **OPS-6:** добавить тесты на сеть и UI-маршруты (хотя бы smoke).
- **OPS-7:** обновить `README.md`, `engine_docs/README.md`, `ARCHITECTURE.md`, `PLATFORM_PLAN.md`, ADR под фактическое состояние.

---

## 5. Рекомендуемый порядок работ

### Этап 0 — инструменты и быстрые победы (1–2 дня)

1. Починить lint, добавить CI-скрипты.
2. Исправить `core:validate` и документацию.
3. Обновить верхнеуровневые доки (список пакетов, сеть, фактические механики).
4. Добавить `.gitignore`/cleanup для артефактов.

Приёмка: `lint`, `typecheck`, `test` зелёные; команды валидации работают как задокументировано.

### Этап 1 — ядро: сохранение, RNG, переходы, валидация

Чинить в порядке:

1. CORE-1, CORE-2, CORE-3 (сейв — основа всего).
2. CORE-10, CORE-7 (эффекты и goto — падения/неверные переходы).
3. CORE-4, CORE-5 (RNG).
4. CORE-6 (vital/смерть).
5. CORE-8, CORE-9, CORE-18 (валидация).

Каждый фикс сопровождается регрессионным тестом. После этапа — прогон всех 237 тестов + новые.

### Этап 2 — механики

1. MECH-1, MECH-3, MECH-4, MECH-5, MECH-7 (реальные баги боёв).
2. MECH-2, MECH-6, MECH-8..MECH-15 (логика и чистота).

Приёмка: тесты на ничью, targetScore, миграцию tactical/prebattle, baseDefenseLimit.

### Этап 3 — сеть

1. NET-1, NET-2 (обязательно).
2. NET-3..NET-9 (протокол, роли, валидация).
3. NET-10..NET-15 (hardening и тесты).

Если нет времени на полноценную сеть — временно скрыть/выключить сетевые пункты меню, а не оставлять эксплуатируемый протокол.

### Этап 4 — UI/состояние

1. UI-1, UI-2, UI-3 (диалог).
2. UI-4, UI-8, UI-9, UI-10, UI-11, UI-13 (состояние/сейв).
3. UI-5, UI-6, UI-7 (архитектура оболочек).
4. UI-12 (мелочи React).

### Этап 5 — архитектурная чистка (может идти параллельно, дольше)

1. Убрать `core.story.id` и игровые импорты из core/UI.
2. Data-driven `BookShell`.
3. Удалить legacy.
4. Обновить ADR.

---

## 6. Критерий завершённости

- `lint`, `typecheck`, `test`, `build` зелёные в CI.
- Все P0/P1 закрыты или явно отключены с понятной пометкой.
- Каждый закрытый P0/P1 имеет регрессионный тест.
- Сетевые команды не позволяют игроку действовать за другого участника и не роняют хост.
- Сохранение не теряет метаданные activity и не оставляет мягких локов.
- Диалог и случайные выборы восстанавливаются без дублирования эффектов.
- Новая книга добавляется без правок `app/page.tsx`, `lib/core` и общих экранов.
- Документация соответствует коду.

---

## 7. Приложение: команды воспроизведения

```bash
# тесты
TSX_DISABLE_CACHE=1 node --import tsx --test test/*.test.ts

# типы
npm run typecheck

# валидация пакета (корректный путь)
TSX_DISABLE_CACHE=1 node --import tsx scripts/core-validate.ts games/zombie-blood
```

Часть дефектов уже подтверждена исполняемыми пробами (см. столбец «Воспроизведение»
в реестре). Их стоит превратить в тесты в соответствующих `test/*.test.ts`.
