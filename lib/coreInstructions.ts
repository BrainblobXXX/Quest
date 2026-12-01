import type { CoreStory } from './core';

export type CoreInstruction = { title: string; text: string };

/** Короткая инструкция для нового формата книги. */
export function instructionForCore(story: CoreStory): CoreInstruction {
  const activities = Object.values(story.scenes)
    .map((scene) => scene.activity?.type)
    .filter((id): id is string => Boolean(id));
  const hasCombat = activities.includes('zombie-combat');
  const hasRolls = Object.values(story.scenes).some((scene) => Boolean(scene.roll));
  const hasItems = Object.keys(story.items ?? {}).length > 0;
  const initialRolls = Object.values(story.stats ?? {}).filter((stat) => Boolean(stat.roll));
  const lines = [
    'ЭТО КНИГА-ИГРА',
    '',
    'Вы читаете историю и сами решаете, что сделает герой. В конце сцены появляются варианты действий; выберите тот, который считаете правильным.',
    '',
    'КАК ЧИТАТЬ',
    '• Нажимайте варианты мышью или цифрами 1–9.',
    '• Сохранение происходит автоматически после каждого шага.',
    '• Стрелка «назад» в шапке возвращает к предыдущей сцене, если это разрешено книгой.',
    '• Если в тексте есть отсылка [А], [Б] или [В], по ней можно нажать.',
    ...(hasItems ? ['• Кнопка с рюкзаком в правом верхнем углу открывает инвентарь.'] : []),
    ...(initialRolls.length ? ['• В начале книги бросаются кубики, чтобы определить стартовые характеристики.'] : []),
    ...(hasRolls ? ['• Иногда книга требует броска кубиков; результат влияет на развитие истории.'] : []),
    ...(hasCombat ? ['• В бою сначала выберите оружие, затем действуйте кнопками A, B, C.'] : []),
    '',
    'У книги несколько концовок. Ошибочный выбор может привести к поражению, но историю всегда можно начать заново.',
  ];
  return { title: 'Как читать книгу-игру', text: lines.join('\n') };
}
