'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createBuiltinRegistry } from '@/lib/core';
import { parsePackageYaml } from '@/lib/core/package';
import type { CoreStory } from '@/lib/core';
import { CorePlayer, type PresentationMode } from '@/components/platform/CorePlayer';
import { DEMO_GAME_YAML, DEMO_STORY_YAML } from '@/lib/platform/demo';
import './studio.css';

const registry = createBuiltinRegistry();

export default function StudioPage() {
  const [gameYaml, setGameYaml] = useState(DEMO_GAME_YAML);
  const [storyYaml, setStoryYaml] = useState(DEMO_STORY_YAML);
  const [story, setStory] = useState<CoreStory | null>(null);
  const [playKey, setPlayKey] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [presentation, setPresentation] = useState<PresentationMode>('classic');
  const [loadingSample, setLoadingSample] = useState(false);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const [assetBase, setAssetBase] = useState('');
  const [packages, setPackages] = useState<{ id: string; title: string }[]>([]);
  const [selectedPackage, setSelectedPackage] = useState('rybalka');

  const parsed = useMemo(
    () => parsePackageYaml(gameYaml, storyYaml),
    [gameYaml, storyYaml],
  );

  useEffect(() => {
    fetch('/api/games')
      .then((response) => (response.ok ? response.json() : []))
      .then((data: { id: string; title: string }[]) => {
        if (Array.isArray(data)) setPackages(data.map(({ id, title }) => ({ id, title })));
      })
      .catch(() => setPackages([]));
  }, []);

  const play = () => {
    if (!parsed.ok) return;
    setStory(parsed.package.story);
    setPlayKey((value) => value + 1);
  };

  const download = (text: string, filename: string) => {
    const blob = new Blob([text], { type: 'text/yaml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const loadPackage = async (id: string) => {
    setLoadingSample(true);
    setSampleError(null);
    try {
      const encoded = encodeURIComponent(id);
      const [gameResponse, storyResponse] = await Promise.all([
        fetch(`/api/games/${encoded}/game.yaml`),
        fetch(`/api/games/${encoded}/story.yaml`),
      ]);
      if (!gameResponse.ok || !storyResponse.ok) throw new Error(`Не удалось загрузить ${id}`);
      const [game, storyText] = await Promise.all([gameResponse.text(), storyResponse.text()]);
      setGameYaml(game);
      setStoryYaml(storyText);
      setStory(null);
      setPresentation('classic');
      setAssetBase(`/api/games/${encoded}/`);
    } catch (error) {
      setSampleError(error instanceof Error ? error.message : String(error));
    } finally {
      setLoadingSample(false);
    }
  };

  const importFiles = async (files: FileList | null) => {
    if (!files) return;
    for (const file of Array.from(files)) {
      const text = await file.text();
      if (file.name.includes('story')) setStoryYaml(text);
      else if (file.name.includes('game')) setGameYaml(text);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <main className="studio">
      <header className="studio-head">
        <div>
          <div className="studio-kicker">QUEST-166 / PLATFORM STUDIO</div>
          <h1>Собери свою игру</h1>
          <p>Пакет: <code>game.yaml</code> + <code>story.yaml</code>. Плагины: check, fishing, rybalka-fishing, duel. Профили: classic, visual novel, combat VS, map.</p>
        </div>
        <div className="studio-head-actions">
          <div className="studio-profiles" aria-label="Presentation profile">
            <button
              type="button"
              className={presentation === 'classic' ? 'is-active' : ''}
              onClick={() => setPresentation('classic')}
            >
              КЛАССИКА
            </button>
            <button
              type="button"
              className={presentation === 'visual-novel' ? 'is-active' : ''}
              onClick={() => setPresentation('visual-novel')}
            >
              ВИЗУАЛЬНАЯ НОВЕЛЛА
            </button>
            <button
              type="button"
              className={presentation === 'combat-vs' ? 'is-active' : ''}
              onClick={() => setPresentation('combat-vs')}
            >
              БОЙ VS
            </button>
            <button
              type="button"
              className={presentation === 'map' ? 'is-active' : ''}
              onClick={() => setPresentation('map')}
            >
              КАРТА
            </button>
          </div>
          <div className="studio-links">
            <a className="studio-link" href="/dev/sandbox">SANDBOX</a>
            <a className="studio-link" href="/">← В библиотеку</a>
          </div>
        </div>
      </header>

      {story ? (
        <CorePlayer
          key={playKey}
          story={story}
          registry={registry}
          presentation={presentation}
          assetBase={assetBase}
          onRestartPackage={() => setStory(null)}
        />
      ) : (
        <section className="studio-editor">
          <div className="studio-column">
            <label htmlFor="game-yaml">game.yaml</label>
            <textarea
              id="game-yaml"
              value={gameYaml}
              onChange={(event) => setGameYaml(event.target.value)}
              spellCheck={false}
            />
          </div>
          <div className="studio-column">
            <label htmlFor="story-yaml">story.yaml</label>
            <textarea
              id="story-yaml"
              value={storyYaml}
              onChange={(event) => setStoryYaml(event.target.value)}
              spellCheck={false}
            />
          </div>

          <aside className="studio-side">
            <h2>Проверка пакета</h2>
            {parsed.ok ? (
              <>
                <p className="studio-ok">Пакет корректен.</p>
                <p className="studio-meta">
                  {parsed.package.manifest.title} · сцен: {Object.keys(parsed.package.story.scenes).length}
                </p>
                <button type="button" className="core-primary" onClick={play}>ПРОВЕРИТЬ И ИГРАТЬ</button>
              </>
            ) : (
              <ul className="studio-errors">
                {parsed.errors.map((error) => <li key={error}>{error}</li>)}
              </ul>
            )}
            <div className="studio-sample-actions">
              <label htmlFor="package-select">Пакет из games/</label>
              <select
                id="package-select"
                value={selectedPackage}
                onChange={(event) => setSelectedPackage(event.target.value)}
              >
                {packages.length === 0 && <option value="rybalka">rybalka</option>}
                {packages.map((entry) => <option key={entry.id} value={entry.id}>{entry.title}</option>)}
              </select>
              <button type="button" className="core-primary" onClick={() => void loadPackage(selectedPackage)} disabled={loadingSample}>
                {loadingSample ? 'ЗАГРУЖАЮ…' : 'ЗАГРУЗИТЬ ПАКЕТ'}
              </button>
              {sampleError && <div className="studio-sample-error">{sampleError}</div>}
            </div>

            <div className="studio-file-actions">
              <button type="button" className="core-secondary" onClick={() => download(gameYaml, 'game.yaml')}>
                СКАЧАТЬ game.yaml
              </button>
              <button type="button" className="core-secondary" onClick={() => download(storyYaml, 'story.yaml')}>
                СКАЧАТЬ story.yaml
              </button>
              <button type="button" className="core-secondary" onClick={() => fileInputRef.current?.click()}>
                ИМПОРТ ПАКЕТА
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".yaml,.yml"
                multiple
                hidden
                onChange={(event) => void importFiles(event.target.files)}
              />
            </div>

            <div className="studio-hint">
              Мини-игра описывается как activity с <code>type: check</code>, <code>type: fishing</code> или <code>type: duel</code>.
              Плагин возвращает состояние, эффекты и ViewModel.
            </div>
          </aside>
        </section>
      )}
    </main>
  );
}
