'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PanelButton } from './PanelButton';

export type ScreenName = 'boot' | 'loading' | 'library' | 'game' | 'duel' | 'zombie' | 'rybalka' | 'settings' | 'error';

function isBookScreen(screen: ScreenName): boolean {
  return screen === 'game' || screen === 'duel' || screen === 'zombie' || screen === 'rybalka';
}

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
  const [collapsed, setCollapsed] = useState(false);
  const [hidden, setHidden] = useState(false);
  const previousScreen = useRef<ScreenName>(screen);

  useEffect(() => {
    const openedBook = isBookScreen(screen) && !isBookScreen(previousScreen.current);
    if (openedBook) {
      setCollapsed(true);
      setHidden(false);
    }
    if (!isBookScreen(screen)) {
      setCollapsed(false);
      setHidden(false);
    }
    previousScreen.current = screen;
  }, [screen]);

  return (
    <div className="device crt-on">
      <div className="screen">
        <div className="screen-content">{children}</div>

        {!hidden && (
        <div
          className={`control-panel${collapsed ? ' is-collapsed' : ''}`}
          onClick={collapsed ? () => setCollapsed(false) : undefined}
        >
          <div className="control-brand" aria-hidden="true">
            <span className="control-led" />
            <span>QUEST-166</span>
          </div>

          <div className="case-nav" id="control-panel-nav" role="navigation" aria-label="Разделы Quest-166">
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

          <button
            type="button"
            className="control-toggle"
            onClick={(event) => {
              event.stopPropagation();
              if (collapsed) setCollapsed(false);
              else setHidden(true);
            }}
            aria-expanded={!collapsed}
            aria-controls="control-panel-nav"
            aria-label={collapsed ? 'Открыть нижнее меню' : 'Скрыть нижнее меню'}
            title={collapsed ? 'Открыть нижнее меню' : 'Скрыть нижнее меню'}
          >
            <span className="control-toggle-arrow" aria-hidden="true">{collapsed ? '▲' : '▼'}</span>
          </button>
        </div>
        )}
        {hidden && (
          <button
            type="button"
            className="control-toggle menu-restore"
            onClick={() => {
              setHidden(false);
              setCollapsed(false);
            }}
            aria-label="Открыть нижнее меню"
            title="Открыть нижнее меню"
          >
            <span className="control-toggle-arrow" aria-hidden="true">▲</span>
          </button>
        )}
      </div>
    </div>
  );
}
