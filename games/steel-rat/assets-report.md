# assets-report.md

Отчёт по ассетам пакета `steel-rat` (`game/1` + `story/1`).

**Политика:** старые иллюстрации SteelRat удалены. Новый набор — по
таксономии ZombieBlood: фоны диалогов, портреты персонажей с эмоциями,
иконки предметов/оружия, музыка. Существующие файлы — только переиспользованные
из ZombieBlood; новые ассеты — `planned` и не подключены к runtime.

Промпты для всех 17 финальных фонов — [illustrations-backgrounds-prompts.md](illustrations-backgrounds-prompts.md).

В таблицах ниже — 7 фонов диалогов, которых ещё нет в пакете. Финальный набор шире: 17 фонов диалогов, включая замены временных `tavern`, `forest-road`, `cell`, `castle-corridor`, `lab`, `study`; полный список — в промптах.

## Сводка

- сцен в пакете: **352** (351 исторических + `rules`)
- существующих ассетов: **44**
- старых иллюстраций/музыки SteelRat в пакете: **0**
- планируемых фонов диалогов: **7**
- планируемых фонов ключевых сцен: **8**
- планируемых наборов портретов: **17**
- планируемых иконок предметов/оружия: **11**
- планируемых музыкальных треков: **5**
- планируемая обложка: **1** (`assets/cover.jpg`)

## Существующие (в пакете)

| id | kind | path | used_by | status | source | alt | notes |
|---|---|---|---|---|---|---|---|
| bg.tavern | dialogue-background | assets/dialogue/backgrounds/tavern.jpg | 170 | existing | reused ZombieBlood | Таверна: зал, стойка, очаг | Переиспользован `village-inn.jpg` из ZombieBlood; подходит для таверны. |
| bg.forest-road | dialogue-background | assets/dialogue/backgrounds/forest-road.jpg | 65, 97, 131, 149, 156, 311, 324, 330 | existing | reused ZombieBlood | Лесная дорога, замок вдали | Переиспользован `forest-road.jpg` из ZombieBlood; ключевой фон дороги и леса. |
| bg.cell | dialogue-background | assets/dialogue/backgrounds/cell.png | 99, 239, 280, 334 | existing | reused ZombieBlood | Каменная камера/зал | Переиспользован `cell.png` из ZombieBlood; камера, зал ожидания арены. |
| bg.castle-corridor | dialogue-background | assets/dialogue/backgrounds/castle-corridor.png | 6, 252 | existing | reused ZombieBlood | Коридор замка | Переиспользован `corridor.png`; ворота/коридор стражи. |
| bg.lab | dialogue-background | assets/dialogue/backgrounds/lab.png | 93, 299, 350 | existing | reused ZombieBlood | Лаборатория/покои дракона | Переиспользован `lab.png`; столы, склянки, клетка. |
| bg.study | dialogue-background | assets/dialogue/backgrounds/study.png | 102 | existing | reused ZombieBlood | Комната с креслом и столом | Переиспользован `cabinet.png`; комната Сейди. |
| portrait.professor.neutral | portrait | assets/dialogue/professor/neutral.png | 93, 121 | existing | reused ZombieBlood | Профессор Гейстескранк, нейтральный | Переиспользован `scientist/neutral.png` из ZombieBlood. |
| portrait.professor.smirk | portrait | assets/dialogue/professor/smirk.png | 121 | existing | reused ZombieBlood | Профессор Гейстескранк, усмешка | Переиспользован `scientist/smirk.png`. |
| weapon.sword.icon | weapon-icon | assets/weapons/sword.png | items.sword | existing | reused ZombieBlood | Меч | Переиспользован `weapons/sword.png` из ZombieBlood. |
| weapon.knife.icon | weapon-icon | assets/weapons/knife.png | items.knife | existing | reused ZombieBlood | Нож | Переиспользован `weapons/knife.png`. |
| item.medkit.icon | item-icon | assets/items/medkit.png | items.medkit | existing | reused ZombieBlood | Аптечка | Переиспользован `items/medkit.png`. |
| item.smoke_grenade.icon | item-icon | assets/items/smoke_grenade.png | items.smoke_grenade | existing | reused ZombieBlood | Дымовая граната | Переиспользован `items/grenade.png`; сонная граната — отдельный planned-icon. |
| portrait.jim.neutral | portrait | assets/dialogue/jim/neutral.png | prolog, 149, 330 | existing | new (pic_v2/steelrat) | Джим ди Гриз, neutral | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.jim.grin | portrait | assets/dialogue/jim/grin.png | prolog, 149, 330 | existing | new (pic_v2/steelrat) | Джим ди Гриз, grin | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.jim.angry | portrait | assets/dialogue/jim/angry.png | prolog, 149, 330 | existing | new (pic_v2/steelrat) | Джим ди Гриз, angry | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.jim.confused | portrait | assets/dialogue/jim/confused.png | prolog, 149, 330 | existing | new (pic_v2/steelrat) | Джим ди Гриз, confused | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.jim.thoughtful | portrait | assets/dialogue/jim/thoughtful.png | prolog, 149, 330 | existing | new (pic_v2/steelrat) | Джим ди Гриз, thoughtful | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.jim.horrified | portrait | assets/dialogue/jim/horrified.png | prolog, 149, 330 | existing | new (pic_v2/steelrat) | Джим ди Гриз, horrified | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.jim.rage | portrait | assets/dialogue/jim/rage.png | prolog, 149, 330 | existing | new (pic_v2/steelrat) | Джим ди Гриз, rage | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.jim.laugh | portrait | assets/dialogue/jim/laugh.png | prolog, 149, 330 | existing | new (pic_v2/steelrat) | Джим ди Гриз, laugh | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.jim.proud | portrait | assets/dialogue/jim/proud.png | prolog, 149, 330 | existing | new (pic_v2/steelrat) | Джим ди Гриз, proud | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.jim.sad | portrait | assets/dialogue/jim/sad.png | prolog, 149, 330 | existing | new (pic_v2/steelrat) | Джим ди Гриз, sad | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.jim.shocked | portrait | assets/dialogue/jim/shocked.png | prolog, 149, 330 | existing | new (pic_v2/steelrat) | Джим ди Гриз, shocked | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.betsy.neutral | portrait | assets/dialogue/betsy/neutral.png | 99 | existing | new (pic_v2/steelrat) | Бетси, neutral | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.betsy.smile | portrait | assets/dialogue/betsy/smile.png | 99 | existing | new (pic_v2/steelrat) | Бетси, smile | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.betsy.content | portrait | assets/dialogue/betsy/content.png | 99 | existing | new (pic_v2/steelrat) | Бетси, content | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.betsy.aggressive | portrait | assets/dialogue/betsy/aggressive.png | 99 | existing | new (pic_v2/steelrat) | Бетси, aggressive | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.betsy.confused | portrait | assets/dialogue/betsy/confused.png | 99 | existing | new (pic_v2/steelrat) | Бетси, confused | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.betsy.crying | portrait | assets/dialogue/betsy/crying.png | 99 | existing | new (pic_v2/steelrat) | Бетси, crying | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.betsy.fear_scream | portrait | assets/dialogue/betsy/fear_scream.png | 99 | existing | new (pic_v2/steelrat) | Бетси, fear_scream | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.betsy.laugh | portrait | assets/dialogue/betsy/laugh.png | 99 | existing | new (pic_v2/steelrat) | Бетси, laugh | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.betsy.pensive | portrait | assets/dialogue/betsy/pensive.png | 99 | existing | new (pic_v2/steelrat) | Бетси, pensive | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.betsy.rage | portrait | assets/dialogue/betsy/rage.png | 99 | existing | new (pic_v2/steelrat) | Бетси, rage | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.betsy.scared | portrait | assets/dialogue/betsy/scared.png | 99 | existing | new (pic_v2/steelrat) | Бетси, scared | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.arbutnot.neutral | portrait | assets/dialogue/arbutnot/neutral.png | 65, 149, 156 | existing | new (pic_v2/steelrat) | Арбутнот, neutral | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.arbutnot.smile | portrait | assets/dialogue/arbutnot/smile.png | 65, 149, 156 | existing | new (pic_v2/steelrat) | Арбутнот, smile | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.arbutnot.sad | portrait | assets/dialogue/arbutnot/sad.png | 65, 149, 156 | existing | new (pic_v2/steelrat) | Арбутнот, sad | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.arbutnot.smirk | portrait | assets/dialogue/arbutnot/smirk.png | 65, 149, 156 | existing | new (pic_v2/steelrat) | Арбутнот, smirk | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.arbutnot.scared | portrait | assets/dialogue/arbutnot/scared.png | 65, 149, 156 | existing | new (pic_v2/steelrat) | Арбутнот, scared | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.arbutnot.anger | portrait | assets/dialogue/arbutnot/anger.png | 65, 149, 156 | existing | new (pic_v2/steelrat) | Арбутнот, anger | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.arbutnot.rage | portrait | assets/dialogue/arbutnot/rage.png | 65, 149, 156 | existing | new (pic_v2/steelrat) | Арбутнот, rage | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.arbutnot.confused | portrait | assets/dialogue/arbutnot/confused.png | 65, 149, 156 | existing | new (pic_v2/steelrat) | Арбутнот, confused | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.arbutnot.shocked | portrait | assets/dialogue/arbutnot/shocked.png | 65, 149, 156 | existing | new (pic_v2/steelrat) | Арбутнот, shocked | Новый портрет из pic_v2/steelrat/dialogues. |
| portrait.arbutnot.laugh | portrait | assets/dialogue/arbutnot/laugh.png | 65, 149, 156 | existing | new (pic_v2/steelrat) | Арбутнот, laugh | Новый портрет из pic_v2/steelrat/dialogues. |

## Планируемые: фоны диалогов

| id | path | used_by | status | что нарисовать | цитата |
|---|---|---|---|---|---|
| bg.throne-room | `assets/dialogue/backgrounds/throne-room.jpg` | 121 | planned | Тронный зал Волосатого Гарри: костяной трон, колонны, факелы, стража | «Гарри восседает на троне из человеческих костей» |
| bg.jungle-canopy | `assets/dialogue/backgrounds/jungle-canopy.jpg` | 113 | planned | Крона дерева-гиганта, гнездо птицы Рок, ветвь шириной с автостраду | «На её конце гнездо, в нём сидит птица размером с самолет» |
| bg.jungle-clearing | `assets/dialogue/backgrounds/jungle-clearing.jpg` | 187 | planned | Лесная поляна, гигантский кабан, поваленные деревья | «Кабан усаживается на корточки и говорит» |
| bg.jungle | `assets/dialogue/backgrounds/jungle.jpg` | 278 | planned | Джунгли, лианы, рубин на земле, Сыны Садизма | «Сейди хватает его и со смехом кружится вокруг тебя» |
| bg.sky-storm | `assets/dialogue/backgrounds/sky-storm.jpg` | 199 | planned | Полёт на птице Рок в грозовой туче, молнии, две башни внизу | «Птица ныряет в самое сердце шторма» |
| bg.castle-gate | `assets/dialogue/backgrounds/castle-gate.jpg` | 6 | planned | Ворота Зловонного замка, стража с дубиной, арка; замена временного corridor | «Ты подходишь к воротам замка» |
| bg.arena-gate | `assets/dialogue/backgrounds/arena-gate.jpg` | 239 | planned | Комната ожидания арены, две двери «ЛЬВЫ» и «ВОЛКИ»; замена временного cell | «над одной дверью надпись «ЛЬВЫ», над другой — «ВОЛКИ»» |

## Планируемые: фоны ключевых сцен

| id | path | used_by | status | что нарисовать | цитата |
|---|---|---|---|---|---|
| bg.arena | `assets/dialogue/backgrounds/arena.jpg` | 58, 60, 144, 160 | planned | Арена: песчаный пол, трибуны, бойцы, королевская ложа | «На трибунах беснуется толпа» |
| bg.prologue | `assets/dialogue/backgrounds/prologue.jpg` | prolog, 30 | planned | Плац Корпуса, строй новобранцев, инструктор, знамя | «Шаг вперед. Не робей, парень.» |
| bg.arrival | `assets/dialogue/backgrounds/arrival.jpg` | 42 | planned | Прибытие на Скралдеспенд: скалы, чужой город, ветер | «Вот мы и на солнечной Скралдеспенде» |
| bg.cave | `assets/dialogue/backgrounds/cave.jpg` | 47, 96, 333 | planned | Пещера/тоннель, капли воды, свет в конце | «перед тобой — темный тоннель» |
| bg.desert-ruins | `assets/dialogue/backgrounds/desert-ruins.jpg` | 8, 225 | planned | Пустыня, руины древнего города, следы на песке | «Следы уходят за горизонт» |
| bg.bridge | `assets/dialogue/backgrounds/bridge.jpg` | 214 | planned | Подвесной мост над ущельем, облака внизу | «ты подходишь к длиннющему подвесному мосту» |
| bg.city-street | `assets/dialogue/backgrounds/city-street.jpg` | 53, 167 | planned | Улица города-тюрьмы: низкие дома, вывески, толпа | «деревенька перед тобой напоминает городскую свалку» |
| bg.river-bank | `assets/dialogue/backgrounds/river-bank.jpg` | 3, 26, 135, 263, 306 | planned | Река, лодка, каменистый берег, камыш | «Вот ты уже на середине реки» |

## Планируемые: иконки предметов и оружия

| item | path | status | получение | трата/потеря | назначение |
|---|---|---|---|---|---|
| sleep_grenade | `assets/items/sleep_grenade.png` | planned | 42 | 64А, 170, 189, 216 | «Лимонка»; нужен отдельный значок (сонный газ). |
| nose_filter | `assets/items/nose_filter.png` | planned | 42 | 216 | Фильтры от собственного сонного газа. |
| chainmail | `assets/items/chainmail.png` | planned | 109 | 271 | Тяжёлая кольчуга; снимается в 271. |
| helmet | `assets/items/helmet.png` | planned | 109 | 271 | Медный шлем с красным пером; снимается в 271. |
| bow | `assets/weapons/bow.png` | planned | 109, 41А | 21, 59, 149, 159, 185, 330 | Лук и колчан; используется в 131/135/263. |
| morning_star | `assets/weapons/morning_star.png` | planned | 41Б | 21, 59, 149, 159, 161, 330 | Шипастая палица; выбор оружия в 41. |
| staff | `assets/weapons/staff.png` | planned | 67А, 146, 290 | 21, 59, 149, 159, 330 | Посох из придорожных кустов; опора в 186. |
| feather | `assets/weapons/feather.png` | planned | 239 | — | Большущее птичье перо — «оружие» арены. |
| ruby | `assets/items/ruby.png` | planned | 165 | 278 | Квестовый рубин; Сейди забирает его в 278. |
| matter_transmitter | `assets/items/matter_transmitter.png` | planned | 30 | — | Портативный передатчик; сюжетный предмет. |
| invisible_belt | `assets/items/invisible_belt.png` | planned | 170 | — | Волшебный ремень; зарядность — счётчик `belt_charges`. |

## Планируемые: портреты персонажей

| id | персонаж | сцены | эмоции | файлов | статус |
|---|---|---|---|---|---|
| jim | Джим ди Гриз / Стальная Крыса | prolog, 30, 42, 149, 330 | neutral, grin, angry, confused, thoughtful, horrified, rage, laugh, proud, sad, shocked | 0 | planned |
| professor | Профессор Гейстескранк | 93, 118, 121, 158, 201, 221, 299 | neutral, smirk, mad, angry, scared, pleading, triumphant, sly | 6 | planned |
| seyidi | Сейди-Садистик | 102, 109, 147, 156, 159, 278 | neutral, smile, cruel, seductive, angry, rage, triumphant, bored, impatient, surprised | 10 | planned |
| betsy | Бетси-На-Все-Руки-Мастерица | 99, 106, 189 | neutral, smile, content, aggressive, confused, crying, fear_scream, laugh, pensive, rage, scared | 0 | planned |
| harry | Волосатый Гарри | 118, 121, 156 | neutral, hungry, angry, rage, pained, scared, gloating | 7 | planned |
| arbutnot | Арбутнот Отверженный | 65, 94, 149, 156, 216 | neutral, smile, sad, smirk, scared, anger, rage, confused, shocked, laugh | 0 | planned |
| robbin | Роббин Гут | 131, 156, 311 | neutral, smug, angry, excited, defeated, friendly, scared | 7 | planned |
| duke | Герцог Гроан | 156, 330 | charming, treacherous, angry, gloating, neutral | 5 | planned |
| dragon | Дракон / звездное чудовище | 93, 158, 201, 221, 299, 350 | neutral, amused, hungry, angry, sleepy, sly, impressed, serious | 8 | planned |
| roc | Птица Рок | 113, 199 | neutral, amused, offended, sly, sleepy, angry, excited, friendly | 8 | planned |
| boar | Гигантский кабан | 52, 68, 187, 323 | neutral, amused, friendly, hungry, angry | 5 | planned |
| keeper | Смотритель арены | 239 | scared, cunning, neutral, sly, apologetic | 5 | planned |
| warden | Начальник стражи | 334 | cruel, gloating, angry, neutral | 4 | planned |
| grunt | Громила-конвоир / боец арены | 280, 285, 334 | cruel, gloating, angry, amused, surprised, scared, neutral | 7 | planned |
| guard | Стражник у ворот | 6 | angry, suspicious, rage, scared | 4 | planned |
| oldman | Старик на дороге | 97 | deaf, scared, neutral, friendly, sly | 5 | planned |
| tavern_owner | Хозяин таверны | 170 | grateful, friendly, neutral, scared | 4 | planned |
| sly | Слюй Работорговец | 216, 334 | angry, pained, scared | 3 | planned |
| robot | Робот-стражник / гигант | 246, 252, 258, 262, 324 | neutral, angry, suspicious, rage, scared, grateful, friendly, sad, weeping | 9 | planned |
| small_robot | Маленький робот | 324 | neutral, indignant, angry, friendly | 4 | planned |

Полные пути: `assets/dialogue/<id>/<emotion>.png`. Существующие портреты
профессора: `assets/dialogue/professor/neutral.png`, `.../smirk.png`.

## Планируемые: музыка и обложка

| id | path | status | назначение |
|---|---|---|---|
| audio.music.calm | `assets/music/calm.mp3` | planned | передышка, дорога, торг, разговор |
| audio.music.tense | `assets/music/tense.mp3` | planned | ожидание, погоня, подготовка |
| audio.music.danger | `assets/music/danger.mp3` | planned | стычка, хищник, стража, ловушка |
| audio.music.victory | `assets/music/victory.mp3` | planned | победа, награда, успех |
| audio.music.mystery | `assets/music/mystery.mp3` | planned | тайна, лабиринт, дракон |
| cover | `assets/cover.jpg` | planned | обложка книги |

## Проверки

- все `existing` пути существуют; `core:validate` — 0 ошибок;
- все `existing` пути относительные, без `..`, URL и пробелов;
- в runtime не подключено ни одного отсутствующего файла;
- старые `assets/images/` и `assets/music/` удалены;
- у всех 25 диалоговых сцен есть `dialogue.lines`; фоны только существующие;
- у 4 предметов есть иконки (sword, knife, medkit, smoke_grenade);
- остальные иконки/портреты/фоны — `planned`, в `story.yaml` не ссылаются;
- музыка в runtime пока не подключена: `story.yaml` без `music`;
- права на переиспользованные файлы ZombieBlood — внутренний проект;
  перед публикацией проверить лицензию (см. `review.md`).

