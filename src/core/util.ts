export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const easeOut = (t: number) => 1 - (1 - t) * (1 - t);
export const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
export const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

/** Small deterministic PRNG (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable hash of two ints to [0,1). */
export function hash2(x: number, y: number, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 1274126177) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

export function pick<T>(arr: readonly T[], r: () => number = Math.random): T {
  return arr[Math.floor(r() * arr.length)];
}

export function shuffle<T>(arr: T[], r: () => number = Math.random): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  html?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
}

/**
 * A critical hit (a solve within the critical par) is a *perfect* wherever the player reads about one: a battle's
 * banner calls it out as "Perfect!", and the battle's result card, the Gauntlet's tally, the ending and the Profile
 * count perfects. The rules and the lessons still name the mechanic: "Par or better is a critical."
 */
export const PERFECT = 'Perfect!';

/** "1 perfect", "3 perfects": the label beside a count of criticals (see PERFECT). */
export const perfects = (n: number) => (n === 1 ? 'perfect' : 'perfects');

export function esc(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * Turn `backtick spans` into keycaps, *stars* into emphasis. Input is trusted game text. A span with a space in
 * it is text to type or find (`- [ ] `, ` -->`), not a key to press: it becomes inline code, spaces and all.
 */
export function rich(s: string) {
  return esc(s)
    .replace(/`([^`]+)`/g, (_m, k: string) => (/\s/.test(k) ? `<code>${k}</code>` : `<kbd>${k}</kbd>`))
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');
}
