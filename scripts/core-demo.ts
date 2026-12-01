import { createSession, dispatch, choices } from '../lib/core';
import type { CoreStory } from '../lib/core';

const story: CoreStory = {
  format: 'story/1',
  id: 'demo',
  title: 'Core Demo',
  start: 'start',
  initial: {
    playerName: 'Странник',
    counters: { courage: 3, hp: 10 },
    items: { lantern: 1 },
  },
  scenes: {
    start: {
      id: 'start',
      title: 'Пещера',
      text: 'Вы стоите у входа в пещеру.',
      choices: [
        {
          id: 'enter',
          label: 'Войти',
          to: 'cave',
          effects: [
            { type: 'add_counter', id: 'courage', delta: 1 },
            { type: 'log', text: 'Вы вошли в пещеру.' },
          ],
        },
        { id: 'leave', label: 'Уйти', to: 'end' },
      ],
    },
    cave: {
      id: 'cave',
      title: 'Внутри',
      text: 'В темноте что-то блестит.',
      choices: [
        {
          id: 'take',
          label: 'Взять предмет',
          to: 'end',
          if: { item: { id: 'lantern' } },
          effects: [
            { type: 'add_item', id: 'treasure', count: 1 },
            { type: 'add_clue', id: 'shiny_thing' },
          ],
        },
      ],
    },
    end: { id: 'end', title: 'Финал', text: 'Приключение окончено.', ending: true },
  },
};

let session = createSession(story, 1);
console.log(`[${session.state.scene}] ${session.state.player.name}`);
console.log(choices(session).map((choice) => `${choice.id}: ${choice.label}`).join('\n'));

session = dispatch(session, { type: 'choose', choiceId: 'enter' });
console.log(`[${session.state.scene}] courage=${session.state.player.counters.courage}`);
console.log(choices(session).map((choice) => `${choice.id}: ${choice.label}`).join('\n'));

session = dispatch(session, { type: 'choose', choiceId: 'take' });
session = dispatch(session, { type: 'advance' });
console.log(`status=${session.state.status} clues=${session.state.clues.join(',')} items=${Object.keys(session.state.player.items).join(',')}`);
