import { SPRITES, SPRITE_COLORS } from './spriteData';

export type Sprite = HTMLCanvasElement;

/** Extra sprite packs: every src/gfx/packs/*.ts exporting SPRITES adds its art here. */
const PACKS: Record<string, string[]> = Object.assign(
  {},
  ...Object.values(import.meta.glob<{ SPRITES?: Record<string, string[]> }>('./packs/*.ts', { eager: true })).map((m) => m.SPRITES ?? {}),
);

const cache = new Map<string, Sprite>();

function build(rows: string[], colors: Record<string, string>, flip: boolean, flat?: string): Sprite {
  const h = rows.length;
  const w = rows[0].length;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = rows[y][flip ? w - 1 - x : x];
      if (ch === '.') continue;
      ctx.fillStyle = flat ?? colors[ch] ?? '#ff00ff';
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

export interface SpriteOpts {
  flip?: boolean;
  /** Recolour: map of sprite char -> css colour, layered over the default palette. */
  remap?: Record<string, string>;
  /** Render every opaque pixel in one colour (hit flashes, silhouettes). */
  flat?: string;
}

/** Fetch (and lazily rasterise) a sprite by name. Sprites are tiny canvases at 1:1 art resolution. */
export function sprite(name: string, opts: SpriteOpts = {}): Sprite {
  const key = `${name}|${opts.flip ? 1 : 0}|${opts.flat ?? ''}|${opts.remap ? JSON.stringify(opts.remap) : ''}`;
  let s = cache.get(key);
  if (!s) {
    let rows = SPRITES[name] ?? PACKS[name];
    if (!rows) {
      console.warn(`Unknown sprite "${name}": drawing a stand-in`);
      rows = SPRITES.slime;
    }
    const colors = opts.remap ? { ...SPRITE_COLORS, ...opts.remap } : SPRITE_COLORS;
    s = build(rows, colors, !!opts.flip, opts.flat);
    cache.set(key, s);
  }
  return s;
}

const urlCache = new Map<string, string>();

/** A data URL of a sprite scaled by an integer factor — for DOM <img>s (hearts, portraits). */
export function spriteUrl(name: string, scale = 1, opts: SpriteOpts = {}): string {
  const key = `${name}|${scale}|${JSON.stringify(opts)}`;
  let u = urlCache.get(key);
  if (!u) {
    const s = sprite(name, opts);
    const c = document.createElement('canvas');
    c.width = s.width * scale;
    c.height = s.height * scale;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(s, 0, 0, c.width, c.height);
    u = c.toDataURL();
    urlCache.set(key, u);
  }
  return u;
}
