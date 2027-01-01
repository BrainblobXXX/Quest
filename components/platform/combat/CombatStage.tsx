'use client';

import type { CombatStageProps } from './types';
import { CORE_TIMING } from '@/lib/core/timing';
import { SpriteView } from '../SpriteView';
import { useCombatAnimation } from '../useCombatAnimation';
import { WeaponIcon } from '@/components/screens/WeaponIcon';

function assetUrl(base: string, path?: string): string | undefined {
  if (!path) return undefined;
  return /^(https?:|data:|\/)/.test(path) ? path : `${base}${path.replace(/^\//, '')}`;
}

/** Визуальная арена боя: игрок, оружие, противник, кадры и hit-состояния. */
export function CombatStage({
  phase,
  enemy,
  assetBase = '',
  enemyAsset,
  effectFrames,
  effectLabel: _effectLabel,
  prebattle = false,
  weaponTitle,
  weaponIcon,
  allies = [],
  legacy,
  shotOverride,
  enemyHitOverride,
  enemyCountOverride,
  enemyHealthOverride,
}: CombatStageProps) {
  const animated = useCombatAnimation(phase, `${enemy.name}:${phase}`);
  const shot = shotOverride ?? animated.shot;
  const enemyHit = enemyHitOverride ?? animated.enemyHit;
  const enemyCount = enemyCountOverride ?? enemy.count;
  const enemyHealth = enemyHealthOverride ?? enemy.health;
  const spriteState = phase === 'victory' || phase === 'dying'
    ? 'death'
    : phase === 'enemy' && !effectFrames?.length
      ? 'attack'
      : 'passive';

  if (legacy) {
    return (
      <aside className={`combat-visual${phase === 'loadout' ? ' is-loadout' : ''}${legacy.boss ? ' combat-boss' : ''}`} aria-label={`Игрок против ${enemy.name}, осталось ${enemyCount}`}>
        <div className={`combat-visual-block combat-player-block${(legacy.allies?.length ?? 0) > 0 ? ' has-ally' : ''}`}>
          <div className="combat-player-line">
            {legacy.allies?.map((ally) => (
              <div key={ally.id} className={`combat-fighter combat-ally${ally.active ? ' is-shooting' : ''}`}>
                <div className="combat-fighter-label">{ally.name.toUpperCase()}</div>
                <div className="combat-fighter-stage">
                  <div className={`combat-weapon${ally.active ? ' is-shooting' : ''}`}>
                    <WeaponIcon weaponId={String(ally.weapon ?? 'fists')} weaponImages={legacy.weaponImages} assetBase={assetBase} className="combat-ally-icon" />
                    <div className="weapon-damage">{ally.damage}</div>
                  </div>
                </div>
              </div>
            ))}
            <div className="combat-fighter combat-player-fighter">
              <div className="combat-fighter-label">ИГРОК</div>
              <div className="combat-fighter-stage">
                {legacy.prebattlePlayerSlot ?? (
                  <div className={`combat-weapon${legacy.playerShooting ? ' is-shooting' : ''}`}>
                    <WeaponIcon weaponId={legacy.weaponId} weaponImages={legacy.weaponImages} assetBase={assetBase} />
                    <span className="weapon-muzzle" aria-hidden="true" />
                    <div className="weapon-damage">{legacy.weaponDamage}</div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
        <div className="combat-vs" aria-hidden="true">VS</div>
        <div className={`combat-visual-block combat-enemy-block${enemyHit ? ' is-hit' : ''}${phase === 'enemy' ? ' is-attacking' : ''}${legacy.boss ? ' is-boss' : ''}`}>
          <div className="combat-fighter combat-enemy-fighter">
            <div className="combat-fighter-label">{enemy.name.toUpperCase()}</div>
            <div className="combat-fighter-stage">
              <div className={`zombie-figure ${legacy.enemyVisual}${legacy.boss ? ' is-boss' : ''}`} role="img" aria-label={`${enemy.name}, осталось ${enemyCount}`}>
                {legacy.enemyVisual !== 'dead' && legacy.enemyFrameSrc ? (
                  <img src={legacy.enemyFrameSrc} alt="" draggable={false} loading="eager" decoding="async" />
                ) : null}
              </div>
            </div>
            <div className="zombie-badges">
              {enemy.count > 1 && (
                <span className={`zombie-count${legacy.countPulse ? ' plate-hit' : ''}`} aria-label={`Количество: ${enemy.count}`}>
                  × {enemy.count}
                </span>
              )}
              {(legacy.enemyHealth ?? 0) > 0 && (
                <span className={`zombie-health${legacy.healthPulse ? ' plate-hit' : ''}`} aria-label={`Жизни одной особи: ${legacy.enemyHealth}`}>
                  ♥ {legacy.enemyHealth}
                </span>
              )}
              {(legacy.enemyArmor ?? 0) > 0 && (
                <span className="zombie-armor" aria-label={`Броня: ${legacy.enemyArmor}`}>БР {legacy.enemyArmor}</span>
              )}
            </div>
          </div>
        </div>
      </aside>
    );
  }

  return (
    <aside className={`combat-visual${enemy.boss ? ' combat-boss' : ''}${prebattle ? ' combat-visual-prebattle' : ''}`} aria-label={prebattle ? `${enemy.name}, осталось ${enemy.count}` : `Игрок против ${enemy.name}, осталось ${enemy.count}`}>
      {(!prebattle || effectFrames?.length) && (
      <div className={`combat-visual-block combat-player-block${shot ? ' is-shooting' : ''}${phase === 'defeat' ? ' is-defeated' : ''}${allies.length ? ' has-ally' : ''}`}>
        <div className="combat-player-line">
          {allies.map((ally, index) => (
            <div className={`combat-fighter combat-ally${ally.active ? ' is-shooting' : ''}`} key={ally.id ?? `${ally.name}-${index}`}>
              <div className="combat-fighter-label">{ally.name.toUpperCase()}</div>
              <div className="combat-fighter-stage">
                <div className={`combat-weapon${ally.active ? ' is-shooting' : ''}`}>
                  {ally.weaponIcon ? (
                    <img className="combat-ally-icon weapon-icon-image" src={assetUrl(assetBase, ally.weaponIcon)} alt="" draggable={false} loading="eager" decoding="async" />
                  ) : (
                    <div className="combat-ally-icon" aria-hidden="true">★</div>
                  )}
                  <div className="weapon-damage">{ally.damage}</div>
                </div>
              </div>
            </div>
          ))}
          <div className="combat-fighter combat-player-fighter">
            {!prebattle && <div className="combat-fighter-label">ИГРОК</div>}
            <div className="combat-fighter-stage">
              {effectFrames?.length ? (
                <div className={`combat-weapon combat-prebattle-effect${phase === 'enemy' ? ' is-shooting' : ''}`}>
                  <SpriteView frames={effectFrames} loop={false} animate={phase === 'enemy' || shot} fps={4} assetBase={assetBase} />
                </div>
              ) : weaponTitle ? (
                <div className={`combat-weapon${shot ? ' is-shooting' : ''}`}>
                  {weaponIcon ? (
                    <>
                      <img className="weapon-icon-image" src={assetUrl(assetBase, weaponIcon)} alt="" draggable={false} loading="eager" decoding="async" />
                      <span className="weapon-muzzle" aria-hidden="true" />
                    </>
                  ) : (
                    <span className="combat-weapon-text">{weaponTitle}</span>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
      )}
      {!prebattle && <div className="combat-vs" aria-hidden="true">VS</div>}
      <div className={`combat-visual-block combat-enemy-block${enemyHit ? ' is-hit' : ''}${phase === 'enemy' && !effectFrames?.length ? ' is-attacking' : ''}${phase === 'victory' || phase === 'dying' ? ' is-dead' : ''}${enemy.boss ? ' is-boss' : ''}`}>
        <div className="combat-fighter combat-enemy-fighter">
          <div className="combat-fighter-label">{enemy.name.toUpperCase()}</div>
          <div className="combat-fighter-stage">
            <div className={`zombie-figure ${spriteState}${enemy.boss ? ' is-boss' : ''}`} role="img" aria-label={`${enemy.name}, осталось ${enemy.count}`}>
              {enemyAsset ? (
                <SpriteView asset={enemyAsset} state={spriteState} fps={spriteState === 'passive' ? 3.5 : 7} assetBase={assetBase} loop={spriteState !== 'attack' && phase !== 'victory' && phase !== 'dying'} durationMs={spriteState === 'attack' ? CORE_TIMING.attack : undefined} />
              ) : null}
            </div>
          </div>
          <div className="zombie-badges">
            {enemyCount > 1 && <span className="zombie-count">× {enemyCount}</span>}
            {(enemyHealth ?? 0) > 0 && <span className="zombie-health">♥ {enemyHealth}</span>}
            {(enemy.armor ?? 0) > 0 && phase !== 'victory' && phase !== 'dying' && <span className="zombie-armor">БР {enemy.armor}</span>}
          </div>
        </div>
      </div>
    </aside>
  );
}
