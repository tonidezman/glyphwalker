import { rng } from '../core/util';
import { P } from './spriteData';
import type { MusicName } from '../audio';

export const TILE = 16;

export interface Theme {
  id: string;
  grass: [string, string, string]; // base, dark, light
  flowers: string[];
  path: [string, string, string];
  /** `text`: a sea of raw text, where glyph strokes drift instead of waves (the Undertext). */
  liquid: { base: string; dark: string; light: string; foam: string; lava?: boolean; text?: boolean };
  bank: [string, string];
  rock: { top: string; light: string; face: string; dark: string };
  floor: [string, string, string];
  mire: [string, string, string];
  tree: Record<string, string>;
  /** multiply tint laid over the whole scene */
  ambient: string;
  vignette: number;
  particles: 'pollen' | 'leaf' | 'spore' | 'ember' | 'mote' | 'firefly';
  music: MusicName;
  sky: [string, string];
  hills: [string, string];
}

export const THEMES: Record<string, Theme> = {
  meadow: {
    id: 'meadow',
    grass: ['#4bb466', '#38995a', '#74d37c'],
    flowers: [P.white, P.yellow, P.pink],
    path: ['#dbb682', '#bd9364', '#eed3a0'],
    liquid: { base: '#3d82dc', dark: '#3066bf', light: '#86cbf9', foam: '#e1f6ff' },
    bank: ['#8d6c4d', '#6d513d'],
    rock: { top: '#93a6b8', light: '#b9cad7', face: '#62748c', dark: '#3d4864' },
    floor: ['#aab6c2', '#8a98a8', '#c8d3db'],
    mire: ['#7a5a6a', '#5c4054', '#a08090'],
    tree: {},
    ambient: '#fff6e6',
    vignette: 0.28,
    particles: 'pollen',
    music: 'hamlet',
    sky: ['#6fc3f5', '#c8ecf9'],
    hills: ['#4bb466', '#38995a'],
  },
  forest: {
    id: 'forest',
    grass: ['#2f8f5c', '#237a52', '#4dac6a'],
    flowers: [P.cyan, P.white, P.yellow],
    path: ['#b08c62', '#8f6e4c', '#c9a87c'],
    liquid: { base: '#2c72b4', dark: '#225a96', light: '#6db8e8', foam: '#cdeefb' },
    bank: ['#6f5540', '#523d30'],
    rock: { top: '#7d93a3', light: '#a3b8c4', face: '#536578', dark: '#35405a' },
    floor: ['#93a3ae', '#768896', '#b3c2ca'],
    mire: ['#6b5368', '#4d3a52', '#927a94'],
    tree: { n: '#2a9a58', l: '#84d97c', e: '#145540' },
    ambient: '#d8f0d6',
    vignette: 0.42,
    particles: 'leaf',
    music: 'forest',
    sky: ['#2f7f8a', '#9fd8b8'],
    hills: ['#237a52', '#145540'],
  },
  swamp: {
    id: 'swamp',
    grass: ['#3f7364', '#305e56', '#5f977a'],
    flowers: [P.pink, P.cyan, P.lime],
    path: ['#8c7d68', '#6e6152', '#a89a82'],
    liquid: { base: '#2b5863', dark: '#204651', light: '#56958f', foam: '#a5d4bc' },
    bank: ['#4f4a44', '#3a3634'],
    rock: { top: '#6f7f8c', light: '#93a3ad', face: '#4a5868', dark: '#2f3850' },
    floor: ['#7f8f98', '#66757f', '#9dadb4'],
    mire: ['#6d4b70', '#51365a', '#9672a4'],
    tree: { n: '#5a8470', l: '#a3c490', e: '#2e504a' },
    ambient: '#cfd6ee',
    vignette: 0.5,
    particles: 'spore',
    music: 'mire',
    sky: ['#2a3a5a', '#6a8a90'],
    hills: ['#305e56', '#204651'],
  },
  peaks: {
    id: 'peaks',
    grass: ['#5f5c76', '#4c4963', '#7c7894'],
    flowers: [P.orange, P.yellow, P.red],
    path: ['#8c849c', '#6f6880', '#a9a2b8'],
    liquid: { base: '#ea6430', dark: '#b13e53', light: '#ffcd75', foam: '#fff2b8', lava: true },
    bank: ['#3a3650', '#24213a'],
    rock: { top: '#4c4862', light: '#6c6886', face: '#302d46', dark: '#1a1c2c' },
    floor: ['#7a7690', '#5f5b76', '#9a96b0'],
    mire: ['#5a3a4a', '#40283a', '#805868'],
    tree: { n: '#6c4c54', l: '#a3746c', e: '#3b2b36' },
    ambient: '#ffe2d2',
    vignette: 0.5,
    particles: 'ember',
    music: 'peaks',
    sky: ['#2a1a3a', '#b13e53'],
    hills: ['#302d46', '#1a1c2c'],
  },
  /* ---------- Act II ---------- */
  // the Scriptorium: plank floors, red runners, ink for water, candlelight
  scriptorium: {
    id: 'scriptorium',
    grass: ['#5d7a4a', '#4a6340', '#7a9a5a'],
    flowers: [P.white, P.yellow, P.pink],
    path: ['#9a3c3c', '#74282e', '#b8584c'],
    liquid: { base: '#1c1f3a', dark: '#141629', light: '#4a4f8a', foam: '#8a90d0' },
    bank: ['#3a2e2a', '#2a201e'],
    rock: { top: '#4a3a35', light: '#6a5548', face: '#3a2a28', dark: '#21181a' },
    floor: ['#a0703f', '#7f5530', '#c08a50'],
    mire: ['#5a3a4a', '#40283a', '#805868'],
    tree: { n: '#3f7a4a', l: '#6aa060', e: '#1f4a30' },
    ambient: '#ffe8cc',
    vignette: 0.45,
    particles: 'mote',
    music: 'scriptorium',
    sky: ['#2a1e30', '#6a4a40'],
    hills: ['#3a2a28', '#21181a'],
  },
  // the Tally Shore: sand, surf and palms
  shore: {
    id: 'shore',
    grass: ['#e3c886', '#cdb06c', '#f2e0aa'],
    flowers: [P.white, P.pink, P.orange],
    path: ['#a07a50', '#805a38', '#c09a68'],
    liquid: { base: '#2f8fb0', dark: '#22709a', light: '#7fd0e8', foam: '#e8f8ff' },
    bank: ['#c8a868', '#a88850'],
    rock: { top: '#b09070', light: '#d0b090', face: '#806048', dark: '#503828' },
    floor: ['#c8b090', '#a89070', '#e0caa8'],
    mire: ['#8a7a5a', '#6a5a40', '#a89a78'],
    tree: { n: '#3a9a5a', l: '#7ad07a', e: '#1f6a40' },
    ambient: '#fff4e0',
    vignette: 0.22,
    particles: 'pollen',
    music: 'shore',
    sky: ['#7ac8f0', '#f8e8c0'],
    hills: ['#e3c886', '#cdb06c'],
  },
  // the Echo Vale: a meadow by moonlight, fireflies over the hedges
  vale: {
    id: 'vale',
    grass: ['#2e5a4a', '#244a40', '#3f7a5a'],
    flowers: [P.cyan, P.white, P.pink],
    path: ['#6a6a7a', '#545466', '#8a8a9a'],
    liquid: { base: '#1f3a5a', dark: '#162c48', light: '#4a7aa8', foam: '#a8d0f0' },
    bank: ['#3a4a48', '#2a3634'],
    rock: { top: '#4a5a6a', light: '#6a7a8a', face: '#34404e', dark: '#1e2632' },
    floor: ['#5a6474', '#474f5e', '#727c8c'],
    mire: ['#4a4060', '#383050', '#6a6088'],
    tree: { n: '#2a6a4a', l: '#4a9a6a', e: '#143a2a' },
    ambient: '#b8c8f0',
    vignette: 0.55,
    particles: 'firefly',
    music: 'vale',
    sky: ['#10142e', '#2e3a6a'],
    hills: ['#1e3a34', '#142a28'],
  },
  // Lantern Lake: dusk, deep water, a lighthouse
  lake: {
    id: 'lake',
    grass: ['#4a7a5a', '#3a6a4e', '#6a9a6a'],
    flowers: [P.yellow, P.orange, P.white],
    path: ['#a08a6a', '#806a4e', '#c0aa88'],
    liquid: { base: '#244a78', dark: '#1a3a62', light: '#5a8ac8', foam: '#c8e0ff' },
    bank: ['#5a4a3a', '#40342a'],
    rock: { top: '#6a6a7a', light: '#8a8a9a', face: '#4a4a5a', dark: '#2a2a3a' },
    floor: ['#9a8a7a', '#7a6a5a', '#b8a898'],
    mire: ['#5a4a6a', '#40344e', '#7a6a8a'],
    tree: { n: '#2e6a4a', l: '#5a9a5a', e: '#1a4a32' },
    ambient: '#ffd8b0',
    vignette: 0.45,
    particles: 'firefly',
    music: 'lake',
    sky: ['#2a2a5a', '#e08a5a'],
    hills: ['#2a3a4a', '#1a2a3a'],
  },
  // the Hive: wax walls, comb floors, rivers of honey
  hive: {
    id: 'hive',
    grass: ['#d39a3c', '#b8802e', '#ecba5c'],
    flowers: [P.yellow, P.orange, P.white],
    path: ['#c08a3a', '#9a6a28', '#e0aa58'],
    liquid: { base: '#e09a28', dark: '#b8701a', light: '#ffd070', foam: '#fff0b0' },
    bank: ['#8a5a20', '#6a4418'],
    rock: { top: '#e8c060', light: '#f8e090', face: '#b88a30', dark: '#7a5418' },
    floor: ['#d8a850', '#b88838', '#f0c870'],
    mire: ['#a8702a', '#885418', '#c89048'],
    tree: { n: '#c8a030', l: '#f0d060', e: '#8a6a18' },
    ambient: '#fff0c8',
    vignette: 0.4,
    particles: 'pollen',
    music: 'hive',
    sky: ['#6a3a10', '#f0b040'],
    hills: ['#b88030', '#7a5418'],
  },
  // the Cipher Archive: a vault of stone and ink at night
  archive: {
    id: 'archive',
    grass: ['#4a5a5a', '#3a4848', '#5a6e6e'],
    flowers: [P.cyan, P.pink, P.white],
    path: ['#3a3a6a', '#2a2a50', '#5050a0'],
    liquid: { base: '#161830', dark: '#0e1022', light: '#40448a', foam: '#8088d0' },
    bank: ['#2a2a3a', '#1a1a2a'],
    rock: { top: '#3e3a52', light: '#5a5672', face: '#2a2638', dark: '#14121e' },
    floor: ['#6a6880', '#545268', '#858399'],
    mire: ['#4a3a5a', '#342846', '#6a5a7a'],
    tree: { n: '#3a5a5a', l: '#5a7a7a', e: '#1e3434' },
    ambient: '#c8c0f0',
    vignette: 0.55,
    particles: 'mote',
    music: 'archive',
    sky: ['#0e0e22', '#3a2a5a'],
    hills: ['#2a2638', '#14121e'],
  },
  /* ---------- Act III, the Undertext: the hub's track, one per hall (src/audio/act3) ---------- */
  // the hub: the raw page under the world, a sea of loose text, slate floors ruled like paper
  undertext: {
    id: 'undertext',
    grass: ['#3a4a6a', '#2e3c58', '#4e6084'],
    flowers: [P.cyan, P.white, P.sky],
    path: ['#3a3a5a', '#2a2a46', '#4a4a72'],
    liquid: { base: '#101830', dark: '#0a1024', light: '#3a6aa8', foam: '#8ac8f0', text: true },
    bank: ['#1e2438', '#141a2a'],
    rock: { top: '#2a3048', light: '#3e4666', face: '#1c2236', dark: '#10141f' },
    floor: ['#2c3450', '#222842', '#3c4668'],
    mire: ['#3a2a4a', '#2a1e38', '#5a4a6a'],
    tree: { n: '#2a4a6a', l: '#4a7aa0', e: '#16304a' },
    ambient: '#c8d4ff',
    vignette: 0.55,
    particles: 'mote',
    music: 'undertext',
    sky: ['#05060f', '#1a2448'],
    hills: ['#1c2236', '#10141f'],
  },
  // the Lattice: a violet cave strung with silver
  lattice: {
    id: 'lattice',
    grass: ['#4a3e5e', '#3a3050', '#5e5078'],
    flowers: [P.white, P.lgray, P.pink],
    path: ['#5a4a6e', '#463a58', '#6e5e86'],
    liquid: { base: '#140f22', dark: '#0c0816', light: '#4a3a7a', foam: '#9a8ac8', text: true },
    bank: ['#2a2238', '#1c1626'],
    rock: { top: '#3a3248', light: '#544a66', face: '#2a2436', dark: '#18141f' },
    floor: ['#4a3e5e', '#3a3050', '#5e5078'],
    mire: ['#4a3a5a', '#382a48', '#6a5a7a'],
    tree: { n: '#5a4a7a', l: '#8a7aaa', e: '#2e2444' },
    ambient: '#e0d4ff',
    vignette: 0.5,
    particles: 'mote',
    music: 'select',
    sky: ['#0c0816', '#3a2a5a'],
    hills: ['#2a2436', '#18141f'],
  },
  // the Burrows: tunnels of packed earth, an underground river
  burrows: {
    id: 'burrows',
    grass: ['#6a5a3a', '#564830', '#82704a'],
    flowers: [P.yellow, P.tan, P.white],
    path: ['#8a6a48', '#6e5238', '#a4845c'],
    liquid: { base: '#2a4a5a', dark: '#1e3846', light: '#5a8aa0', foam: '#a8d0dc' },
    bank: ['#4a3626', '#34261a'],
    rock: { top: '#5a4232', light: '#74583f', face: '#3e2c22', dark: '#241812' },
    floor: ['#7a5a3e', '#5e4430', '#946e4c'],
    mire: ['#5a4a3a', '#44362a', '#78644e'],
    tree: { n: '#5a6a3a', l: '#8a9a5a', e: '#34401e' },
    ambient: '#ffe8cc',
    vignette: 0.55,
    particles: 'spore',
    music: 'range',
    sky: ['#1a120c', '#5a4232'],
    hills: ['#3e2c22', '#241812'],
  },
  // the Hall of Masks: a theatre of teal boards and plum walls
  masks: {
    id: 'masks',
    grass: ['#3a5a5a', '#2c4848', '#4e7474'],
    flowers: [P.pink, P.yellow, P.white],
    path: ['#5a3a5a', '#462c46', '#744e74'],
    liquid: { base: '#1a2a3a', dark: '#121e2c', light: '#4a6a8a', foam: '#a0c0e0' },
    bank: ['#2c2a3a', '#1e1c2a'],
    rock: { top: '#4a2a4a', light: '#6a3e6a', face: '#341e34', dark: '#1e101e' },
    floor: ['#3a5a5a', '#2c4848', '#4e7474'],
    mire: ['#4a3a5a', '#382a48', '#6a5a7a'],
    tree: { n: '#3a6a6a', l: '#5a9a9a', e: '#1e3e3e' },
    ambient: '#ffd8f0',
    vignette: 0.5,
    particles: 'firefly',
    music: 'substitute',
    sky: ['#1e101e', '#4a2a4a'],
    hills: ['#341e34', '#1e101e'],
  },
  // the Wide Marsh: reeds, boardwalks, still green water
  marsh: {
    id: 'marsh',
    grass: ['#3f6a44', '#30563a', '#5a8a5a'],
    flowers: [P.yellow, P.white, P.lime],
    path: ['#7a6a48', '#5e5238', '#94845c'],
    liquid: { base: '#2a4a3a', dark: '#1e3a2c', light: '#5a8a6a', foam: '#a8d0b0' },
    bank: ['#3a4a2a', '#2a361e'],
    rock: { top: '#3a4a3a', light: '#526652', face: '#283428', dark: '#161e16' },
    floor: ['#6a5a3e', '#544630', '#84724e'],
    mire: ['#4a5a3a', '#38462c', '#6a7a52'],
    tree: { n: '#3a7a4a', l: '#6aaa6a', e: '#1e4a2a' },
    ambient: '#e0ffe0',
    vignette: 0.45,
    particles: 'spore',
    music: 'global',
    sky: ['#16261e', '#4a6a4a'],
    hills: ['#283428', '#161e16'],
  },
  // the Foundry: iron floors over a river of melt
  foundry: {
    id: 'foundry',
    grass: ['#5a4a42', '#463a34', '#72605a'],
    flowers: [P.orange, P.yellow, P.red],
    path: ['#7a5a42', '#5e4432', '#946e52'],
    liquid: { base: '#ea6430', dark: '#b13e53', light: '#ffcd75', foam: '#fff2b8', lava: true },
    bank: ['#3a2c26', '#2a1e1a'],
    rock: { top: '#4a3a34', light: '#66524a', face: '#342824', dark: '#1e1614' },
    floor: ['#6a5a52', '#544640', '#847268'],
    mire: ['#5a3a3a', '#442a2a', '#785050'],
    tree: { n: '#6a5a4a', l: '#9a8a6a', e: '#3a2e24' },
    ambient: '#ffe0c8',
    vignette: 0.5,
    particles: 'ember',
    music: 'normal',
    sky: ['#1e1210', '#b13e53'],
    hills: ['#342824', '#1e1614'],
  },
  // the Core: a blank white page over black nothing, where the Overwriter has already been (the hub's track plays on
  // here; the Overwriter's own is the fight's)
  core: {
    id: 'core',
    grass: ['#c8ccd8', '#a8acbc', '#e4e6ee'],
    flowers: [P.red, P.white, P.lgray],
    path: ['#b8bccc', '#9a9eb0', '#d8dce8'],
    liquid: { base: '#06060c', dark: '#020206', light: '#2a2a44', foam: '#6a6a9a', text: true },
    bank: ['#1a1a24', '#101018'],
    rock: { top: '#22222e', light: '#383848', face: '#16161e', dark: '#0a0a10' },
    floor: ['#d8dce8', '#b8bccc', '#eef0f6'],
    mire: ['#4a4a5a', '#36364a', '#6a6a7a'],
    tree: { n: '#4a4a5a', l: '#7a7a8a', e: '#26263a' },
    ambient: '#f0eeff',
    vignette: 0.6,
    particles: 'ember',
    music: 'undertext',
    sky: ['#020206', '#22222e'],
    hills: ['#16161e', '#0a0a10'],
  },
};

class Painter {
  readonly c: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly r: () => number;
  constructor(seed: number, w = TILE, h = TILE) {
    this.c = document.createElement('canvas');
    this.c.width = w;
    this.c.height = h;
    this.ctx = this.c.getContext('2d')!;
    this.r = rng(seed);
  }
  fill(col: string) {
    this.rect(0, 0, this.c.width, this.c.height, col);
  }
  rect(x: number, y: number, w: number, h: number, col: string) {
    this.ctx.fillStyle = col;
    this.ctx.fillRect(x, y, w, h);
  }
  px(x: number, y: number, col: string) {
    this.rect(((x % TILE) + TILE) % TILE, ((y % TILE) + TILE) % TILE, 1, 1, col);
  }
  ri(n: number) {
    return Math.floor(this.r() * n);
  }
  speck(n: number, col: string) {
    for (let i = 0; i < n; i++) this.px(this.ri(TILE), this.ri(TILE), col);
  }
  alpha(a: number) {
    this.ctx.globalAlpha = a;
  }
}

function grass(p: Painter, t: Theme) {
  const [base, dark, light] = t.grass;
  p.fill(base);
  for (let i = 0; i < 5; i++) {
    const x = p.ri(15);
    const y = 1 + p.ri(14);
    p.px(x, y, dark);
    p.px(x + 1, y - 1, dark);
  }
  p.speck(4, dark);
  for (let i = 0; i < 3; i++) {
    const x = p.ri(15);
    const y = 1 + p.ri(14);
    p.px(x, y, light);
    p.px(x, y - 1, light);
  }
  p.speck(3, light);
}

function slabShape(p: Painter, top: string, hi: string, side: string, edge: string) {
  // shadow
  p.alpha(0.35);
  p.rect(2, 14, 12, 1, P.night);
  p.rect(1, 13, 14, 1, P.night);
  p.alpha(1);
  // side (gives the stone some height)
  p.rect(1, 3, 14, 10, edge);
  p.rect(2, 13, 12, 1, edge);
  p.rect(2, 11, 12, 2, side);
  p.rect(1, 10, 14, 2, side);
  // top face
  p.rect(2, 1, 12, 10, top);
  p.rect(1, 2, 14, 8, top);
  // highlight & outline corners
  p.rect(3, 1, 10, 1, hi);
  p.rect(1, 3, 1, 5, hi);
  p.px(2, 2, hi);
}

export class TileSet {
  private tiles = new Map<string, HTMLCanvasElement[]>();
  constructor(readonly theme: Theme) {
    this.build();
  }

  get(name: string, variant = 0): HTMLCanvasElement {
    const list = this.tiles.get(name);
    if (!list) throw new Error(`no tile ${name}`);
    return list[variant % list.length];
  }

  count(name: string) {
    return this.tiles.get(name)?.length ?? 0;
  }

  private add(name: string, n: number, paint: (p: Painter, i: number) => void, seedBase = 1) {
    const list: HTMLCanvasElement[] = [];
    for (let i = 0; i < n; i++) {
      const p = new Painter(seedBase * 1000 + i * 77 + name.length * 13 + name.charCodeAt(0));
      paint(p, i);
      list.push(p.c);
    }
    this.tiles.set(name, list);
  }

  private build() {
    const t = this.theme;
    const [gBase, gDark, gLight] = t.grass;

    this.add('grass', 4, (p) => grass(p, t));

    this.add('flowers', 3, (p, i) => {
      grass(p, t);
      for (let f = 0; f < 2 + (i % 2); f++) {
        const x = 2 + p.ri(11);
        const y = 2 + p.ri(11);
        const col = t.flowers[(i + f) % t.flowers.length];
        p.px(x, y - 1, col);
        p.px(x - 1, y, col);
        p.px(x + 1, y, col);
        p.px(x, y + 1, col);
        p.px(x, y, P.yellow === col ? P.orange : P.yellow);
      }
    });

    this.add('tall', 2, (p) => {
      grass(p, t);
      for (let i = 0; i < 7; i++) {
        const x = 1 + p.ri(14);
        const y = 4 + p.ri(11);
        const col = i % 2 ? gLight : gDark;
        p.rect(x, y - 3, 1, 4, col);
        p.px(x + (i % 2 ? 1 : -1), y - 4, col);
      }
    });

    this.add('path', 3, (p) => {
      const [base, dark, light] = t.path;
      p.fill(base);
      p.speck(7, dark);
      p.speck(6, light);
      for (let i = 0; i < 2; i++) {
        const x = 1 + p.ri(12);
        const y = 2 + p.ri(12);
        p.rect(x, y, 2, 1, light);
        p.rect(x, y + 1, 2, 1, dark);
      }
    });

    this.add('floor', 3, (p, i) => {
      const [base, dark, light] = t.floor;
      p.fill(base);
      p.rect(0, 7, 16, 1, dark);
      p.rect(0, 15, 16, 1, dark);
      p.rect(7, 0, 1, 7, dark);
      p.rect(3 + (i % 2) * 2, 8, 1, 7, dark);
      p.rect(12, 8, 1, 7, dark);
      p.rect(0, 0, 7, 1, light);
      p.rect(8, 0, 8, 1, light);
      p.rect(0, 8, 3, 1, light);
      p.speck(5, light);
      p.speck(4, dark);
    });

    // liquid: 4 animation frames of drifting highlights
    this.add('liquid', 4, (p, f) => {
      const L = t.liquid;
      p.fill(L.base);
      const dashes: [number, number, number][] = [
        [1, 2, 4],
        [9, 5, 3],
        [4, 9, 5],
        [11, 12, 3],
        [0, 14, 2],
      ];
      for (const [x, y, w] of dashes) {
        for (let i = 0; i < w; i++) p.px(x + i + f * 2, y, L.light);
        for (let i = 0; i < w - 1; i++) p.px(x + i + 6 - f, y + 2, L.dark);
      }
      if (L.text) {
        // loose letters drifting in the raw text: short strokes and ticks, a few of them lit
        const strokes: [number, number][] = [
          [2, 3],
          [10, 2],
          [6, 8],
          [13, 11],
          [3, 13],
        ];
        strokes.forEach(([x, y], i) => {
          const sx = (x + f * (i % 2 ? 1 : -1) + 16) % 16;
          p.rect(sx, y, 2, 1, i === f ? L.foam : L.light);
          if (i % 2) p.px(sx, y - 1, L.light);
          else p.px(sx + 1, y + 1, L.dark);
        });
      }
      if (L.lava) {
        // molten blobs that pulse
        const blobs: [number, number][] = [
          [4, 4],
          [12, 9],
          [7, 13],
        ];
        blobs.forEach(([x, y], i) => {
          const s = (f + i) % 4;
          if (s === 0) return;
          p.rect(x - 1, y, 3, 1, L.light);
          if (s >= 2) p.rect(x, y - 1, 1, 3, L.light);
          if (s === 3) p.px(x, y, L.foam);
        });
      }
    }, 7);

    this.add('mire', 3, (p, f) => {
      const [base, dark, light] = t.mire;
      p.fill(base);
      const pr = rng(99);
      for (let i = 0; i < 6; i++) {
        const x = Math.floor(pr() * 14);
        const y = Math.floor(pr() * 14);
        p.rect(x, y, 3, 1, dark);
        p.rect(x + 1, y + 1, 2, 1, dark);
      }
      const bubbles: [number, number][] = [
        [4, 5],
        [11, 10],
        [7, 13],
      ];
      bubbles.forEach(([x, y], i) => {
        const s = (f + i) % 3;
        if (s === 1) p.px(x, y, light);
        if (s === 2) {
          p.rect(x - 1, y - 1, 3, 1, light);
          p.px(x - 1, y, light);
          p.px(x + 1, y, light);
          p.rect(x - 1, y + 1, 3, 1, dark);
        }
      });
    }, 3);

    this.add('rock', 3, (p) => {
      const R = t.rock;
      p.fill(R.top);
      p.speck(6, R.light);
      p.speck(5, R.face);
      const x = 2 + p.ri(9);
      const y = 3 + p.ri(8);
      p.rect(x, y, 3, 1, R.face);
      p.rect(x + 2, y + 1, 2, 1, R.face);
      p.px(x + 3, y + 2, R.face);
    });

    this.add('rockFront', 3, (p) => {
      const R = t.rock;
      p.fill(R.top);
      p.speck(4, R.light);
      p.rect(0, 7, 16, 9, R.face);
      p.rect(0, 7, 16, 1, R.light);
      p.rect(0, 15, 16, 1, R.dark);
      for (let i = 0; i < 4; i++) {
        const x = 1 + p.ri(14);
        p.rect(x, 9 + p.ri(3), 1, 3 + p.ri(3), R.dark);
      }
      p.speck(3, R.top);
      p.rect(0, 7, 16, 1, R.light);
    });

    this.add('bridge', 1, (p) => {
      p.fill(P.brown);
      for (let x = 0; x < 16; x += 4) p.rect(x, 0, 1, 16, P.dbrown);
      p.rect(0, 0, 16, 2, P.dbrown);
      p.rect(0, 14, 16, 2, P.dbrown);
      p.rect(0, 2, 16, 1, P.tan);
      p.speck(6, P.tan);
    });

    this.add('roof', 2, (p, i) => {
      const main = '#c4553f';
      const dark = '#8f3344';
      const light = '#e58a62';
      p.fill(main);
      for (let y = 3; y < 16; y += 4) {
        p.rect(0, y, 16, 1, dark);
        const off = ((y - 3) / 4 + i) % 2 ? 0 : 4;
        for (let x = off; x < 16; x += 8) p.rect(x, y - 3, 1, 3, dark);
        p.rect(0, y + 1, 16, 1, light);
      }
    });

    this.add('roofEdge', 1, (p) => {
      const main = '#c4553f';
      const dark = '#8f3344';
      p.fill(main);
      p.rect(0, 0, 16, 3, '#e58a62');
      p.rect(0, 3, 16, 1, dark);
      for (let x = 2; x < 16; x += 8) p.rect(x, 4, 1, 3, dark);
      p.rect(0, 7, 16, 1, dark);
      p.rect(0, 8, 16, 1, '#e58a62');
      for (let x = 6; x < 16; x += 8) p.rect(x, 9, 1, 3, dark);
      p.rect(0, 12, 16, 1, dark);
      p.rect(0, 13, 16, 3, P.dbrown);
    });

    const wall = (p: Painter) => {
      p.fill('#ead9b4');
      p.speck(8, '#d8c49a');
      p.rect(0, 0, 16, 2, P.brown);
      p.rect(0, 13, 16, 3, '#8a7a6a');
      p.rect(0, 13, 16, 1, '#6a5a50');
    };
    this.add('wall', 1, (p) => {
      wall(p);
      p.rect(0, 2, 1, 11, P.brown);
      p.rect(15, 2, 1, 11, P.brown);
    });
    this.add('door', 1, (p) => {
      wall(p);
      p.rect(3, 3, 10, 13, P.dbrown);
      p.rect(4, 4, 8, 12, P.brown);
      p.rect(4, 4, 8, 1, P.tan);
      p.rect(7, 4, 1, 12, P.dbrown);
      p.px(10, 10, P.yellow);
      p.px(10, 11, P.orange);
    });
    this.add('window', 1, (p) => {
      wall(p);
      p.rect(3, 4, 10, 8, P.dbrown);
      p.rect(4, 5, 8, 6, '#7ec8f0');
      p.rect(4, 5, 8, 2, '#c8ecff');
      p.rect(7, 5, 2, 6, P.dbrown);
      p.rect(4, 8, 8, 1, P.dbrown);
      p.rect(2, 12, 12, 1, P.brown);
    });

    this.add('fence', 2, (p) => {
      grass(p, t);
      p.alpha(0.25);
      p.rect(1, 14, 14, 1, P.night);
      p.alpha(1);
      p.rect(0, 6, 16, 2, P.tan);
      p.rect(0, 8, 16, 1, P.brown);
      p.rect(0, 10, 16, 2, P.tan);
      p.rect(0, 12, 16, 1, P.brown);
      for (const x of [2, 11]) {
        p.rect(x, 3, 3, 11, P.tan);
        p.rect(x + 2, 3, 1, 11, P.brown);
        p.rect(x, 3, 3, 1, '#ecd0a0');
        p.rect(x, 14, 3, 1, P.dbrown);
      }
    });

    // fences running north-south, and the stubs that join a horizontal run to one
    this.add('fenceV', 2, (p) => {
      grass(p, t);
      p.alpha(0.25);
      p.rect(9, 0, 2, 16, P.night);
      p.alpha(1);
      p.rect(6, 0, 3, 16, P.tan);
      p.rect(8, 0, 1, 16, P.brown);
      for (const y of [3, 8, 13]) p.rect(6, y, 2, 1, '#ecd0a0');
    });
    this.add('fenceN', 1, (p) => {
      p.rect(6, 0, 3, 6, P.tan);
      p.rect(8, 0, 1, 6, P.brown);
    });
    this.add('fenceS', 1, (p) => {
      p.rect(6, 13, 3, 3, P.tan);
      p.rect(8, 13, 1, 3, P.brown);
    });

    // rune-stones (transparent corners; drawn over whatever lies beneath)
    this.add('slab', 2, (p, i) => {
      slabShape(p, '#cfd9e0', '#f1f6f8', '#93a4b3', '#4f5e75');
      p.speck(3, '#b5c2cc');
      if (i) p.rect(10, 7, 2, 1, '#b5c2cc');
    });
    this.add('slabHot', 3, (p, f) => {
      slabShape(p, '#3c2a36', '#5a3a44', '#251a26', '#140f18');
      const cracks: [number, number][] = [
        [3, 3],
        [4, 4],
        [11, 3],
        [12, 4],
        [12, 8],
        [3, 8],
        [4, 9],
        [10, 9],
      ];
      cracks.forEach(([x, y], i) => p.px(x, y, (i + f) % 3 === 0 ? P.yellow : (i + f) % 3 === 1 ? P.orange : P.red));
      p.rect(2, 11, 12, 1, f === 1 ? P.orange : P.red);
    });
    // a script room's raised stone (a capital): a block standing proud of the floor, a wall
    this.add('slabRaised', 2, (p, i) => {
      p.alpha(0.4);
      p.rect(1, 14, 14, 2, P.night);
      p.alpha(1);
      p.rect(1, 1, 14, 14, '#3d4a63');
      p.rect(1, 9, 14, 5, '#2a3348');
      p.rect(2, 0, 12, 10, '#e6edf2');
      p.rect(1, 1, 14, 8, '#e6edf2');
      p.rect(2, 0, 12, 1, '#ffffff');
      p.rect(1, 1, 1, 7, '#ffffff');
      p.rect(1, 9, 14, 1, '#93a4b3');
      p.speck(3, '#c8d3db');
      if (i) p.rect(11, 6, 2, 1, '#c8d3db');
      p.rect(0, 14, 16, 1, '#1c2236');
    });
    // a door word: SHUT stands as planks on the stone, OPEN as a lit threshold
    this.add('doorShut', 1, (p) => {
      p.alpha(0.4);
      p.rect(1, 14, 14, 2, P.night);
      p.alpha(1);
      p.rect(1, 0, 14, 14, P.dbrown);
      p.rect(2, 1, 12, 8, P.brown);
      for (let x = 4; x < 14; x += 3) p.rect(x, 1, 1, 8, P.dbrown);
      p.rect(2, 2, 12, 1, P.tan);
      p.rect(1, 9, 14, 4, '#3a2a28');
      p.rect(12, 5, 1, 2, P.yellow);
    });
    this.add('doorOpen', 1, (p) => {
      p.rect(1, 1, 2, 14, P.dbrown);
      p.rect(13, 1, 2, 14, P.dbrown);
      p.rect(1, 0, 14, 2, P.brown);
      p.alpha(0.35);
      p.rect(3, 2, 10, 13, P.yellow);
      p.alpha(1);
    });
    this.add('slabPortal', 1, (p) => {
      slabShape(p, '#3d3486', '#6a5fc0', '#28205a', '#16123a');
      for (const [x, y] of [
        [3, 2],
        [12, 2],
        [2, 8],
        [13, 8],
      ]) p.px(x, y, P.cyan);
    });

    // soft edges: grass creeping over paths, banks along liquid
    const edge = (name: string, cols: string[], depthBase: number, foam?: string) => {
      for (const side of ['N', 'S', 'W', 'E']) {
        this.add(`${name}${side}`, 2, (p) => {
          for (let i = 0; i < 16; i++) {
            const d = depthBase + (p.r() < 0.45 ? 1 : 0) + (p.r() < 0.12 ? 1 : 0);
            for (let k = 0; k < d + (foam ? 1 : 0); k++) {
              const col = k < d ? (k === d - 1 && cols[1] ? cols[1] : cols[0]) : foam!;
              if (k >= d && p.r() < 0.35) continue;
              if (side === 'N') p.px(i, k, col);
              else if (side === 'S') p.px(i, 15 - k, col);
              else if (side === 'W') p.px(k, i, col);
              else p.px(15 - k, i, col);
            }
          }
        });
      }
    };
    edge('grassEdge', [gBase, gDark], 1);
    edge('shore', [t.bank[0], t.bank[1]], 2, t.liquid.foam);

    // bookshelves (the Scriptorium's walls): a frame and two rows of spines in every colour
    const spines = [P.red, P.blue, P.green, P.yellow, P.purple, P.teal, P.orange, P.pink, P.tan];
    this.add('shelf', 3, (p) => {
      p.fill(P.dbrown);
      for (const top of [1, 8]) {
        p.rect(1, top, 14, 6, '#2a1a1a');
        for (let x = 1; x < 15; ) {
          const w = 1 + p.ri(2);
          const h = 4 + p.ri(3);
          const col = spines[p.ri(spines.length)];
          p.rect(x, top + 6 - h, w, h, col);
          p.rect(x, top + 6 - h, w, 1, '#f4f4f4');
          p.alpha(0.35);
          p.rect(x + w - 1, top + 6 - h, 1, h, P.night);
          p.alpha(1);
          x += w + (p.r() < 0.2 ? 1 : 0);
        }
        p.rect(0, top + 6, 16, 1, P.brown);
      }
      p.rect(0, 0, 16, 1, P.brown);
      p.rect(0, 15, 16, 1, P.night);
      p.rect(0, 0, 1, 16, P.brown);
      p.rect(15, 0, 1, 16, P.night);
    });

    this.add('void', 1, (p) => p.fill(P.night));
  }
}
