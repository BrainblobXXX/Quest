export type { BattleScript } from './types';
import { commentaryCategoryForZone, formatCommentary, pickCommentator, type CommentaryCategory } from './commentator';
import type { BattleScript, DuelRoundResult } from './types';

function comment(category: CommentaryCategory, attacker: string, defender: string): string | null {
  const template = pickCommentator(category);
  return template ? `КОММЕНТАТОР: ${formatCommentary(template, attacker, defender)}` : null;
}

/** Хост строит один сценарий комментариев для обоих игроков. */
export function buildBattleScript(
  result: DuelRoundResult,
  hostName: string,
  guestName: string,
): BattleScript {
  const nameFor = (slot: 'host' | 'guest') => (slot === 'host' ? hostName : guestName);
  const first = result.firstPlayer ? nameFor(result.firstPlayer) : 'никто';
  const second = result.firstPlayer ? nameFor(result.firstPlayer === 'host' ? 'guest' : 'host') : 'никто';

  return {
    roundStart: comment('roundStart', first, second),
    attackComments: result.strikes.map((strike) => comment(
      commentaryCategoryForZone(strike.attackZone),
      nameFor(strike.attacker),
      nameFor(strike.defender),
    )),
    reactionComments: result.strikes.map((strike) => {
      const defenderHp = strike.hpAfter[strike.defender];
      const category: CommentaryCategory = defenderHp === 0
        ? 'knockout'
        : defenderHp === 1
          ? 'lowHp'
          : strike.damage > 0
            ? 'hit'
            : 'block';
      return comment(category, nameFor(strike.attacker), nameFor(strike.defender));
    }),
    finish: result.winner ? comment(
      result.winner === 'host' ? 'victory' : 'defeat',
      nameFor(result.winner),
      nameFor(result.winner === 'host' ? 'guest' : 'host'),
    ) : null,
  };
}
