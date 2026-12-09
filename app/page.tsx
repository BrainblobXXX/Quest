'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Monoblock, { type ScreenName } from '@/components/Monoblock';
import Boot from '@/components/screens/Boot';
import Loading from '@/components/screens/Loading';
import Library from '@/components/screens/Library';
import Settings from '@/components/screens/Settings';
import GameScreen from '@/components/screens/GameScreen';
import CoreGameScreen from '@/components/screens/CoreGameScreen';
import CoreBattleScreen from '@/components/screens/CoreBattleScreen';
import CoverPage from '@/components/screens/CoverPage';
import InitialRoll from '@/components/screens/InitialRoll';
import ErrorScreen from '@/components/screens/ErrorScreen';
import { audio } from '@/lib/audio';
import { tracksForVisited } from '@/lib/music';
import { loadGame, loadIndex, type LoadProgress } from '@/lib/games';
import { loadCoreGame, type LoadedCoreGame } from '@/lib/games-core';
import { PackageError } from '@/lib/parse';
import { newState } from '@/lib/engine';
import { clearPreloadCache } from '@/lib/preload';
import { preloadCoreFirstScene } from '@/lib/corePreload';
import { applyAction } from '@/lib/actions';
import { migrateState } from '@/lib/migrations';
import { clearSave, loadSave, saveState, loadSettings, saveSettings } from '@/lib/storage';
import { clearCoreSession } from '@/lib/coreStorage';
import type { Choice, Game, GameIndexEntry, GameState, ParseProblem } from '@/lib/types';

/** статус со стартовым броском (ZombieBlood: Выносливость 2d6+20) */
function initialRollStat(game: Game): string | null {
  for (const [id, def] of Object.entries(game.stats ?? {})) {
    if (def.roll) return id;
  }
  return null;
}

/** минимум, сколько видна загрузка: иначе на быстром диске она мелькает одним кадром */
const MIN_LOADING_MS = 1000;
/** пауза на строке «READY», чтобы лог успел дочитаться */
const READY_HOLD_MS = 420;
/** перезапуск книги: этапы BOOK LOADER без повторного чтения пакета */
const RESTART_STAGES = ['mount', 'manifest', 'story', 'items', 'parse'] as const;
const RESTART_STAGE_MS = 150;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

type LoadingBook = {
  id: string;
  title: string;
  progress: LoadProgress;
  scenes?: number;
};

export default function Page() {
  const [screen, setScreen] = useState<ScreenName>('boot');
  const [settingsOverlay, setSettingsOverlay] = useState(false);
  const [games, setGames] = useState<GameIndexEntry[]>([]);
  const [saves, setSaves] = useState<Record<string, string | undefined>>({});
  const [sourceAt, setSourceAt] = useState<string | null>(null);
  const [problems, setProblems] = useState<ParseProblem[]>([]);
  const [game, setGame] = useState<Game | null>(null);
  const [state, setState] = useState<GameState | null>(null);
  const [battleCore, setBattleCore] = useState<LoadedCoreGame | null>(null);
  const [coreGame, setCoreGame] = useState<LoadedCoreGame | null>(null);
  const [coreRestartToken, setCoreRestartToken] = useState(0);
  const [battleRestartToken, setBattleRestartToken] = useState(0);
  const [loading, setLoading] = useState<LoadingBook | null>(null);
  const [sound, setSound] = useState(true);
  const [music, setMusic] = useState(true);
  const [soundVolume, setSoundVolume] = useState(1);
  const [musicVolume, setMusicVolume] = useState(0.7);
  const [crt, setCrt] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [initialRoll, setInitialRoll] = useState<string | null>(null);
  const [coverOpen, setCoverOpen] = useState(false);
  const audioStarted = useRef(false);
  const refreshSavesRef = useRef<() => void>(() => {});
  const cancelLoadingRef = useRef<() => void>(() => {});
  /** номер текущей загрузки: устаревший ответ не должен перебить новый экран */
  const loadToken = useRef(0);

  const refreshLibrary = useCallback(async () => {
    try {
      const list = await loadIndex();
      setGames(list);
      const map: Record<string, string | undefined> = {};
      for (const g of list) map[g.id] = loadSave(g.id)?.scene;
      setSaves(map);
      const stamps = list.map((g) => g.updatedAt ?? '').sort();
      setSourceAt(stamps.at(-1) || null);
    } catch (e: unknown) {
      setError(String(e instanceof Error ? e.message : e));
      setScreen('error');
    }
  }, []);

  useEffect(() => {
    const settings = loadSettings();
    setSound(settings.sound);
    setMusic(settings.music);
    setSoundVolume(settings.soundVolume);
    setMusicVolume(settings.musicVolume);
    setCrt(settings.crt);
    audio.setCrtEnabled(settings.crt);
    audio.setEnabled(settings.sound);
    audio.setMusicEnabled(settings.music);
    audio.setSoundVolume(settings.soundVolume);
    audio.setMusicVolume(settings.musicVolume);

    void refreshLibrary();
  }, [refreshLibrary]);

  useEffect(() => {
    const startAudio = () => {
      if (audioStarted.current) return;
      audioStarted.current = true;
      audio.setCrtEnabled(crt);
      audio.start();
      audio.setEnabled(sound);
      audio.setMusicEnabled(music);
      audio.setSoundVolume(soundVolume);
      audio.setMusicVolume(musicVolume);
    };
    window.addEventListener('pointerdown', startAudio, { once: true });
    window.addEventListener('keydown', startAudio, { once: true });
    return () => {
      window.removeEventListener('pointerdown', startAudio);
      window.removeEventListener('keydown', startAudio);
    };
  }, [sound, music, soundVolume, musicVolume, crt]);

  // уход из приложения: свернуть вкладку, закрыть её или перейти на другой адрес —
  // гул и музыка должны замолчать; при возврате включаем их по настройкам
  useEffect(() => {
    const pause = () => audio.pauseAll();
    const resume = () => {
      if (document.visibilityState === 'visible') audio.resumeAll();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') pause();
      else resume();
    };
    const onPageHide = () => pause();

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', resume);
    window.addEventListener('beforeunload', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', resume);
      window.removeEventListener('beforeunload', onPageHide);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        cancelLoadingRef.current();
        refreshSavesRef.current();
        setConfirmRestart(false);
        audio.stopMusic();
        setScreen('library');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const refreshSaves = useCallback(() => {
    const map: Record<string, string | undefined> = {};
    for (const g of games) map[g.id] = loadSave(g.id)?.scene;
    setSaves(map);
  }, [games]);

  refreshSavesRef.current = refreshSaves;

  /** уводит с экрана загрузки: поздний ответ сервера уже не должен переключать экран */
  const cancelLoading = useCallback(() => {
    loadToken.current += 1;
    setLoading(null);
  }, []);

  cancelLoadingRef.current = cancelLoading;

  // музыка по настроению сцены
  useEffect(() => {
    if (!game || !state) return;
    if (initialRoll) {
      audio.stopMusic();
      return;
    }
    const scene = game.scenes[state.scene];
    if (!scene) return;
    const tracks = tracksForVisited(game, scene, state.visited);
    const urls = tracks.map((track) =>
      `/api/games/${encodeURIComponent(game.id)}/${track.split('/').map(encodeURIComponent).join('/')}`,
    );
    if (urls.length > 0) {
      // Вход в danger-бой — единственное исключение из удержания трека.
      const dangerCombat = scene.mood === 'danger' && Boolean(game.combat?.[scene.key]);
      audio.playMusicPlaylist(urls, 1.5, dangerCombat);
    }
  }, [game, state, initialRoll]);

  const startGame = useCallback(
    async (id: string) => {
      const entry = games.find((g) => g.id === id);
      const token = loadToken.current + 1;
      loadToken.current = token;
      const startedAt = performance.now();

      // Новая книга — новый набор ассетов: не тащим прогретые файлы прошлой.
      clearPreloadCache();
      audio.clearPreloads();

      setConfirmRestart(false);
      setLoading({ id, title: entry?.title ?? id, progress: { stage: 'mount' } });
      setScreen('loading');
      audio.click();

      try {
        const core = await loadCoreGame(id);
        if (loadToken.current !== token) return;
        if (core) {
          // Пока виден экран BOOK LOADER, греем первую страницу: стартовую
          // сцену или сохранённую, если игрок продолжает прохождение.
          let firstScene = core.story.start;
          try {
            const raw = window.localStorage.getItem(`quest:core:${core.story.id}`);
            const savedScene = raw ? (JSON.parse(raw) as { state?: { scene?: unknown } }).state?.scene : undefined;
            if (typeof savedScene === 'string' && core.story.scenes[savedScene]) firstScene = savedScene;
          } catch { /* битое сохранение не мешает старту */ }
          await preloadCoreFirstScene(core.story, core.assetBase, core.assetVersion, firstScene);
          if (loadToken.current !== token) return;
          setLoading((current) =>
            current && current.id === id
              ? { ...current, progress: { ...current.progress, stage: 'ready' }, scenes: Object.keys(core.story.scenes).length }
              : current,
          );
          const remaining = MIN_LOADING_MS - (performance.now() - startedAt);
          if (remaining > 0) await wait(remaining);
          await wait(READY_HOLD_MS);
          if (loadToken.current !== token) return;
          setLoading(null);
          setProblems([]);
          setCoreGame(core);
          setGame(null);
          setState(null);
          setBattleCore(null);
          setCoverOpen(false);
          setInitialRoll(null);
          setScreen('game');
          audio.stopMusic();
          audio.beep();
          return;
        }

        const { game: g, problems: parsed } = await loadGame(id, (progress) => {
          if (loadToken.current !== token) return;
          setLoading((current) =>
            current && current.id === id
              ? // счётчик байт story.md приходит только на этапе story:
                // сохраняем его до «READY», иначе в конце показываются 0 KB
                { ...current, progress: { ...current.progress, ...progress } }
              : current,
          );
        });
        if (loadToken.current !== token) return;

        const save = loadSave(id);
        const valid =
          save &&
          save.format === g.format &&
          save.game === g.id &&
          (!g.rev || save.rev === g.rev) &&
          g.scenes[save.scene];
        const fresh = !valid;
        const next = migrateState(g, valid ? save : newState(g));
        const rollStat = fresh ? initialRollStat(g) : null;

        // последние проценты и число сцен: экран успевает показать «READY»
        setLoading((current) =>
          current && current.id === id
            ? {
                ...current,
                progress: { ...current.progress, stage: 'ready' },
                scenes: Object.keys(g.scenes).length,
              }
            : current,
        );

        const remaining = MIN_LOADING_MS - (performance.now() - startedAt);
        if (remaining > 0) await wait(remaining);
        await wait(READY_HOLD_MS);
        if (loadToken.current !== token) return;

        setLoading(null);
        setProblems(parsed);
        audio.stopMusic();
        audio.beep();
        setCoreGame(null);
        setGame(g);
        setBattleCore(null);
        setState(next);
        setCoverOpen(Boolean(g.cover));
        setInitialRoll(rollStat);
        setScreen('game');
        if (!rollStat) saveState(next);
      } catch (e: unknown) {
        if (loadToken.current !== token) return;
        setLoading(null);
        setProblems(e instanceof PackageError ? e.problems : []);
        setError(String(e instanceof Error ? e.message : e));
        setScreen('error');
      }
    },
    [games],
  );

  const startBattle = useCallback(
    async (id: string) => {
      const entry = games.find((g) => g.id === id);
      const token = loadToken.current + 1;
      loadToken.current = token;
      clearPreloadCache();
      audio.clearPreloads();

      setConfirmRestart(false);
      setLoading({ id, title: entry?.title ?? id, progress: { stage: 'mount' } });
      setScreen('loading');
      audio.click();
      try {
        const core = await loadCoreGame(id);
        if (loadToken.current !== token) return;
        if (!core) throw new Error(`Для ${id} нет core-пакета боевого режима`);
        setProblems([]);
        setLoading(null);
        setBattleCore(core);
        setBattleRestartToken((value) => value + 1);
        setScreen('battle');
      } catch (e: unknown) {
        if (loadToken.current !== token) return;
        setLoading(null);
        setProblems(e instanceof PackageError ? e.problems : []);
        setError(String(e instanceof Error ? e.message : e));
        setScreen('error');
      }
    },
    [games],
  );

  const handleChoose = useCallback(
    (choice: Choice) => {
      if (!game || !state) return;
      const next = applyAction(game, state, { type: 'choose', choice });
      if (!next) return;
      audio.click();
      setState(next);
      saveState(next);
    },
    [game, state],
  );

  const handleAdvance = useCallback(
    (value?: number) => {
      if (!game || !state) return;
      const next = applyAction(game, state, { type: 'advance', value });
      if (!next) return;
      audio.click();
      setState(next);
      saveState(next);
    },
    [game, state],
  );

  const handleCombatWin = useCallback(
    (result: GameState) => {
      if (!game || !state) return;
      const next = applyAction(game, state, { type: 'combat-win', result });
      if (!next) return;
      setState(next);
      saveState(next);
    },
    [game, state],
  );

  const handleAttrition = useCallback(
    (damage: number) => {
      if (!game || !state) return;
      const next = applyAction(game, state, { type: 'attrition', damage });
      if (!next) return;
      setState(next);
      saveState(next);
    },
    [game, state],
  );

  const handleCombatOutcome = useCallback(
    (result: GameState, target: string) => {
      if (!game || !state) return;
      const next = applyAction(game, state, { type: 'combat-outcome', result, target });
      if (!next) return;
      setState(next);
      saveState(next);
    },
    [game, state],
  );

  const handleCombatExit = useCallback(() => {
    // смерть в бою не должна оставлять сейв на той же сцене
    if (game) clearSave(game.id);
    refreshSaves();
    setScreen('library');
    audio.click();
  }, [game, refreshSaves]);

  const handleBack = useCallback(() => {
    if (!game || !state) return;
    const next = applyAction(game, state, { type: 'back' });
    if (!next) return;
    setState(next);
    saveState(next);
    audio.click();
  }, [game, state]);

  const handleGamble = useCallback(
    (delta: number) => {
      if (!game || !state) return;
      const next = applyAction(game, state, { type: 'gamble', delta });
      if (!next) return;
      setState(next);
      saveState(next);
      audio.beep();
    },
    [game, state],
  );

  const handleCheck = useCallback(
    (success: boolean, moraleCost = 0) => {
      if (!game || !state) return;
      const next = applyAction(game, state, { type: 'check', success, moraleCost });
      if (!next) return;
      setState(next);
      saveState(next);
      audio.beep();
    },
    [game, state],
  );

  const handleCode = useCallback(
    (id: string): boolean => {
      if (!game || !state) return false;
      const next = applyAction(game, state, { type: 'code', id });
      if (!next) return false;
      setState(next);
      saveState(next);
      audio.beep();
      return true;
    },
    [game, state],
  );

  const handleBuy = useCallback(
    (itemId: string, price: number) => {
      if (!game || !state) return;
      const next = applyAction(game, state, { type: 'buy', itemId, price, currencyItem: game.scenes[state.scene]?.shopCurrencyItem });
      if (!next) return;
      setState(next);
      saveState(next);
    },
    [game, state],
  );

  const handleRestart = useCallback(async () => {
    if (screen === 'game' && coreGame) {
      setConfirmRestart(false);
      clearCoreSession(coreGame.story.id);
      setCoreRestartToken((value) => value + 1);
      audio.click();
      return;
    }
    if (screen === 'battle' && battleCore) {
      setConfirmRestart(false);
      audio.click();
      setBattleRestartToken((value) => value + 1);
      return;
    }
    if (!game) return;

    const token = loadToken.current + 1;
    loadToken.current = token;
    const startedAt = performance.now();

    setConfirmRestart(false);
    setLoading({
      id: game.id,
      title: game.title,
      progress: { stage: 'mount' },
      scenes: Object.keys(game.scenes).length,
    });
    setScreen('loading');
    audio.click();

    // пакет уже разобран — проигрываем этапы BOOK LOADER без сети
    for (const stage of RESTART_STAGES) {
      if (loadToken.current !== token) return;
      setLoading((current) =>
        current ? { ...current, progress: { ...current.progress, stage } } : current,
      );
      await wait(RESTART_STAGE_MS);
    }
    if (loadToken.current !== token) return;

    setLoading((current) =>
      current ? { ...current, progress: { ...current.progress, stage: 'ready' } } : current,
    );
    const remaining = MIN_LOADING_MS - (performance.now() - startedAt);
    if (remaining > 0) await wait(remaining);
    await wait(READY_HOLD_MS);
    if (loadToken.current !== token) return;

    const next = newState(game);
    const rollStat = initialRollStat(game);
    audio.stopMusic();
    audio.beep();
    setState(next);
    setCoverOpen(Boolean(game.cover));
    setInitialRoll(rollStat);
    if (!rollStat) saveState(next);
    setLoading(null);
    setScreen('game');
  }, [game, screen, battleCore, coreGame]);

  useEffect(() => {
    if (!confirmRestart) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === '1') {
        event.preventDefault();
        event.stopPropagation();
        void handleRestart();
      } else if (event.key === '2' || event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setConfirmRestart(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [confirmRestart, handleRestart]);

  const handleInitialRollDone = useCallback(
    (value: number) => {
      if (!game || !state || !initialRoll) return;
      const next: GameState = {
        ...state,
        stats: { ...state.stats, [initialRoll]: value },
        initialStats: { ...(state.initialStats ?? state.stats), [initialRoll]: value },
      };
      setState(next);
      saveState(next);
      setInitialRoll(null);
    },
    [game, state, initialRoll],
  );

  const handlePower = useCallback(() => {
    if (screen === 'game' && coreGame) {
      audio.click();
      setConfirmRestart(true);
      return;
    }
    if (screen === 'battle' && battleCore) {
      audio.click();
      setConfirmRestart(true);
      return;
    }
    if (!game || !state) return;
    audio.click();
    setConfirmRestart(true);
  }, [game, state, screen, battleCore, coreGame]);

  const handleReset = useCallback(
    (id: string) => {
      clearSave(id);
      clearCoreSession(id);
      audio.click();
      if (coreGame?.id === id) setCoreGame(null);
      if (game?.id === id) {
        audio.stopMusic();
        setState(null);
        setGame(null);
      }
      refreshSaves();
    },
    [game, coreGame, refreshSaves],
  );

  const toLibrary = useCallback(() => {
    cancelLoading();
    setBattleCore(null);
    setCoreGame(null);
    setSettingsOverlay(false);
    setConfirmRestart(false);
    audio.stopMusic();
    audio.click();
    refreshSaves();
    setScreen('library');
  }, [cancelLoading, refreshSaves]);

  const toGame = useCallback(() => {
    if (settingsOverlay) {
      setSettingsOverlay(false);
      audio.click();
      return;
    }
    if (screen === 'battle' && battleCore) return;
    if (screen === 'battle' && !battleCore) {
      setScreen('library');
      return;
    }
    if (coreGame) {
      cancelLoading();
      setConfirmRestart(false);
      audio.click();
      setScreen('game');
      return;
    }
    if (game && state) {
      cancelLoading();
      setConfirmRestart(false);
      audio.click();
      setScreen('game');
    }
  }, [cancelLoading, game, state, coreGame, screen, battleCore, settingsOverlay]);

  const toSettings = useCallback(() => {
    cancelLoading();
    setConfirmRestart(false);
    const inGame = (screen === 'game' && Boolean(coreGame || (game && state))) || (screen === 'battle' && Boolean(battleCore));
    if (inGame) {
      audio.click();
      setSettingsOverlay(true);
      return;
    }
    audio.stopMusic();
    audio.click();
    setSettingsOverlay(false);
    setScreen('settings');
  }, [cancelLoading, screen, coreGame, game, state, battleCore]);

  const toggleSound = useCallback(() => {
    const next = !sound;
    setSound(next);
    saveSettings({ sound: next, music, soundVolume, musicVolume, crt });
    audio.setEnabled(next);
    if (next) audio.click();
  }, [sound, music, soundVolume, musicVolume, crt]);

  const toggleMusic = useCallback(() => {
    const next = !music;
    setMusic(next);
    saveSettings({ sound, music: next, soundVolume, musicVolume, crt });
    audio.setMusicEnabled(next);
  }, [sound, music, soundVolume, musicVolume, crt]);

  const changeSoundVolume = useCallback(
    (value: number) => {
      const v = Math.min(1, Math.max(0, value));
      setSoundVolume(v);
      audio.setSoundVolume(v);
      saveSettings({ sound, music, soundVolume: v, musicVolume, crt });
    },
    [sound, music, musicVolume, crt],
  );

  const changeMusicVolume = useCallback(
    (value: number) => {
      const v = Math.min(1, Math.max(0, value));
      setMusicVolume(v);
      audio.setMusicVolume(v);
      saveSettings({ sound, music, soundVolume, musicVolume: v, crt });
    },
    [sound, music, soundVolume, crt],
  );

  const toggleCrt = useCallback(() => {
    const next = !crt;
    setCrt(next);
    saveSettings({ sound, music, soundVolume, musicVolume, crt: next });
    audio.setCrtEnabled(next);
  }, [sound, music, soundVolume, musicVolume, crt]);

  return (
    <Monoblock
      screen={screen}
      settingsActive={settingsOverlay}
      gameAvailable={Boolean((game && state) || battleCore || coreGame)}
      powerAvailable={(screen === 'game' && Boolean((game && state) || coreGame)) || (screen === 'battle' && Boolean(battleCore))}
      onLibrary={toLibrary}
      onGame={toGame}
      onSettings={toSettings}
      onPower={handlePower}
    >
      {screen === 'boot' && <Boot sourceAt={sourceAt} gamesCount={games.length} onDone={() => setScreen('library')} />}

      {screen === 'loading' && loading && (
        <Loading
          id={loading.id}
          title={loading.title}
          progress={loading.progress}
          scenes={loading.scenes}
        />
      )}

      {screen === 'library' && (
        <Library
          games={games}
          saves={saves}
          onStart={startGame}
          onBattle={startBattle}
          onReset={handleReset}
          onReload={refreshLibrary}
          sourceAt={sourceAt}
        />
      )}

      {screen === 'settings' && (
        <Settings
          sound={sound}
          music={music}
          soundVolume={soundVolume}
          musicVolume={musicVolume}
          crt={crt}
          onToggleSound={toggleSound}
          onToggleMusic={toggleMusic}
          onSoundVolume={changeSoundVolume}
          onMusicVolume={changeMusicVolume}
          onToggleCrt={toggleCrt}
        />
      )}

      {screen === 'game' && coreGame && (
        <CoreGameScreen
          key={`core:${coreRestartToken}`}
          core={coreGame}
          onExit={toLibrary}
        />
      )}

      {settingsOverlay && (
        <div className="settings-overlay" role="dialog" aria-modal="true" aria-label="Настройки">
          <Settings
            sound={sound}
            music={music}
            soundVolume={soundVolume}
            musicVolume={musicVolume}
            crt={crt}
            onToggleSound={toggleSound}
            onToggleMusic={toggleMusic}
            onSoundVolume={changeSoundVolume}
            onMusicVolume={changeMusicVolume}
            onToggleCrt={toggleCrt}
            onClose={() => setSettingsOverlay(false)}
          />
        </div>
      )}

      {screen === 'game' && coverOpen && game && (
        <CoverPage game={game} onStart={() => setCoverOpen(false)} />
      )}

      {screen === 'game' && initialRoll && game && state && !coverOpen && (
        <InitialRoll game={game} statId={initialRoll} onDone={handleInitialRollDone} />
      )}

      {screen === 'game' && game && state && !coverOpen && !initialRoll && (
        <GameScreen
          game={game}
          state={state}
          onChoose={handleChoose}
          onAdvance={handleAdvance}
          onRestart={handleRestart}
          onCombatWin={handleCombatWin}
          onCombatOutcome={handleCombatOutcome}
          onAttrition={handleAttrition}
          onCombatExit={handleCombatExit}
          onBack={handleBack}
          onCode={handleCode}
          onGamble={handleGamble}
          onCheck={handleCheck}
          onBuy={handleBuy}
          problems={problems}
        />
      )}

      {screen === 'battle' && battleCore && (
        <CoreBattleScreen key={`battle:${battleRestartToken}`} core={battleCore} onExit={toLibrary} />
      )}

      {screen === 'error' && (
        <ErrorScreen
          message={error ?? 'НЕИЗВЕСТНАЯ ОШИБКА'}
          problems={problems}
          onBack={() => setScreen('library')}
        />
      )}

      {confirmRestart && (
        <div className="confirm-overlay">
          <div className="confirm-box">
            <div>{screen === 'battle' ? 'НАЧАТЬ СРАЖЕНИЕ ЗАНОВО?' : 'НАЧАТЬ ИГРУ ЗАНОВО?'}</div>
            <div className="choices">
              <button className="choice" onClick={handleRestart}>
                1. ДА
              </button>
              <button className="choice" onClick={() => setConfirmRestart(false)}>
                2. НЕТ
              </button>
            </div>
          </div>
        </div>
      )}
    </Monoblock>
  );
}
