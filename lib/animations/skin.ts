import { parse as parseYaml } from 'yaml';

export type AnimationClip = {
  frames: readonly number[];
  fps?: number;
  loop?: boolean;
  next?: string;
  end?: boolean;
};

export type ResolutionAnimationSkin = {
  format: 'resolution-animation/1';
  id: string;
  kind: 'resolution';
  spritesheet: string;
  frame: {
    width: number;
    height: number;
    columns: number;
    count?: number;
  };
  clips: Record<string, AnimationClip>;
  resolution?: {
    success?: string;
    failure?: string;
  };
};

export function assetPath(base: string, path: string): string {
  if (/^(?:https?:|data:|\/)/.test(path)) return path;
  return `${base}${path.replace(/^\//, '')}`;
}

function validateSkin(value: unknown): ResolutionAnimationSkin {
  if (!value || typeof value !== 'object') throw new Error('animation.yaml: object expected');
  const raw = value as Partial<ResolutionAnimationSkin>;
  if (raw.format !== 'resolution-animation/1') throw new Error('animation.yaml: unsupported format');
  if (!raw.id || !raw.spritesheet || !raw.frame || !raw.clips) {
    throw new Error('animation.yaml: id/spritesheet/frame/clips are required');
  }
  if (!raw.frame.width || !raw.frame.height || !raw.frame.columns) {
    throw new Error('animation.yaml: invalid frame');
  }
  for (const [name, clip] of Object.entries(raw.clips)) {
    if (!Array.isArray(clip.frames) || clip.frames.length === 0) {
      throw new Error(`animation.yaml: clip ${name} has no frames`);
    }
  }
  return raw as ResolutionAnimationSkin;
}

export async function loadResolutionSkin(
  assetBase: string,
  skinPath: string,
): Promise<{ skin: ResolutionAnimationSkin; spritesheetUrl: string }> {
  const url = assetPath(assetBase, skinPath);
  const response = await fetch(url, { cache: 'force-cache' });
  if (!response.ok) throw new Error(`animation.yaml: ${response.status}`);
  const skin = validateSkin(parseYaml(await response.text()));
  const directory = url.slice(0, url.lastIndexOf('/') + 1);
  return { skin, spritesheetUrl: assetPath(directory, skin.spritesheet) };
}
