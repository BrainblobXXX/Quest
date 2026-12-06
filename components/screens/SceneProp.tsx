import type { CSSProperties } from 'react';

/**
 * Предмет обстановки/эффект сцены.
 *
 * Это не иллюстрация сцены: прозрачный prop показывается под текстом и над
 * блоком «найдено/потеряно». Фон и рамка не рисуются — только изображение
 * с фильтром, близким к боевым спрайтам.
 */
export type ScenePropItem = {
  id: string;
  image: string;
  opened?: string;
  alt?: string;
  label?: string;
  isOpen?: boolean;
};

function PropImage({ item, src }: { item: ScenePropItem; src: string }) {
  const style = { '--asset-src': `url(${JSON.stringify(src)})` } as CSSProperties;
  return (
    <figure className="scene-prop" aria-label={item.label ?? item.alt} style={style}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={item.alt ?? item.label ?? ''} draggable={false} decoding="async" />
    </figure>
  );
}

export default function SceneProp({ src, alt }: { src: string; alt?: string }) {
  return <PropImage item={{ id: 'prop', image: src, alt }} src={src} />;
}

/** Несколько предметов в одном поле: слот + промежуток размером в слот. */
export function SceneProps({ items }: { items: readonly ScenePropItem[] }) {
  if (items.length === 0) return null;
  return (
    <div className={`scene-props${items.length === 1 ? ' is-single' : ''}`}>
      {items.map((item) => (
        <div className="scene-prop-slot" key={item.id}>
          <PropImage item={item} src={item.isOpen && item.opened ? item.opened : item.image} />
        </div>
      ))}
    </div>
  );
}
