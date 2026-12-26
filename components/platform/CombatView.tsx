'use client';

import { useEffect, useRef, useState } from 'react';
import type { CoreCombatNode } from '@/lib/core';
import { DiceView } from './DiceView';
import { CombatStage } from './combat/CombatStage';
import { runCombatSequence } from '@/lib/core/combatSequence';
import { CORE_TIMING } from '@/lib/core/timing';
import { audio } from '@/lib/audio';
import { combatSoundRate } from '@/lib/combatTiming';

function assetUrl(base: string, path?: string): string | undefined {
  if (!path) return undefined;
  return /^(https?:|data:|\/)/.test(path) ? path : `${base}${path.replace(/^\//, '')}`;
}

export function CombatView({
  node,
  onAction,
  assetBase = '',
}: {
  node: CoreCombatNode;
  onAction: (action: string) => void;
  assetBase?: string;
}) {
  const hasVisual = Boolean(node.enemyAsset || node.playerWeapon);
  const logRef = useRef<HTMLDivElement>(null);
  const [shot, setShot] = useState(false);
  const [impact, setImpact] = useState(false);
  const [displayEnemyCount, setDisplayEnemyCount] = useState(node.enemy.count);
  const [displayEnemyHealth, setDisplayEnemyHealth] = useState(node.enemy.health);
  const [impactDone, setImpactDone] = useState(false);
  const [allyRollIndex, setAllyRollIndex] = useState<number | null>(null);
  const [allyShot, setAllyShot] = useState(false);
  const [allyLogsVisible, setAllyLogsVisible] = useState(false);
  const allyRolls = node.allyRolls ?? [];
  const sequenceRef = useRef<AbortController | null>(null);
  const [diceVisible, setDiceVisible] = useState(false);
  const [enemyDiceVisible, setEnemyDiceVisible] = useState(false);
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;
  const playedPlayerSound = useRef<string | null>(null);
  const playedEnemySound = useRef<string | null>(null);
  useEffect(() => {
    if (node.phase === 'rolling') {
      setDisplayEnemyCount(node.enemy.count);
      setDisplayEnemyHealth(node.enemy.health);
    }
  }, [node.phase, node.enemy.count, node.enemy.health]);

  useEffect(() => {
    if (impactDone && allyRolls.length === 0) {
      if (node.nextEnemyCount !== undefined) setDisplayEnemyCount(node.nextEnemyCount);
      if (node.nextEnemyHealth !== undefined) setDisplayEnemyHealth(node.nextEnemyHealth);
    }
  }, [impactDone, allyRolls.length, node.nextEnemyCount, node.nextEnemyHealth]);

  useEffect(() => {
    if (node.phase !== 'fight' && node.phase !== 'victory' && node.phase !== 'defeat') return;
    setDisplayEnemyCount(node.enemy.count);
    setDisplayEnemyHealth(node.enemy.health);
  }, [node.phase, node.enemy.count, node.enemy.health]);

  const weaponSoundKey = node.weapons.map((weapon) => weapon.sound ?? '').join('|');
  useEffect(() => {
    for (const weapon of node.weapons) {
      if (!weapon.sound) continue;
      const src = assetUrl(assetBase, `assets/sounds/weapons/${weapon.sound}`);
      if (src) void audio.preload(src);
    }
    if (node.enemySoundFile) {
      const src = assetUrl(assetBase, `assets/sounds/enemies/${node.enemySoundFile}`);
      if (src) void audio.preload(src);
    }
  }, [assetBase, weaponSoundKey, node.enemySoundFile]);

  useEffect(() => {
    const src = assetUrl(assetBase, node.playerSound?.src);
    if (src) void audio.preload(src);
  }, [assetBase, node.playerSound?.src]);

  useEffect(() => {
    if (!shot || !node.playerSound) return;
    if (playedPlayerSound.current === node.playerSound.id) return;
    playedPlayerSound.current = node.playerSound.id;
    const src = assetUrl(assetBase, node.playerSound.src);
    if (src) audio.sfx(src, 0.48, { rate: combatSoundRate() });
  }, [shot, node.playerSound?.id, assetBase]);

  useEffect(() => {
    if (node.phase !== 'enemy' || !node.enemySound) return;
    if (playedEnemySound.current === node.enemySound.id) return;
    playedEnemySound.current = node.enemySound.id;
    const src = assetUrl(assetBase, node.enemySound.src);
    if (src) audio.sfx(src, 0.55, { rate: combatSoundRate() });
  }, [node.phase, node.enemySound?.id, assetBase]);

  useEffect(() => {
    if (!node.autoAction) return;
    const controller = new AbortController();
    void runCombatSequence(
      [{ id: node.autoAction, delayMs: node.autoDelay ?? 600 }],
      { onStep: (step) => onActionRef.current(step.id) },
      controller.signal,
    );
    return () => controller.abort();
  }, [node.autoAction, node.autoDelay, node.id]);

  useEffect(() => {
    if (!node.lastRoll) return;
    setDiceVisible(true);
    setAllyRollIndex(null);
    setAllyShot(false);
    setAllyLogsVisible(false);
  }, [node.lastRoll]);

  useEffect(() => {
    if (!node.lastEnemyRoll) return;
    setEnemyDiceVisible(true);
  }, [node.lastEnemyRoll]);

  useEffect(() => () => sequenceRef.current?.abort(), []);

  useEffect(() => {
    // Строки союзника/суммы/брони появляются после скрытия кубика, поэтому
    // прокручиваем лог не только при изменении длины node.log, но и при
    // смене видимости этих строк.
    const frame = window.requestAnimationFrame(() => {
      const log = logRef.current;
      if (log) log.scrollTop = log.scrollHeight;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [
    node.log,
    node.lastRoll,
    node.lastEnemyRoll,
    diceVisible,
    enemyDiceVisible,
    allyLogsVisible,
    allyRollIndex,
  ]);
  useEffect(() => {
    for (const weapon of node.weapons) {
      if (!weapon.icon) continue;
      const image = new Image();
      image.src = assetUrl(assetBase, weapon.icon) ?? '';
    }
  }, [assetBase, node.weapons]);

  const selectedWeapon = node.weapons.find((weapon) => weapon.id === node.selectedWeaponId);
  // В loadout показываем именно выбранное оружие, а не последнее
  // использованное в предыдущем бою.
  const displayWeapon = node.phase === 'loadout'
    ? selectedWeapon?.title
    : node.playerWeapon ?? selectedWeapon?.title;
  const displayWeaponIcon = node.phase === 'loadout'
    ? selectedWeapon?.icon
    : node.weapons.find((weapon) => weapon.title === displayWeapon)?.icon ?? selectedWeapon?.icon;

  const allyLogPrefixes = (node.allies ?? []).map((ally) => `${ally.name}:`);
  const isAllyLog = (line: string) => allyLogPrefixes.some((prefix) => line.startsWith(prefix));

  const renderActions = () => {
    const actions = node.actions ?? [];
    if (!actions.length) return null;
    return (
      <div className="choices combat-choices">
        {actions.map((action) => (
          <button
            key={action.id}
            type="button"
            className={`choice${action.tone === 'primary' ? ' selected' : ''}${action.id === 'start' ? ' combat-start-choice' : ''}`}
            disabled={action.disabled}
            data-shortcut={action.shortcut}
            onClick={() => onAction(action.action ?? action.id)}
          >
            {action.icon && <img className="choice-weapon-icon" src={assetUrl(assetBase, action.icon)} alt="" draggable={false} loading="eager" decoding="async" />}
            {action.label}
          </button>
        ))}
      </div>
    );
  };

  return (
    <div className={`combat-panel${hasVisual ? ' combat-with-visual' : ''}${node.phase === 'defeat' ? ' is-defeat' : ''}${node.phase === 'victory' ? ' is-victory' : ''}`} role="region" aria-label={`Бой: ${node.enemy.name}`}>
      <div className={`combat-layout${hasVisual ? ' combat-layout-with-visual' : ''}`}>
        <div className="combat-main">
          <div className={`combat-status-line${node.stamina <= 0 ? ' low' : ''}`}>
            <span>РАУНД: {node.round}.</span>
            {node.threshold !== undefined && (
              <span>
                ПОРОГ - {node.threshold}
                {node.bonusDamage ? ` · ЭМИ +${node.bonusDamage}` : ''}.
              </span>
            )}
          </div>

          <div className="combat-log" aria-live="polite" ref={logRef}>
            {node.log.slice(-12).filter((line) =>
              !(diceVisible && /^ИГРОК:/.test(line))
              && !(enemyDiceVisible && /^(ОТВЕТ|ПРОТИВНИК):/.test(line))
              && !(!allyLogsVisible && (isAllyLog(line) || line.startsWith('СУММА:')))
            ).map((line, index, lines) => (
              <div key={`${line}-${index}`} className={index === lines.length - 1 ? 'combat-log-last' : ''}>
                &gt; {line}
              </div>
            ))}
            {node.lastRoll && (
              <DiceView actor="player" sound={assetUrl(assetBase, 'assets/sounds/effects/dice-roll.mp3')} faces={node.lastRoll.faces} total={node.lastRoll.total} label={node.lastRoll.label} formula={node.lastRoll.formula} hideAfterMs={CORE_TIMING.resultHold} onHidden={() => {
                  setDiceVisible(false);
                  sequenceRef.current?.abort();
                  const controller = new AbortController();
                  sequenceRef.current = controller;
                  void runCombatSequence(
                    [
                      { id: 'player-shot', delayMs: 0 },
                      { id: 'enemy-impact', delayMs: node.effectFrames?.length ? CORE_TIMING.effect : CORE_TIMING.shot },
                      { id: 'impact-end', delayMs: node.effectFrames?.length ? CORE_TIMING.effectImpact : CORE_TIMING.impact },
                    ],
                    {
                      onStep: (step) => {
                        if (step.id === 'player-shot') { setShot(true); setImpactDone(false); }
                        if (step.id === 'enemy-impact') {
                          setShot(false);
                          setImpact(true);
                        }
                        if (step.id === 'impact-end') {
                          setImpact(false);
                          setImpactDone(true);
                          if (node.playerEnemyCount !== undefined) setDisplayEnemyCount(node.playerEnemyCount);
                          if (node.playerEnemyHealth !== undefined) setDisplayEnemyHealth(node.playerEnemyHealth);
                          if (allyRolls.length > 0) setAllyRollIndex(0);
                        }
                      },
                    },
                    controller.signal,
                  );
                }} />
            )}
            {node.lastEnemyRoll && (
              <DiceView actor="enemy" sound={assetUrl(assetBase, 'assets/sounds/effects/dice-roll.mp3')} faces={node.lastEnemyRoll.faces} total={node.lastEnemyRoll.total} label={node.lastEnemyRoll.label} formula={node.lastEnemyRoll.formula} hideAfterMs={CORE_TIMING.resultHold} onHidden={() => setEnemyDiceVisible(false)} />
            )}
            {allyRollIndex !== null && allyRolls[allyRollIndex] && (
              <DiceView
                key={`ally-${allyRollIndex}-${node.round}`}
                actor="ally"
                sound={assetUrl(assetBase, 'assets/sounds/effects/dice-roll.mp3')}
                name={allyRolls[allyRollIndex].name}
                faces={allyRolls[allyRollIndex].faces}
                total={allyRolls[allyRollIndex].total}
                formula={allyRolls[allyRollIndex].formula}
                hideAfterMs={CORE_TIMING.resultHold}
                onHidden={() => {
                  const current = allyRollIndex;
                  setAllyLogsVisible(true);
                  setAllyShot(true);
                  setImpact(true);
                  const controller = new AbortController();
                  sequenceRef.current = controller;
                  void runCombatSequence(
                    [
                      { id: 'ally-shot', delayMs: 0 },
                      { id: 'ally-end', delayMs: CORE_TIMING.shot + CORE_TIMING.impact },
                    ],
                    {
                      onStep: (step) => {
                        if (step.id === 'ally-end') {
                          setAllyShot(false);
                          setImpact(false);
                          if (current + 1 < allyRolls.length) setAllyRollIndex(current + 1);
                          else {
                            setAllyRollIndex(null);
                            if (node.nextEnemyCount !== undefined) setDisplayEnemyCount(node.nextEnemyCount);
                            if (node.nextEnemyHealth !== undefined) setDisplayEnemyHealth(node.nextEnemyHealth);
                          }
                        }
                      },
                    },
                    controller.signal,
                  );
                }}
              />
            )}
          </div>

          {(node.phase === 'rolling' || node.phase === 'enemy' || node.phase === 'dying') && (
            <div className="combat-note">
              {node.phase === 'rolling'
                ? 'БРОСОК…'
                : node.phase === 'enemy'
                  ? node.effectLabel
                    ? `${node.effectLabel.toUpperCase()}…`
                    : `${node.enemy.name.toUpperCase()} АТАКУЕТ…`
                  : 'ПРОТИВНИК УНИЧТОЖЕН…'}
            </div>
          )}

          {node.phase === 'loadout' && (
            <>
              <div className="combat-note combat-loadout-note">
                <span>ВЫБЕРИТЕ ОРУЖИЕ</span>
              </div>
              {node.notes?.map((note) => (
                <div className="combat-restriction-note" key={note}>{note}</div>
              ))}
              {renderActions()}
            </>
          )}

          {node.phase === 'fight' && (
            <>
              <div className="combat-note">
                ОРУЖИЕ: {node.playerWeapon ?? 'КУЛАКИ'}
              </div>
              {renderActions()}
            </>
          )}

          {node.phase === 'victory' && (
            <>
              <div className="combat-note combat-victory-note">
                ПОБЕДА. ВЫНОСЛИВОСТЬ {node.stamina} / {node.maxStamina}.
              </div>
              {renderActions()}
            </>
          )}

          {node.phase === 'defeat' && (
            <>
              <div className="combat-note combat-defeat-note">
                ВЫ ПОГИБЛИ. ВЫНОСЛИВОСТЬ 0 — ПРИКЛЮЧЕНИЕ ОКОНЧЕНО.
              </div>
              {renderActions()}
            </>
          )}
        </div>

        {hasVisual && (
          <CombatStage
            phase={node.phase}
            enemy={node.enemy}
            assetBase={assetBase}
            enemyAsset={node.enemyAsset}
            effectFrames={node.effectFrames}
            effectLabel={node.effectLabel}
            prebattle={node.prebattle}
            weaponTitle={displayWeapon}
            weaponIcon={displayWeaponIcon}
            allies={node.allies?.map((ally, index) => ({ ...ally, active: allyShot && allyRollIndex === index }))}
            shotOverride={shot}
            enemyHitOverride={impact}
            enemyCountOverride={displayEnemyCount}
            enemyHealthOverride={displayEnemyHealth}
          />
        )}
      </div>
    </div>
  );
}
