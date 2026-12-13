/**
 * Where the fighters stand. The battle's HUD plates sit in the top corners and its panel (prompt, editors,
 * footer) rises from the bottom; at large text sizes or with a tall file they leave little room between them.
 * The fighters keep their usual spot and size when it is free, and otherwise stand on the panel and shrink
 * until no plate covers them and no part of them leaves the screen. Pure, so it can be tested without a canvas.
 */

/** A screen rectangle, in the canvas's pixels. */
export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** A fighter as it would be drawn at full size: its centre, width and height, and how far it rises (hop, bob). */
export interface Fighter {
  x: number;
  w: number;
  h: number;
  rise: number;
}

export interface StageFit {
  /** The ground line the fighters' feet stand on. */
  base: number;
  /** Each fighter's size, as a share of its full size (1 = full). */
  k: number[];
}

/** Below this share a fighter would be a speck: it is drawn at least this big, even if a plate grazes it. */
export const MIN_SHARE = 0.3;

/**
 * Fit the fighters between the plates and the panel. `prefer` is the usual ground line; `panelTop` the top of the
 * panel (the prompt's panel included); `pad` a margin kept from both and from the top of the screen.
 */
export function fitStage(prefer: number, panelTop: number, plates: readonly Box[], fighters: readonly Fighter[], pad: number): StageFit {
  const base = Math.min(prefer, panelTop - pad);
  const k = fighters.map((f) => {
    const left = f.x - f.w / 2;
    const right = f.x + f.w / 2;
    // only a plate above this fighter limits it; elsewhere the top of the screen does
    const top = Math.max(pad, ...plates.filter((p) => p.right > left && p.left < right).map((p) => p.bottom + pad));
    const room = base - top;
    return Math.max(MIN_SHARE, Math.min(1, room / (f.h + f.rise)));
  });
  return { base, k };
}
