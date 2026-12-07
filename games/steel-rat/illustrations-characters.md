# illustrations-characters.md

Каталог персонажей и эмоций для диалогов `steel-rat`.
Пути: `assets/dialogue/<id>/<emotion>.png`.

| ID | Персонаж | Роль | Сцены | Эмоции | Есть | План |
|---|---|---|---|---|---|---|
| jim | Джим ди Гриз / Стальная Крыса | рассказчик и инструктор | prolog, 30, 42, 149, 330 | neutral, grin, angry, confused, thoughtful, horrified, rage, laugh, proud, sad, shocked | 11 | 0 |
| professor | Профессор Гейстескранк | безумный учёный, цель миссии | 93, 118, 121, 158, 201, 221, 299 | neutral, smirk, mad, angry, scared, pleading, triumphant, sly | 2 | 6 |
| seyidi | Сейди-Садистик | главарь Сынов Садизма | 102, 109, 147, 156, 159, 278 | neutral, smile, cruel, seductive, angry, rage, triumphant, bored, impatient, surprised | 0 | 10 |
| betsy | Бетси-На-Все-Руки-Мастерица | мошенница, пленившая героя | 99, 106, 189 | neutral, smile, content, aggressive, confused, crying, fear_scream, laugh, pensive, rage, scared | 11 | 0 |
| harry | Волосатый Гарри | убийца каннибалов, владелец замка | 118, 121, 156 | neutral, hungry, angry, rage, pained, scared, gloating | 0 | 7 |
| arbutnot | Арбутнот Отверженный | союзник и предатель | 65, 94, 149, 156, 216 | neutral, smile, sad, smirk, scared, anger, rage, confused, shocked, laugh | 10 | 0 |
| robbin | Роббин Гут | лесной разбойник и лучник | 131, 156, 311 | neutral, smug, angry, excited, defeated, friendly, scared | 0 | 7 |
| duke | Герцог Гроан | вельможа-предатель | 156, 330 | charming, treacherous, angry, gloating, neutral | 0 | 5 |
| dragon | Дракон / звездное чудовище | хозяин подземелья | 93, 158, 201, 221, 299, 350 | neutral, amused, hungry, angry, sleepy, sly, impressed, serious | 0 | 8 |
| roc | Птица Рок | гигантская птица | 113, 199 | neutral, amused, offended, sly, sleepy, angry, excited, friendly | 0 | 8 |
| boar | Гигантский кабан | говорящий кабан | 52, 68, 187, 323 | neutral, amused, friendly, hungry, angry | 0 | 5 |
| keeper | Смотритель арены | старик у дверей | 239 | scared, cunning, neutral, sly, apologetic | 0 | 5 |
| warden | Начальник стражи | толстяк в зале арены | 334 | cruel, gloating, angry, neutral | 0 | 4 |
| grunt | Громила-конвоир / боец арены | стражник или противник | 280, 285, 334 | cruel, gloating, angry, amused, surprised, scared, neutral | 0 | 7 |
| guard | Стражник у ворот | стражник замка | 6 | angry, suspicious, rage, scared | 0 | 4 |
| oldman | Старик на дороге | глуховатый прохожий | 97 | deaf, scared, neutral, friendly, sly | 0 | 5 |
| tavern_owner | Хозяин таверны | владелец таверны | 170 | grateful, friendly, neutral, scared | 0 | 4 |
| sly | Слюй Работорговец | работорговец | 216, 334 | angry, pained, scared | 0 | 3 |
| robot | Робот-стражник / гигант | робот на службе герцога | 246, 252, 258, 262, 324 | neutral, angry, suspicious, rage, scared, grateful, friendly, sad, weeping | 0 | 9 |
| small_robot | Маленький робот | робот с шестью манипуляторами | 324 | neutral, indignant, angry, friendly | 0 | 4 |

## Приоритеты

**Готовы:** Джим (11), Бетси (11), Арбутнот (10), профессор (2).

1. **Сейди** — 10 эмоций; ключевые `smile`, `cruel`, `seductive`, `triumphant`
   (102, 109, 147, 156, 159, 278).
2. **Дракон** — 8 эмоций; `amused`, `hungry`, `sleepy`, `sly` (93, 299, 350).
3. **Птица Рок** — 8 эмоций; `offended`, `sleepy`, `angry` (113, 199).
4. **Гарри, Роббин, Герцог** — 7/7/5 эмоций (118, 121, 131, 156, 311, 330).
5. **Второстепенные** (стражник, старик, смотритель, начальник стражи,
   громила, хозяин таверны, роботы) — минимальный набор `neutral` + 2–3 эмоции.

## Существующие портреты

- `assets/dialogue/jim/` — 11 эмоций;
- `assets/dialogue/betsy/` — 11;
- `assets/dialogue/arbutnot/` — 10;
- `assets/dialogue/professor/` — neutral, smirk.

Джим, Бетси и Арбутнот — из `pic_v2/steelrat/dialogues`;
профессор — из ZombieBlood (`scientist`).
Остальные персонажи пока без портретов: runtime использует `neutral`/заглушку.

## Эмоции в диалогах

- **Джим ди Гриз / Стальная Крыса**: angry, grin, laugh, proud.
- **Профессор Гейстескранк**: mad, smirk.
- **Бетси-На-Все-Руки-Мастерица**: aggressive, content, smile.
- **Волосатый Гарри**: hungry.
- **Арбутнот Отверженный**: neutral, sad, smile, smirk.
- **Роббин Гут**: angry, defeated, excited, neutral, smug.
- **Герцог Гроан**: charming, treacherous.
- **Дракон / звездное чудовище**: amused, hungry, neutral, serious, sly.
- **Птица Рок**: amused, angry, excited, neutral, offended, sleepy, sly.
- **Гигантский кабан**: amused, friendly, hungry, neutral.
- **Смотритель арены**: cunning, neutral, scared, sly.
- **Начальник стражи**: cruel, gloating.
- **Громила-конвоир / боец арены**: amused, cruel, gloating, neutral, scared, surprised.
- **Стражник у ворот**: angry, rage, suspicious.
- **Старик на дороге**: deaf, friendly, neutral, scared.
- **Робот-стражник / гигант**: angry, grateful, rage, sad, suspicious, weeping.
- **Маленький робот**: indignant.

## Проверки

- каждый `actor` в `dialogue.lines` объявлен в `cast`;
- у каждой реплики персонажа есть `emotion`;
- отсутствующий портрет не ломает сцену: fallback на `neutral`/заглушку;
- новые портреты не подключаются в `story.yaml`, пока файла нет.

