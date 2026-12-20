'use client';

import type { ReactNode } from 'react';
import { PanelButton } from './PanelButton';

export type ScreenName = 'boot' | 'loading' | 'library' | 'game' | 'duel' | 'zombie' | 'rybalka' | 'settings' | 'error';

export default function Monoblock({
  screen,
  settingsActive = false,
  gameAvailable,
  powerAvailable,
  children,
  onLibrary,
  onGame,
  onSettings,
  onPower,
}: {
  screen: ScreenName;
  settingsActive?: boolean;
  gameAvailable: boolean;
  powerAvailable: boolean;
  children: ReactNode;
  onLibrary: () => void;
  onGame: () => void;
  onSettings: () => void;
  onPower: () => void;
}) {
  return (
    <div className="device crt-on">
      <div className="screen">
        <div className="screen-content">{children}</div>

        <div className="control-panel">
          <div className="control-brand" aria-hidden="true">
            <span className="control-led" />
            <span>QUEST-166</span>
          </div>

          <div className="case-nav" role="navigation" aria-label="Разделы Quest-166">
            <PanelButton
              label="Игра"
              latched={screen === 'game'}
              disabled={!gameAvailable}
              onClick={onGame}
            />
            <PanelButton label="Библиотека" latched={screen === 'library'} onClick={onLibrary} />
            <PanelButton label="Настройки" latched={screen === 'settings' || settingsActive} onClick={onSettings} />
          </div>

          <div className={`control-power${powerAvailable ? '' : ' power-off'}`}>
            <button
              type="button"
              className="power-btn"
              onClick={onPower}
              disabled={!powerAvailable}
              aria-label={powerAvailable ? 'Перезапустить игру' : 'POWER: доступна только в игре'}
              title={powerAvailable ? 'Перезапустить игру' : 'Доступна только в игре'}
            >
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
                <path d="M12 2.8v9.4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                <path d="M6.4 6.6a8.2 8.2 0 1 0 11.2 0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
            </button>
            <span className="power-label">POWER</span>
          </div>
        </div>
      </div>
    </div>
  );
}
