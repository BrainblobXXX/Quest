export const DEMO_GAME_YAML = `format: game/1
id: studio-demo
title: "Studio Demo"
entry: start
presentation: classic
initial:
  playerName: "Игрок"
  counters:
    skill: 3
    hp: 10
  items:
    lantern: 1
  flags:
    started: true
`;

export const DEMO_STORY_YAML = `format: story/1
map:
  title: "Карта пещеры"
  locations:
    - id: start
      label: "Порог"
      x: 14
      y: 70
      scene: start
    - id: duel
      label: "Тень"
      x: 42
      y: 32
      scene: duel
      detail: "Опасность"
    - id: sandbox
      label: "Песочница"
      x: 30
      y: 18
      scene: sandbox
      detail: "Worker"
    - id: cave
      label: "Пещера"
      x: 68
      y: 62
      scene: cave
    - id: end
      label: "Финал"
      x: 87
      y: 20
      scene: end
scenes:
  start:
    id: start
    title: "Порог"
    speaker: "Страж"
    expression: "спокойно"
    text: "Вы стоите у входа в пещеру. Чтобы войти, сначала нужно проверить, хватит ли смелости."
    choices:
      - id: check
        label: "Проверить смелость"
        to: check
      - id: duel
        label: "Сразу в бой"
        to: duel
      - id: sandbox
        label: "Песочница"
        to: sandbox
  check:
    id: check
    title: "Проверка"
    speaker: "Страж"
    expression: "испытующе"
    text: "Бросьте кубики и проверьте навык."
    activity:
      type: check
      config:
        formula: "2d6"
        stat: skill
        difficulty: 7
        label: "СМЕЛОСТЬ"
        success: cave
        failure: end
  duel:
    id: duel
    title: "Дуэль"
    speaker: "Тень"
    expression: "враждебно"
    text: "Из темноты выходит Тень. Она поднимает клинок."
    activity:
      type: duel
      config:
        enemyName: "Тень"
        enemySkill: 3
        enemyHealth: 2
        enemyDamage: 2
        playerDamage: 1
        skillCounter: skill
        hpCounter: hp
        success: end
        failure: end
  sandbox:
    id: sandbox
    title: "Песочница"
    text: "Здесь код плагина исполняется в отдельном Worker."
    activity:
      type: sandbox-counter
      sandbox:
        permissions: []
        manifest:
          id: sandbox-counter
          version: "1.0.0"
          apiVersion: "0.1"
          permissions: []
        source: |
          module.exports = {
            manifest: { id: "sandbox-counter", version: "1.0.0", apiVersion: "0.1", permissions: [] },
            createState() { return { count: 0 }; },
            reduce(state, event) {
              if (event.type === "step") {
                return { state: { count: state.count + 1 }, effects: [], status: "active" };
              }
              return { state, effects: [{ type: "goto", scene: "end" }], status: "completed" };
            },
            view(state) {
              return {
                title: "SANDBOX ACTIVITY",
                body: [
                  { type: "text", text: "count: " + state.count },
                  { type: "button", label: "+1", action: "step" },
                  { type: "button", label: "ЗАВЕРШИТЬ", action: "finish" }
                ]
              };
            }
          };
  cave:
    id: cave
    title: "Пещера"
    speaker: "Эхо"
    expression: "таинственно"
    text: "В темноте блестит вода. Можно попробовать поймать рыбу."
    activity:
      type: fishing
      config:
        attempts: 2
        chance: 0.6
        item: fish
        success: end
        failure: start
  end:
    id: end
    title: "Финал"
    speaker: "Страж"
    expression: "довольный"
    text: "Приключение окончено."
    ending: true
`;
