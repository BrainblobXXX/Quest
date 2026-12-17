import fs from 'node:fs';
import YAML from 'yaml';
import { SELLER_JOKES, FISHERMAN_JOKES, DIRTY_JOKES } from '../lib/fishingJokes';

const gamePath = 'games/rybalka/game.yaml';
const storyPath = 'games/rybalka/story.yaml';

const game = YAML.parse(fs.readFileSync(gamePath, 'utf8')) as Record<string, any>;
const story = YAML.parse(fs.readFileSync(storyPath, 'utf8'), { maxAliasCount: 100000 }) as Record<string, any>;
const shop = story.scenes.shop;

game.initial ??= {};
game.initial.counters ??= {};
game.initial.counters.sellerAttitude = game.initial.counters.sellerAttitude ?? 0;

const hidden = new Set<string>(Array.isArray(story.hiddenCounters) ? story.hiddenCounters : []);
hidden.add('sellerAttitude');
hidden.add('shopGreetingVariant');
story.hiddenCounters = [...hidden];

const fishIds = ['crucian', 'carp', 'roach', 'pike', 'rudd'];
const fishCond = { any: fishIds.map((id) => ({ item: { id } })) };
const noFish = { not: fishCond };
const drunk = { counter: { id: 'intoxication', op: '>', value: 3 } };
const notDrunk = { not: drunk };
const tired = { counter: { id: 'fatigue', op: '>=', value: 5 } };
const notTired = { not: tired };
const badRelation = { counter: { id: 'sellerAttitude', op: '<', value: 0 } };
const goodRelation = { counter: { id: 'sellerAttitude', op: '>=', value: 0 } };

const greetingByState: Array<{ condition: Record<string, unknown>; text: string; variants?: string[] }> = [
  {
    condition: { all: [drunk, fishCond] },
    text: '— О, с уловом! И уже навеселе. Главное, чтобы рыба не уплыла вместе с тобой.',
    variants: [
      '— О, с уловом! И уже навеселе. Главное, чтобы рыба не уплыла вместе с тобой.',
      '— Смотрю, ты сегодня и рыбу поймал, и настроение. Только не урони садок.',
      '— Улов есть, а походка уже нет. Аккуратнее, рыбак.',
    ],
  },
  {
    condition: { all: [drunk, noFish] },
    text: '— Опять без рыбы, да ещё и пьяный? Так дело не пойдёт, рыбак.',
    variants: [
      '— Опять без рыбы, да ещё и пьяный? Так дело не пойдёт, рыбак.',
      '— Ха, что, «Удочки не берем, из автобуса не выходим»?',
      '— Гляжу, у настоящего рыбака клюет всегда: либо рыба, либо носом в салат.',
    ],
  },
  {
    condition: { all: [notDrunk, tired, fishCond] },
    text: '— С уловом, но на тебе лица нет. Присядь, рыбак, а то уронишь садок.',
    variants: [
      '— С уловом, но на тебе лица нет. Присядь, рыбак, а то уронишь садок.',
      '— Рыба есть, а сил уже нет? Оставь садок здесь, пусть отдохнёт.',
      '— С уловом тебя... и с таким лицом, будто это ты был на крючке.',
    ],
  },
  {
    condition: { all: [notDrunk, tired, noFish] },
    text: '— Ты совсем вымотан, а садок пуст. Может, отдохнёшь, прежде чем снова забрасывать?',
    variants: [
      '— Ты совсем вымотан, а садок пуст. Может, отдохнёшь, прежде чем снова забрасывать?',
      '— Весь день на ногах, а рыба так и не клюнула? Присядь, не мучай себя.',
      '— Без рыбы, зато с усталостью на весь улов. Отдохни, рыбак.',
    ],
  },
  {
    condition: { all: [notDrunk, notTired, fishCond] },
    text: '— С уловом! Вот это уже разговор. Показывай, что поймал.',
    variants: [
      '— С уловом! Вот это уже разговор. Показывай, что поймал.',
      '— О, уже с добычей! Показывай, чем река сегодня радовала.',
      '— С уловом! Теперь можно и о цене поговорить.',
    ],
  },
  {
    condition: { all: [notDrunk, notTired, noFish] },
    text: '— Сегодня без рыбы? Бывает. Зато живой и с деньгами — уже неплохо.',
    variants: [
      '— Сегодня без рыбы? Бывает. Зато живой и с деньгами — уже неплохо.',
      '— Без рыбы? Не беда. Главное, что сам вернулся.',
      '— Пустой садок — тоже результат. Есть что исправить.',
    ],
  },
];

const greetingLines: Array<Record<string, any>> = greetingByState.flatMap(({ condition, text, variants }) => {
  const texts = variants ?? [text];
  return texts.flatMap((variantText, variantIndex) => {
    const variantCondition = variants
      ? { counter: { id: 'shopGreetingVariant', op: '=', value: variantIndex + 1 } }
      : undefined;
    const stateCondition = variantCondition ? { all: [condition, variantCondition] } : condition;
    return [
      {
        actor: 'seller',
        emotion: 'mistrustfully',
        if: { all: [stateCondition, badRelation] },
        text: variantText,
        choices: null,
      },
      {
        actor: 'seller',
        emotion: 'idle',
        if: { all: [stateCondition, goodRelation] },
        text: variantText,
        choices: null,
      },
    ];
  });
});

const clamp = { min: -10, max: 10 };
/** Плохая реакция продавщицы обнуляет накопленную скидку; при отрицательном отношении ухудшает его. */
const badAttitudeEffects = [
  { type: 'add_counter', id: 'sellerAttitude', delta: -1, min: -10, max: 0, if: { counter: { id: 'sellerAttitude', op: '<=', value: 0 } } },
  { type: 'set_counter', id: 'sellerAttitude', value: 0, if: { counter: { id: 'sellerAttitude', op: '>', value: 0 } } },
];
const responseNormal = [
  '— Ха! Неплохо. За такое можно и скидку сделать.',
  '— Вот это шутка! Расскажешь ещё — угощу кофе.',
  '— Ну, рыбак, насмешил. Ладно, скидка твоя.',
];
const responseDirtyGood = [
  '— Ох, рыбак... игривое настроение. Но шутка хороша.',
  '— Ну ты и нахал. Но мне понравилось.',
  '— Смотрю, улов у тебя не только в садке.',
];
const responseDirtyBad = [
  '— Не по адресу шутишь. Ещё раз так — и без скидки.',
  '— Вот это уже лишнее. Следи за языком.',
  '— Шутки у тебя, как крючок без наживки: пусто и обидно.',
];

const jokeVariant = (text: string, delta: number, response: string[], responseEmotion: string) => ({
  text,
  response,
  responseActor: 'seller',
  responseEmotion,
  effects: delta < 0
    ? badAttitudeEffects
    : [{ type: 'add_counter', id: 'sellerAttitude', delta, ...clamp }],
});

const normalJokes = [...SELLER_JOKES, ...FISHERMAN_JOKES].map((text) => jokeVariant(text, 1, responseNormal, 'laugh'));
const dirtyJokes = DIRTY_JOKES.flatMap((text) => [
  jokeVariant(text, 1, responseDirtyGood, 'laugh'),
  jokeVariant(text, -1, responseDirtyBad, 'angry'),
]);

const complimentResponses = [
  '— Спасибо, рыбак. Приятно слышать.',
  '— О, комплимент от рыбака? Уже приятнее, чем улов.',
  '— Вот бы все покупатели были такими вежливыми.',
];
const rudeResponses = [
  '— Ну и грубиян. С тобой лучше не связываться.',
  '— Грубишь? Тогда и скидки не жди.',
  '— Язык как у ерша. Только колется, а толку нет.',
];

const complimentVariants = [
  {
    text: '— У вас сегодня отличная лавка и прекрасная компания.',
    response: complimentResponses,
    responseActor: 'seller',
    responseEmotion: 'smiling',
    effects: [{ type: 'add_counter', id: 'sellerAttitude', delta: 1, ...clamp }],
  },
  {
    text: '— С такой продавщицей даже дождливый день кажется уютным.',
    response: complimentResponses,
    responseActor: 'seller',
    responseEmotion: 'smiling',
    effects: [{ type: 'add_counter', id: 'sellerAttitude', delta: 1, ...clamp }],
  },
  {
    text: '— Рыба у вас свежая, а улыбка — ещё свежее.',
    response: complimentResponses,
    responseActor: 'seller',
    responseEmotion: 'laugh',
    effects: [{ type: 'add_counter', id: 'sellerAttitude', delta: 1, ...clamp }],
  },
];

const rudeVariants = [
  {
    text: '— Не ваше дело, что я поймал. Отойдите.',
    response: rudeResponses,
    responseActor: 'seller',
    responseEmotion: 'angry',
    effects: badAttitudeEffects,
  },
  {
    text: '— Меньше болтайте, больше взвешивайте.',
    response: rudeResponses,
    responseActor: 'seller',
    responseEmotion: 'angry',
    effects: badAttitudeEffects,
  },
  {
    text: '— Ваши советы оставьте для карасей.',
    response: rudeResponses,
    responseActor: 'seller',
    responseEmotion: 'angry',
    effects: badAttitudeEffects,
  },
];

const replies = [
  {
    id: 'reply-joke-normal',
    label: 'Рассказать анекдот',
    text: '— Расскажу анекдот.',
    if: { all: [{ counter: { id: 'intoxication', op: '<=', value: 3 } }, { counter: { id: 'fatigue', op: '<', value: 10 } }] },
    random: normalJokes,
  },
  {
    id: 'reply-joke-mixed',
    label: 'Рассказать анекдот',
    text: '— Расскажу анекдот.',
    if: {
      all: [
        { counter: { id: 'intoxication', op: '>', value: 3 } },
        { counter: { id: 'intoxication', op: '<', value: 5 } },
        { counter: { id: 'fatigue', op: '<', value: 10 } },
      ],
    },
    random: [...normalJokes, ...dirtyJokes],
  },
  {
    id: 'reply-joke-dirty',
    label: 'Рассказать анекдот',
    text: '— Расскажу анекдот.',
    if: { all: [{ counter: { id: 'intoxication', op: '>=', value: 5 } }, { counter: { id: 'fatigue', op: '<', value: 10 } }] },
    random: dirtyJokes,
  },
  {
    id: 'reply-compliment',
    label: 'Сделать комплимент',
    text: complimentVariants[0].text,
    if: { counter: { id: 'fatigue', op: '<', value: 5 } },
    random: complimentVariants,
  },
  {
    id: 'reply-rude',
    label: 'Нагрубить',
    text: rudeVariants[0].text,
    random: rudeVariants,
  },
];

for (const line of greetingLines) line.choices = replies;

shop.onEnter = [{ type: 'random_counter', id: 'shopGreetingVariant', min: 1, max: 3 }];
shop.dialogue = {
  background: 'assets/dialogue/backgrounds/fishing-shop.webp',
  cast: {
    seller: {
      name: 'ГАЛЯ',
      portraits: {
        neutral: 'assets/dialogue/seller/idle.webp',
        smiling: 'assets/dialogue/seller/smiling.webp',
        laugh: 'assets/dialogue/seller/laugh.webp',
        angry: 'assets/dialogue/seller/angry.webp',
        mad: 'assets/dialogue/seller/mad.webp',
        upset: 'assets/dialogue/seller/upset.webp',
        sad: 'assets/dialogue/seller/sad.webp',
        crying: 'assets/dialogue/seller/crying.webp',
        lonely_tear: 'assets/dialogue/seller/lonely_tear.webp',
        mistrustfully: 'assets/dialogue/seller/mistrustfully.webp',
        bewildered: 'assets/dialogue/seller/bewildered.webp',
      },
    },
  },
  lines: [
    ...greetingLines,
    { speaker: 'РАССКАЗ', text: 'Выберите, что взять с собой.' },
  ],
};

const buyItems = [
  { id: 'buy-worm', item: 'worm', name: 'Червь', base: 2 },
  { id: 'buy-moth', item: 'moth', name: 'Мотыль', base: 15 },
  { id: 'buy-beer', item: 'beer', name: 'Пиво', base: 30 },
  { id: 'buy-lunch', item: 'lunch', name: 'Сытный обед', base: 80 },
  { id: 'buy-coffee', item: 'coffee', name: 'Чашка крепкого кофе', base: 40 },
  { id: 'buy-net', item: 'net', name: 'Подсака', base: 100 },
];
const sellItems = [
  { id: 'sell-crucian', item: 'crucian', name: 'карася', base: 130 },
  { id: 'sell-carp', item: 'carp', name: 'карпа', base: 250 },
  { id: 'sell-roach', item: 'roach', name: 'плотву', base: 90 },
  { id: 'sell-pike', item: 'pike', name: 'щуку', base: 200 },
  { id: 'sell-rudd', item: 'rudd', name: 'краснопёрку', base: 110 },
];
const buyPriceFor = (base: number, attitude: number) => Math.max(1, Math.round(base * (1 - attitude * 0.05)));
const sellPriceFor = (base: number, attitude: number) => Math.max(1, Math.round(base * (1 + attitude * 0.05)));
const buyPriceNote = (attitude: number) => attitude === 0
  ? ''
  : ` · ${attitude > 0 ? 'скидка' : 'наценка'} ${Math.abs(attitude * 5)}%`;
const sellPriceNote = (attitude: number) => attitude === 0
  ? ''
  : ` · ${attitude > 0 ? 'надбавка' : 'снижение'} ${Math.abs(attitude * 5)}%`;
const attitudeCondition = (attitude: number) => ({ counter: { id: 'sellerAttitude', op: '=', value: attitude } });

const tradeChoices: Record<string, any>[] = [];
for (let attitude = -10; attitude <= 10; attitude += 1) {
  const suffix = attitude === 0 ? '' : `-a${attitude}`;
  for (const buy of buyItems) {
    const price = buyPriceFor(buy.base, attitude);
    tradeChoices.push({
      id: `${buy.id}${suffix}`,
      label: `${buy.name} — ${price} ₽${buyPriceNote(attitude)}`,
      to: 'shop',
      if: {
        all: [
          attitudeCondition(attitude),
          { counter: { id: 'money', op: '>=', value: price } },
          ...(buy.item === 'net' ? [{ item: { id: 'net', min: 0 } }] : []),
        ],
      },
      effects: [
        { type: 'add_counter', id: 'money', delta: -price },
        { type: 'add_item', id: buy.item, count: 1 },
        ...(buy.item === 'net' ? [{ type: 'set_counter', id: 'netDurability', value: 3 }] : []),
      ],
    });
  }
  for (const sell of sellItems) {
    const price = sellPriceFor(sell.base, attitude);
    tradeChoices.push({
      id: `${sell.id}${suffix}`,
      label: `Продать ${sell.name} — ${price} ₽${sellPriceNote(attitude)}`,
      to: 'shop',
      if: { all: [attitudeCondition(attitude), { item: { id: sell.item } }] },
      effects: [
        { type: 'add_item', id: sell.item, count: -1 },
        { type: 'add_counter', id: 'money', delta: price },
      ],
    });
  }
}
shop.choices = [
  ...tradeChoices,
  { id: 'to-river', label: 'На рыбалку', to: 'river', effects: [{ type: 'add_counter', id: 'fishingTime', delta: 15 }] },
];

fs.writeFileSync(gamePath, YAML.stringify(game, { lineWidth: 0 }), 'utf8');
fs.writeFileSync(storyPath, YAML.stringify(story, { lineWidth: 0 }), 'utf8');
console.log('rybalka shop dialogue rebuilt');
