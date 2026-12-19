'use client';

import { useEffect, useState } from 'react';

const ITEMS = ['sound', 'soundVolume', 'music', 'musicVolume', 'textScale', 'buttonScale', 'crt'] as const;

export default function Settings({
  sound,
  music,
  soundVolume,
  musicVolume,
  crt,
  textScale,
  buttonScale,
  onToggleSound,
  onToggleMusic,
  onSoundVolume,
  onMusicVolume,
  onToggleCrt,
  onTextScale,
  onButtonScale,
  onClose,
}: {
  sound: boolean;
  music: boolean;
  soundVolume: number;
  musicVolume: number;
  crt: boolean;
  textScale: number;
  buttonScale: number;
  onToggleSound: () => void;
  onToggleMusic: () => void;
  onSoundVolume: (value: number) => void;
  onMusicVolume: (value: number) => void;
  onToggleCrt: () => void;
  onTextScale: (value: number) => void;
  onButtonScale: (value: number) => void;
  onClose?: () => void;
}) {
  const [focus, setFocus] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'Escape' && onClose) {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur();
        const step = e.key === 'ArrowDown' ? 1 : -1;
        setFocus((prev) => {
          const current = prev ? ITEMS.indexOf(prev as (typeof ITEMS)[number]) : -1;
          if (current < 0) return ITEMS[step === 1 ? 0 : ITEMS.length - 1];
          return ITEMS[(current + step + ITEMS.length) % ITEMS.length];
        });
        return;
      }

      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (!focus || !['soundVolume', 'musicVolume', 'textScale', 'buttonScale'].includes(focus)) return;
        e.preventDefault();
        const step = e.key === 'ArrowRight' ? 0.05 : -0.05;
        const round = (value: number) => Math.round(value * 100) / 100;
        if (focus === 'soundVolume') onSoundVolume(Math.min(1, Math.max(0, round(soundVolume + step))));
        else if (focus === 'musicVolume') onMusicVolume(Math.min(1, Math.max(0, round(musicVolume + step))));
        else if (focus === 'textScale') onTextScale(Math.min(1.2, Math.max(0.8, round(textScale + step))));
        else onButtonScale(Math.min(1.2, Math.max(0.8, round(buttonScale + step))));
        return;
      }

      if (e.key === 'Enter' && focus) {
        e.preventDefault();
        if (focus === 'sound') onToggleSound();
        else if (focus === 'music') onToggleMusic();
        else if (focus === 'crt') onToggleCrt();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focus, soundVolume, musicVolume, textScale, buttonScale, onSoundVolume, onMusicVolume, onTextScale, onButtonScale, onToggleSound, onToggleMusic, onToggleCrt, onClose]);

  useEffect(() => {
    if (!focus) return;
    document
      .querySelector(`[data-menu-key="${CSS.escape(focus)}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [focus]);

  const focusClass = (key: string) => (focus === key ? ' menu-focused' : '');

  return (
    <div>
      {onClose && <button type="button" className="list-item settings-close" onClick={onClose}>← НАЗАД В ИГРУ</button>}
      <h1 className="screen-heading">=== НАСТРОЙКИ ===</h1>
      <div className="screen-note">ЗВУК, МУЗЫКА, ШРИФТ, КНОПКИ И ЭЛТ ДЛЯ ВСЕХ ИГР</div>

      <div className="settings-panel">
        <div className="settings-block">
          <button
            className={`list-item${focusClass('sound')}`}
            data-menu-key="sound"
            onClick={onToggleSound}
            aria-pressed={sound}
          >
            ЗВУК: {sound ? 'ВКЛ' : 'ВЫКЛ'}
          </button>
          <div className="volume-row">
            <input
              className={`volume${focusClass('soundVolume')}`}
              data-menu-key="soundVolume"
              type="range"
              min={0}
              max={100}
              value={Math.round(soundVolume * 100)}
              onChange={(e) => onSoundVolume(Number(e.target.value) / 100)}
              aria-label="Громкость звука"
            />
            <span className="volume-value">{Math.round(soundVolume * 100)}%</span>
          </div>
          <div className="settings-note">щелчки и писк</div>
        </div>

        <div className="settings-block">
          <button
            className={`list-item${focusClass('music')}`}
            data-menu-key="music"
            onClick={onToggleMusic}
            aria-pressed={music}
          >
            МУЗЫКА: {music ? 'ВКЛ' : 'ВЫКЛ'}
          </button>
          <div className="volume-row">
            <input
              className={`volume${focusClass('musicVolume')}`}
              data-menu-key="musicVolume"
              type="range"
              min={0}
              max={100}
              value={Math.round(musicVolume * 100)}
              onChange={(e) => onMusicVolume(Number(e.target.value) / 100)}
              aria-label="Громкость музыки"
            />
            <span className="volume-value">{Math.round(musicVolume * 100)}%</span>
          </div>
          <div className="settings-note">треки сцен, отдельно от эффектов</div>
        </div>

        <div className="settings-block">
          <div className="settings-slider-head">РАЗМЕР ШРИФТА: {Math.round(textScale * 100)}%</div>
          <div className="volume-row">
            <input
              className={`volume${focusClass('textScale')}`}
              data-menu-key="textScale"
              type="range"
              min={80}
              max={120}
              step={5}
              value={Math.round(textScale * 100)}
              onChange={(e) => onTextScale(Number(e.target.value) / 100)}
              aria-label="Размер шрифта в текстах"
            />
            <span className="volume-value">{Math.round(textScale * 100)}%</span>
          </div>
          <div className="settings-note">диалоги, история, логи битв и библиотека</div>
        </div>

        <div className="settings-block">
          <div className="settings-slider-head">РАЗМЕР КНОПОК: {Math.round(buttonScale * 100)}%</div>
          <div className="volume-row">
            <input
              className={`volume${focusClass('buttonScale')}`}
              data-menu-key="buttonScale"
              type="range"
              min={80}
              max={120}
              step={5}
              value={Math.round(buttonScale * 100)}
              onChange={(e) => onButtonScale(Number(e.target.value) / 100)}
              aria-label="Размер кнопок интерфейса"
            />
            <span className="volume-value">{Math.round(buttonScale * 100)}%</span>
          </div>
          <div className="settings-note">кнопки управления и выбора</div>
        </div>

        <div className="settings-block">
          <button
            className={`list-item${focusClass('crt')}`}
            data-menu-key="crt"
            onClick={onToggleCrt}
            aria-pressed={crt}
          >
            ЭЛТ-ЭФФЕКТ: {crt ? 'ВКЛ' : 'ВЫКЛ'}
          </button>
          <div className="settings-note">гул ЭЛТ-монитора</div>
        </div>
      </div>

      <div className="hint">
        МЕНЮ — ↑↓ И ENTER · ←→ — ЗНАЧЕНИЕ · {onClose ? 'ESC — НАЗАД' : 'ESC — В БИБЛИОТЕКУ'} · PRESS ANY KEY — ПРОПУСК ЗАГРУЗКИ
      </div>
    </div>
  );
}
