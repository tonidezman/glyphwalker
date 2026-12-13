import { clamp, hash2 } from '../core/util';
import { getSettings } from '../rules';
import { Particles } from '../gfx/particles';
import { P } from '../gfx/spriteData';
import { sprite, type Sprite } from '../gfx/sprites';
import { THEMES, TILE, TileSet, type Theme } from '../gfx/tiles';
import type { GameMap, Terrain } from './logic';

/** A word drawn over the scene: a mark's letter, the moves a portcullis has left. Art pixels. */
export interface Label {
  x: number;
  y: number;
  text: string;
  color: string;
}

/**
 * A mark laid over the stones of a script room at its lectern, in tiles: the cursor, the selection, and the room's
 * frame (`w` by `h` tiles).
 */
export interface Highlight {
  x: number;
  y: number;
  w?: number;
  h?: number;
  kind: 'cursor' | 'select' | 'frame';
}

/** Something drawn in the depth-sorted layer. Positions are in art pixels (top-left of its tile). */
export interface Actor {
  x: number;
  y: number;
  /** height above the ground (leaps, hops) */
  z?: number;
  sprite: Sprite;
  shadow?: number; // shadow width in art px, 0/undefined = none
  alpha?: number;
  scale?: number;
  /** glow halo colour drawn in the light pass */
  glow?: string;
  glowR?: number;
  sortBias?: number;
}

const GRASSY = new Set<Terrain>(['.', ',', '"', 'T', '*', 'F']);
const tileSets = new Map<string, TileSet>();

export function tileSetFor(themeId: string): TileSet {
  let ts = tileSets.get(themeId);
  if (!ts) {
    ts = new TileSet(THEMES[themeId]);
    tileSets.set(themeId, ts);
  }
  return ts;
}

/**
 * A lectern's line numbers, as `:set number` shows a buffer's: down the left edge of its room's frame, one beside each
 * row of stones (the cursor's line bright), and `~` beside a row past the buffer's last line, as Vim marks one.
 */
export function gutterLabels(room: { x: number; y: number; h: number }, lines: number, cursor: number): Label[] {
  const out: Label[] = [];
  for (let r = 0; r < room.h; r++) {
    const text = r < lines ? String(r + 1) : '~';
    // labels are centred, 6 art pixels a character: the number ends 3 pixels left of the stones (past the frame)
    out.push({ x: room.x * TILE - 3 - text.length * 3, y: (room.y + r) * TILE + 11, text, color: r >= lines ? '#4d5580' : r === cursor ? P.yellow : '#9aa6d0' });
  }
  return out;
}

/**
 * Art pixels a raised stone's capital stands above its white under-copy. Press Start 2P's capitals rise 7 pixels from
 * the baseline; drawn on the baseline 9 pixels down a tile, a capital's top stroke sits on row 1, under the stone's lit
 * top edge (row 0), and its under-copy ends on row 8, the last of the stone's top face.
 */
const RAISED_LIFT = 1;

/** Draws a map: terrain, rune-stones, depth-sorted actors, particles and light. */
export class WorldView {
  map!: GameMap;
  theme!: Theme;
  tiles!: TileSet;
  particles = new Particles();
  time = 0;
  camX = 0;
  camY = 0;
  scale = 4;
  shake = 0;
  private viewW = 0;
  private viewH = 0;
  private ambientAcc = 0;

  constructor(map: GameMap) {
    this.setMap(map);
  }

  setMap(map: GameMap) {
    this.map = map;
    this.theme = THEMES[map.theme];
    this.tiles = tileSetFor(map.theme);
    this.particles.clear();
  }

  resize(w: number, h: number) {
    this.scale = Math.max(2, Math.round(h / (TILE * 11.5)));
    this.viewW = w / this.scale;
    this.viewH = h / this.scale;
  }

  /** How much of the land the camera shows, in art pixels. */
  get viewSize(): { w: number; h: number } {
    return { w: this.viewW, h: this.viewH };
  }

  /** Move the camera toward a point (art px). */
  follow(cx: number, cy: number, dt: number, snap = false) {
    const mw = this.map.w * TILE;
    const mh = this.map.h * TILE;
    let tx = cx - this.viewW / 2;
    let ty = cy - this.viewH / 2;
    tx = mw <= this.viewW ? (mw - this.viewW) / 2 : clamp(tx, 0, mw - this.viewW);
    ty = mh <= this.viewH ? (mh - this.viewH) / 2 : clamp(ty, 0, mh - this.viewH);
    if (snap) {
      this.camX = tx;
      this.camY = ty;
    } else {
      const k = 1 - Math.exp(-dt * 7);
      this.camX += (tx - this.camX) * k;
      this.camY += (ty - this.camY) * k;
    }
  }

  update(dt: number) {
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 3);
    this.particles.update(dt);
    this.spawnAmbient(dt);
  }

  private spawnAmbient(dt: number) {
    this.ambientAcc += dt;
    const every = this.theme.particles === 'ember' ? 0.05 : 0.11;
    while (this.ambientAcc > every) {
      this.ambientAcc -= every;
      const x = this.camX + Math.random() * this.viewW;
      const y = this.camY + Math.random() * this.viewH;
      switch (this.theme.particles) {
        case 'pollen':
          this.particles.emit({ x, y, vx: 4 + Math.random() * 5, vy: -2 - Math.random() * 3, color: '#fff7c8', max: 3 + Math.random() * 2, wobble: 6, glow: true });
          break;
        case 'leaf':
          this.particles.emit({
            x,
            y: y - 20,
            vx: -6 - Math.random() * 6,
            vy: 7 + Math.random() * 6,
            color: Math.random() < 0.5 ? '#84d97c' : '#e9c46a',
            max: 3.5 + Math.random() * 2,
            wobble: 10,
          });
          break;
        case 'spore':
          this.particles.emit({ x, y, vx: 0, vy: -3 - Math.random() * 3, color: Math.random() < 0.5 ? '#b7f0c8' : '#c9a8f0', max: 4 + Math.random() * 2, wobble: 5, glow: true });
          break;
        case 'ember':
          this.particles.emit({ x, y: y + 20, vx: 3 - Math.random() * 6, vy: -12 - Math.random() * 14, color: Math.random() < 0.6 ? P.orange : P.yellow, max: 2 + Math.random() * 1.5, wobble: 8, glow: true });
          break;
        case 'mote':
          // dust turning slowly in lamplight
          if (Math.random() < 0.5) this.particles.emit({ x, y, vx: 1 - Math.random() * 2, vy: -1 - Math.random() * 2, color: '#ffe2a8', max: 4 + Math.random() * 3, wobble: 3, glow: true });
          break;
        case 'firefly':
          if (Math.random() < 0.35) this.particles.emit({ x, y, vx: 4 - Math.random() * 8, vy: 3 - Math.random() * 6, color: Math.random() < 0.7 ? '#d8f870' : P.yellow, max: 2 + Math.random() * 2.5, wobble: 14, glow: true, size: 2 });
          break;
      }
    }
  }

  private t(x: number, y: number): Terrain | null {
    return x >= 0 && y >= 0 && x < this.map.w && y < this.map.h ? this.map.cells[y][x].t : null;
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, actors: Actor[], darkness = 0, labels: readonly Label[] = [], highlights: readonly Highlight[] = []) {
    const S = this.scale;
    const { map, tiles } = this;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = P.night;
    ctx.fillRect(0, 0, w, h);

    let camX = this.camX;
    let camY = this.camY;
    if (this.shake > 0 && !getSettings().calm) {
      camX += (Math.random() - 0.5) * this.shake * 6;
      camY += (Math.random() - 0.5) * this.shake * 6;
    }
    const ox = (ax: number) => Math.round((ax - camX) * S);
    const oy = (ay: number) => Math.round((ay - camY) * S);
    const T = TILE * S;

    const x0 = Math.max(0, Math.floor(camX / TILE));
    const y0 = Math.max(0, Math.floor(camY / TILE) - 1);
    const x1 = Math.min(map.w - 1, Math.ceil((camX + this.viewW) / TILE));
    const y1 = Math.min(map.h - 1, Math.ceil((camY + this.viewH) / TILE) + 1);

    const liquidFrame = Math.floor(this.time * 2.6) % 4;
    const put = (name: string, variant: number, tx: number, ty: number) =>
      ctx.drawImage(tiles.get(name, variant), ox(tx * TILE), oy(ty * TILE), T, T);
    const v = (tx: number, ty: number, n: number) => Math.floor(hash2(tx, ty) * n);

    const all: Actor[] = actors.slice();
    const glows: { x: number; y: number; r: number; c: string }[] = [];
    // 0 a stone, 1 an ember, 2 a bracket portal, 3 a raised stone, 4 an open door
    const glyphs: { tx: number; ty: number; ch: string; kind: 0 | 1 | 2 | 3 | 4 }[] = [];

    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const c = map.cells[ty][tx];
        // a raised stone of a script room is drawn on the ground it stands on
        const k = c.wall && c.ground ? c.ground : c.t;
        let edges: 'grass' | 'shore' | null = null;
        switch (k) {
          case '.':
            put('grass', v(tx, ty, 4), tx, ty);
            break;
          case ',':
            put('flowers', v(tx, ty, 3), tx, ty);
            break;
          case '"':
            put('tall', v(tx, ty, 2), tx, ty);
            break;
          case ':':
            put('path', v(tx, ty, 3), tx, ty);
            edges = 'grass';
            break;
          case '_':
            put('floor', v(tx, ty, 3), tx, ty);
            edges = 'grass';
            break;
          case '~':
            put('liquid', liquidFrame, tx, ty);
            edges = 'shore';
            break;
          case '=':
            put('liquid', liquidFrame, tx, ty);
            put('bridge', 0, tx, ty);
            break;
          case '%':
            put('mire', (Math.floor(this.time * 1.5) + tx + ty * 2) % 3, tx, ty);
            edges = 'grass';
            break;
          case '#': {
            const below = this.t(tx, ty + 1);
            put(below !== null && below !== '#' && below !== ' ' ? 'rockFront' : 'rock', v(tx, ty, 3), tx, ty);
            break;
          }
          case 'T':
            put('grass', v(tx, ty, 4), tx, ty);
            all.push({
              x: tx * TILE + (v(tx, ty, 3) - 1),
              y: ty * TILE - 6,
              sprite: sprite('tree', { remap: this.theme.tree, flip: hash2(tx, ty, 5) < 0.5 }),
              shadow: 12,
              sortBias: -2,
            });
            break;
          case '*':
            put('grass', v(tx, ty, 4), tx, ty);
            all.push({ x: tx * TILE, y: ty * TILE, sprite: sprite('boulder'), shadow: 0 });
            break;
          case 'F': {
            const n = this.t(tx, ty - 1) === 'F';
            const s = this.t(tx, ty + 1) === 'F';
            const side = this.t(tx - 1, ty) === 'F' || this.t(tx + 1, ty) === 'F';
            if ((n || s) && !side) put('fenceV', v(tx, ty, 2), tx, ty);
            else {
              put('fence', v(tx, ty, 2), tx, ty);
              if (n) put('fenceN', 0, tx, ty);
              if (s) put('fenceS', 0, tx, ty);
            }
            break;
          }
          case 'H':
            put('wall', 0, tx, ty);
            break;
          case 'D':
            put('door', 0, tx, ty);
            break;
          case 'W':
            put('window', 0, tx, ty);
            break;
          case 'R':
            put(this.t(tx, ty + 1) === 'R' ? 'roof' : 'roofEdge', v(tx, ty, 2), tx, ty);
            break;
          case '|':
            put('shelf', v(tx, ty, 3), tx, ty);
            break;
          default:
            put('void', 0, tx, ty);
        }
        if (edges) {
          const sides: [string, number, number][] = [
            ['N', 0, -1],
            ['S', 0, 1],
            ['W', -1, 0],
            ['E', 1, 0],
          ];
          for (const [side, dx, dy] of sides) {
            const n = this.t(tx + dx, ty + dy);
            if (n === null) continue;
            if (edges === 'grass' ? GRASSY.has(n) : n !== '~' && n !== '=') {
              put(`${edges === 'grass' ? 'grassEdge' : 'shore'}${side}`, v(tx + dx, ty + dy, 2), tx, ty);
            }
          }
        }
        if (k === '~' && this.theme.liquid.lava && hash2(tx, ty, 3) < 0.2) {
          glows.push({ x: tx * TILE + 8, y: ty * TILE + 8, r: 26, c: 'rgba(255,120,40,0.22)' });
        }
        if (c.glyph && c.wall) {
          put(c.door === 'shut' ? 'doorShut' : 'slabRaised', v(tx, ty, 2), tx, ty);
          glyphs.push({ tx, ty, ch: c.glyph, kind: 3 });
        } else if (c.glyph && c.door === 'open') {
          put('doorOpen', 0, tx, ty);
          glows.push({ x: tx * TILE + 8, y: ty * TILE + 8, r: 14, c: 'rgba(255,205,117,0.3)' });
          glyphs.push({ tx, ty, ch: c.glyph, kind: 4 });
        } else if (c.glyph) {
          const portal = '()[]{}'.includes(c.glyph);
          if (c.hot) {
            put('slabHot', Math.floor(this.time * 5 + tx) % 3, tx, ty);
            glows.push({ x: tx * TILE + 8, y: ty * TILE + 8, r: 15 + Math.sin(this.time * 6 + tx) * 2, c: 'rgba(255,90,40,0.38)' });
          } else if (portal) {
            put('slabPortal', 0, tx, ty);
            glows.push({ x: tx * TILE + 8, y: ty * TILE + 7, r: 20 + Math.sin(this.time * 3) * 4, c: 'rgba(115,239,247,0.42)' });
          } else {
            put('slab', v(tx, ty, 2), tx, ty);
          }
          glyphs.push({ tx, ty, ch: c.glyph, kind: c.hot ? 1 : portal ? 2 : 0 });
        }
      }
    }

    // glyphs engraved on the stones
    ctx.font = `${8 * S}px "Press Start 2P", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    for (const g of glyphs) {
      const gx = ox(g.tx * TILE) + 8 * S + (S >> 1);
      const gy = oy(g.ty * TILE) + 10 * S;
      if (g.kind === 0) {
        ctx.fillStyle = '#f6fafc';
        ctx.fillText(g.ch, gx, gy + S);
        ctx.fillStyle = '#3b4863';
      } else if (g.kind === 3) {
        // carved into the top of a raised stone, under its lit top edge: a capital's top stroke (the bar of a T, the
        // top of an O) on the edge itself would run into the dark beyond it and read as I or U
        ctx.fillStyle = '#ffffff';
        ctx.fillText(g.ch, gx, gy);
        ctx.fillStyle = '#1c2236';
        ctx.fillText(g.ch, gx, gy - RAISED_LIFT * S);
        continue;
      } else if (g.kind === 4) {
        ctx.fillStyle = '#4b2d2e';
        ctx.fillText(g.ch, gx, gy + S);
        ctx.fillStyle = P.yellow;
      } else if (g.kind === 1) {
        ctx.fillStyle = '#7a1f2c';
        ctx.fillText(g.ch, gx, gy + S);
        ctx.fillStyle = Math.sin(this.time * 9 + g.tx * 2) > 0 ? P.yellow : P.orange;
      } else {
        ctx.fillStyle = '#16123a';
        ctx.fillText(g.ch, gx, gy + S);
        ctx.fillStyle = P.cyan;
      }
      ctx.fillText(g.ch, gx, gy);
    }

    // a lectern's room: its frame, the selection, the cursor
    for (const hl of highlights) {
      const hx = ox(hl.x * TILE);
      const hy = oy(hl.y * TILE);
      const hw = (hl.w ?? 1) * T;
      const hh = (hl.h ?? 1) * T;
      if (hl.kind === 'select') {
        ctx.fillStyle = 'rgba(115,239,247,0.42)';
        ctx.fillRect(hx, hy, hw, hh);
        ctx.strokeStyle = 'rgba(200,250,255,0.7)';
        ctx.lineWidth = S;
        ctx.strokeRect(hx + S / 2, hy + S / 2, hw - S, hh - S);
      } else if (hl.kind === 'frame') {
        ctx.strokeStyle = 'rgba(115,239,247,0.55)';
        ctx.lineWidth = S;
        ctx.setLineDash([3 * S, 2 * S]);
        ctx.strokeRect(hx - S, hy - S, hw + 2 * S, hh + 2 * S);
        ctx.setLineDash([]);
      } else {
        // a ring on the stone's edge, half outside it: never over the glyph it marks
        const on = getSettings().calm || Math.floor(this.time * 2.4) % 2 === 0;
        ctx.strokeStyle = on ? P.yellow : 'rgba(255,205,117,0.45)';
        ctx.lineWidth = 2 * S;
        ctx.strokeRect(hx, hy, hw, hh);
      }
    }

    // depth-sorted actors
    all.sort((a, b) => a.y + (a.sortBias ?? 0) + a.sprite.height - (b.y + (b.sortBias ?? 0) + b.sprite.height));
    for (const a of all) {
      const sw = a.sprite.width;
      const sh = a.sprite.height;
      if (a.shadow) {
        const zs = 1 - clamp((a.z ?? 0) / 40, 0, 0.6);
        ctx.fillStyle = 'rgba(10,12,26,0.32)';
        ctx.beginPath();
        ctx.ellipse(ox(a.x + sw / 2), oy(a.y + sh - 1.5), (a.shadow / 2) * S * zs, 2.2 * S * zs, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      const sc = a.scale ?? 1;
      const dw = sw * S * sc;
      const dh = sh * S * sc;
      if (a.alpha !== undefined) ctx.globalAlpha = a.alpha;
      ctx.drawImage(a.sprite, ox(a.x + sw / 2) - Math.round(dw / 2), oy(a.y + sh - (a.z ?? 0)) - Math.round(dh), Math.round(dw), Math.round(dh));
      ctx.globalAlpha = 1;
      if (a.glow) glows.push({ x: a.x + sw / 2, y: a.y + sh / 2 - (a.z ?? 0), r: a.glowR ?? 22, c: a.glow });
    }

    this.particles.draw(ctx, camX, camY, S, false);

    // light: ambient tint, glows, vignette
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = this.theme.ambient;
    ctx.fillRect(0, 0, w, h);
    if (darkness > 0) {
      ctx.fillStyle = `rgba(20,22,50,${darkness})`;
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const g of glows) {
      const gx = ox(g.x);
      const gy = oy(g.y);
      const r = g.r * S;
      const grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, r);
      grad.addColorStop(0, g.c);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(gx - r, gy - r, r * 2, r * 2);
    }
    this.particles.draw(ctx, camX, camY, S, true);
    ctx.globalCompositeOperation = 'source-over';

    const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.58);
    vg.addColorStop(0, 'rgba(8,9,24,0)');
    vg.addColorStop(1, `rgba(8,9,24,${this.theme.vignette})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);

    // labels sit above the light so they stay readable at night
    ctx.font = `${6 * S}px "Press Start 2P", monospace`;
    ctx.textAlign = 'center';
    for (const l of labels) {
      const lx = ox(l.x);
      const ly = oy(l.y);
      ctx.fillStyle = P.night;
      ctx.fillText(l.text, lx + S, ly + S);
      ctx.fillStyle = l.color;
      ctx.fillText(l.text, lx, ly);
    }
  }

  /** Screen position (0..1) of an art-pixel point — used to centre transitions on the hero. */
  toScreen(ax: number, ay: number, w: number, h: number) {
    return { x: ((ax - this.camX) * this.scale) / w, y: ((ay - this.camY) * this.scale) / h };
  }
}
