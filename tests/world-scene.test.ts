/**
 * The overworld scene itself, driven headless: a stand-in DOM (no canvas drawing, no layout), a stand-in App
 * whose scene swaps happen when the test says so, and localStorage in memory. Covers what only the scene
 * decides: when the save is written, what a defeat or a fight leaves in storage, chests, prompts, bugs, searches,
 * the status line and the act ending.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '../src/audio';
import { newSave, whenStale, type Dir, type SaveData } from '../src/core/save';
import { setDifficulty, type Difficulty } from '../src/rules';
import { EndingScene } from '../src/ui/ending';
import { DIALOGS } from '../src/world/dialogs';
import { standable } from '../src/world/logic';
import { WorldScene } from '../src/world/scene';
import { heartsText, startVisit } from '../src/world/stakes';

/* ---------- a stand-in DOM ---------- */

/** The stand-ins are loosely typed on purpose: they answer whatever the scene asks of a DOM. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

/** A canvas context that accepts every call (and hands itself back, so gradients and the like work too). */
const ctx: Any = new Proxy(
  {},
  {
    get: (t: Any, p) => (p in t ? t[p] : () => ctx),
    set: (t: Any, p, v) => ((t[p] = v), true),
  },
);

function fakeEl(tag = 'div'): Any {
  const kids: Any[] = [];
  const classes = new Set<string>();
  const t: Any = {
    tagName: tag.toUpperCase(),
    nodeType: 1,
    children: kids,
    childNodes: kids,
    parentNode: null,
    style: {},
    dataset: {},
    className: '',
    textContent: '',
    innerHTML: '',
    width: 16,
    height: 16,
    offsetWidth: 0,
    classList: {
      add: (...c: string[]) => c.forEach((x) => classes.add(x)),
      remove: (...c: string[]) => c.forEach((x) => classes.delete(x)),
      toggle: (c: string, on?: boolean) => ((on ?? !classes.has(c)) ? classes.add(c) : classes.delete(c), classes.has(c)),
      contains: (c: string) => classes.has(c),
    },
    get firstElementChild() {
      return kids[0] ?? null;
    },
    appendChild(n: Any) {
      n.parentNode?.removeChild(n);
      n.parentNode = proxy;
      kids.push(n);
      return n;
    },
    append(...ns: Any[]) {
      for (const n of ns) proxy.appendChild(n);
    },
    removeChild(n: Any) {
      const i = kids.indexOf(n);
      if (i >= 0) kids.splice(i, 1);
      n.parentNode = null;
      return n;
    },
    remove() {
      proxy.parentNode?.removeChild(proxy);
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    getContext: () => ctx,
    toDataURL: () => 'data:,',
  };
  // anything else an element is asked to do (focus, scrollIntoView, setAttribute ...) does nothing
  const proxy: Any = new Proxy(t, {
    get: (o, p) => (p in o ? o[p] : typeof p === 'string' ? () => undefined : undefined),
    set: (o, p, v) => ((o[p] = v), true),
  });
  return proxy;
}

/** Listeners by event type, so a test can hide the tab or close the page. */
type Bus = { on: Map<string, Set<() => void>>; fire(type: string): void };
function bus(): Bus & { addEventListener(t: string, f: () => void): void; removeEventListener(t: string, f: () => void): void } {
  const on = new Map<string, Set<() => void>>();
  return {
    on,
    addEventListener: (t, f) => void (on.get(t) ?? on.set(t, new Set()).get(t)!).add(f),
    removeEventListener: (t, f) => void on.get(t)?.delete(f),
    fire: (t) => on.get(t)?.forEach((f) => f()),
  };
}

class MemoryStorage {
  m = new Map<string, string>();
  /** Every write throws, as a full quota does. */
  broken = false;
  /** Every access throws, as blocked site data does. */
  blocked = false;
  getItem = (k: string) => {
    if (this.blocked) throw new DOMException('blocked', 'SecurityError');
    return this.m.get(k) ?? null;
  };
  setItem = (k: string, v: string) => {
    if (this.blocked) throw new DOMException('blocked', 'SecurityError');
    if (this.broken) throw new DOMException('quota', 'QuotaExceededError');
    this.m.set(k, String(v));
  };
  removeItem = (k: string) => {
    if (this.blocked) throw new DOMException('blocked', 'SecurityError');
    this.m.delete(k);
  };
}

const SAVE_KEY = 'glyphwalker.save.v2';

let storage: MemoryStorage;
let doc: Any;
let win: Any;

beforeEach(() => {
  vi.useFakeTimers();
  storage = new MemoryStorage();
  doc = Object.assign(bus(), {
    visibilityState: 'visible',
    hidden: false,
    body: fakeEl('body'),
    createElement: (tag: string) => fakeEl(tag),
    createDocumentFragment: () => fakeEl('#fragment'),
    getElementById: () => fakeEl('canvas'),
  });
  win = bus();
  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', win);
  // a class, since expect() asks whether what it checks is a Node
  vi.stubGlobal('Node', class { static TEXT_NODE = 3; static ELEMENT_NODE = 1; });
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/* ---------- a stand-in App ---------- */

type BattleEnd = { outcome: 'win' | 'lose' | 'flee'; hp: number; crits: number; keys: number };

/** A scene the stand-in App has moved to (a battle, the title, the ending). */
type Elsewhere = { kind: 'battle' | 'golf' | 'title' | 'ending' | 'adventure'; cfg?: Any };

class Harness {
  scene!: WorldScene;
  /** What is on screen: the world, or somewhere else. */
  current: WorldScene | Elsewhere | null = null;
  /** A transition under way: the scene it lands on. */
  next: WorldScene | Elsewhere | null = null;
  battles: Any[] = [];
  readonly app: Any;

  constructor() {
    const h = this;
    this.app = {
      game: {
        ui: fakeEl('div'),
        get busy() {
          return h.next !== null;
        },
        go(next: Any) {
          h.next = next;
        },
      },
      battle(cfg: Any) {
        h.battles.push(cfg);
        h.app.game.go({ kind: 'battle', cfg });
      },
      golf(cfg: Any) {
        h.app.game.go({ kind: 'golf', cfg });
      },
      title() {
        h.app.game.go({ kind: 'title' });
      },
      ending(save: SaveData) {
        h.app.game.go({ kind: 'ending', cfg: save });
      },
      adventure() {
        h.app.game.go({ kind: 'adventure' });
      },
      noteAchievements() {},
    };
  }

  /** Open the world on this save, as Continue does (storage holds it, as it does when Continue reads it). */
  start(save: SaveData): this {
    if (!storage.blocked) storage.m.set(SAVE_KEY, JSON.stringify(save));
    setDifficulty(save.difficulty);
    this.scene = new WorldScene(this.app, save);
    this.current = this.scene;
    this.scene.enter();
    this.scene.resize(1280, 720);
    return this;
  }

  /** The transition reaches its dark middle: the old scene leaves, the new one enters. */
  swap() {
    const next = this.next;
    if (!next) return;
    this.next = null;
    if (this.current instanceof WorldScene) this.current.exit();
    this.current = next;
    if (next instanceof WorldScene) {
      next.enter();
      next.resize(1280, 720);
    }
  }

  get inWorld(): boolean {
    return this.current === this.scene;
  }

  /** Run the world for a while (frames of 1/60 s), as the game loop does. */
  run(seconds: number) {
    for (let t = 0; t < seconds; t += 1 / 60) {
      if (this.inWorld) this.scene.update(1 / 60);
      vi.advanceTimersByTime(1000 / 60);
    }
  }

  /** Type keys into the world, one at a time, letting each settle. */
  type(keys: string | string[], settle = 0.3) {
    const toks = typeof keys === 'string' ? [...keys] : keys;
    for (const k of toks) {
      this.scene.key(k);
      this.run(settle);
    }
  }

  /** The world's private state, for looking (never for steering). */
  get w(): Any {
    return this.scene as Any;
  }

  get stored(): SaveData | null {
    const raw = storage.m.get(SAVE_KEY);
    return raw ? (JSON.parse(raw) as SaveData) : null;
  }

  /** Finish the battle on screen. */
  endBattle(r: Partial<BattleEnd> & { outcome: BattleEnd['outcome'] }) {
    const b = this.battles[this.battles.length - 1];
    b.onEnd({ hp: 0, crits: 0, keys: 0, ...r });
  }
}

/** A save placed somewhere on a map, in a mode, with whatever else the test needs. */
function saveAt(difficulty: Difficulty, map: string, x: number, y: number, extra: Partial<SaveData> & Record<string, unknown> = {}): SaveData {
  const s = newSave(difficulty);
  return Object.assign(s, { map, x, y, facing: 'down' as const, flags: ['intro', `been:${map}`] }, extra);
}

/** The hamlet as a hero finds it with the garden chest open: the visit began at the spawn, before the chest. */
function hamletAfterChest(difficulty: Difficulty, x: number, y: number, extra: Partial<SaveData> & Record<string, unknown> = {}): SaveData {
  const s = saveAt(difficulty, 'hamlet', x, y, extra);
  const visit = startVisit({ ...s, chests: [], runes: [], scrolls: [...s.scrolls] }, { map: 'hamlet', x: 4, y: 5 });
  return Object.assign(s, { chests: ['hamlet.c'], runes: ['w', 'b', 'e'], scrolls: [...s.scrolls, 'words'], visit }, extra);
}

const toastText = (h: Harness): string => h.w.toasts.el.children.map((c: Any) => c.innerHTML).join(' | ');
const at = (h: Harness) => [h.w.hx, h.w.hy];

describe('the world scene harness', () => {
  it('opens a save and walks', () => {
    const h = new Harness().start(saveAt('medium', 'hamlet', 4, 6));
    h.type('ll');
    expect(at(h)).toEqual([6, 6]);
    // a held h j k l walks at the Fast pace in any world, the ending's "keep exploring" one included
    expect(h.w.walks).toBe(true);
  });
});

describe('a defeat is settled in storage before the screen fades', () => {
  it('a reload while the hero faints (Hardcore) still rewinds the land and wakes him with hearts', () => {
    const h = new Harness().start(hamletAfterChest('hardcore', 22, 15, { hp: 2 }));
    h.scene.key('j'); // into the river: two half-hearts, the last ones
    h.run(0.05);
    expect(h.w.fainting).toBe(true);
    win.fire('pagehide'); // the page goes away while the screen fades
    const stored = h.stored!;
    expect(stored.hp).toBeGreaterThan(0);
    expect(stored.chests).toEqual([]);
    expect(stored.runes).toEqual([]);
    expect([stored.map, stored.x, stored.y]).toEqual(['hamlet', 4, 5]);
    // and the reloaded game is the woken hero, who can be hurt (and fall) again
    const again = new Harness().start(stored);
    expect(again.w.save.hp).toBe(again.w.save.maxHp);
    expect(again.w.save.chests).toEqual([]);
  });

  it('a save left with no hearts (an older build wrote one) loads as the defeat it was', () => {
    const h = new Harness().start(hamletAfterChest('hardcore', 22, 15, { hp: 0 }));
    expect(h.w.save.hp).toBe(h.w.save.maxHp);
    expect(h.w.save.chests).toEqual([]);
    expect(at(h)).toEqual([4, 5]);
    expect(h.stored!.hp).toBe(h.w.save.maxHp);
  });

  it('on Medium a reload during the fade wakes the hero at the entry with half his hearts', () => {
    const h = new Harness().start(hamletAfterChest('medium', 22, 15, { hp: 1 }));
    h.scene.key('j');
    h.run(0.05);
    win.fire('pagehide');
    const stored = h.stored!;
    expect(stored.hp).toBe(Math.ceil(stored.maxHp / 2));
    expect(stored.chests).toEqual(['hamlet.c']);
    expect([stored.x, stored.y]).toEqual([4, 5]);
  });

  it('a page closed in the middle of a fight counts the fight as lost', () => {
    const h = new Harness().start(hamletAfterChest('hardcore', 13, 10, { hp: 2, facing: 'right' }));
    h.type('l', 0.05); // walk into the garden slime
    expect(h.battles.length).toBe(1);
    const again = new Harness().start(h.stored!);
    expect(again.w.save.chests).toEqual([]);
    expect(again.w.save.hp).toBe(again.w.save.maxHp);
    expect(at(again)).toEqual([4, 5]);
    expect(again.stored!.chests).toEqual([]);
  });

  it('after the wake the adventure goes on saving: the woken copy written in the fade is not another tab', () => {
    const stale = vi.fn();
    whenStale(stale);
    try {
      const h = new Harness().start(saveAt('medium', 'hamlet', 22, 15, { hp: 1 }));
      h.scene.key('j'); // into the river: the last half-heart
      h.run(0.05);
      expect(h.w.fainting).toBe(true);
      h.swap(); // the fade's dark middle: the hero wakes, and the save is written again
      h.run(0.5);
      const woke = at(h);
      h.type('ll');
      expect(at(h)).not.toEqual(woke);
      h.type([':', 'w', '<CR>']);
      expect(toastText(h)).toContain('written');
      expect([h.stored!.x, h.stored!.y]).toEqual(at(h));
      expect(stale).not.toHaveBeenCalled();
    } finally {
      whenStale(null);
    }
  });

  it('a fight that ends leaves no trace of itself behind (a flee is written at once)', () => {
    const h = new Harness().start(hamletAfterChest('hardcore', 13, 10, { hp: 2, facing: 'right' }));
    h.type('l', 0.05);
    h.swap();
    h.endBattle({ outcome: 'flee', hp: 2 });
    h.swap();
    const again = new Harness().start(h.stored!);
    expect(again.w.save.chests).toEqual(['hamlet.c']);
    expect(again.w.save.hp).toBe(2);
  });
});

describe('a chest page', () => {
  it('is in the save the moment the chest opens, even if the hero quits at once', () => {
    const h = new Harness().start(saveAt('medium', 'hamlet', 19, 12, { flags: ['intro', 'been:hamlet', 'talk:inserta'] }));
    h.type('j', 0.05);
    h.type('ZZ', 0.05);
    h.run(0.1);
    expect(h.next).toMatchObject({ kind: 'title' });
    h.swap();
    expect(h.stored!.chests).toContain('hamlet.c');
    expect(h.stored!.scrolls).toContain('words');
    vi.advanceTimersByTime(2000);
  });

  it('is not given back by its late card after a Hardcore rewind took the chest back', () => {
    const peaks = saveAt('hardcore', 'peaks', 25, 17, { hp: 2, facing: 'up', runes: ['w', 'b', 'e', 'x', '0', '$', 'f', 't'] });
    Object.assign(peaks, { visit: startVisit(peaks, { map: 'peaks', x: 17, y: 22 }) });
    const h = new Harness().start(peaks);
    h.type('k', 0.15); // the Matching Rune chest
    expect(h.w.save.chests).toContain('peaks.c');
    h.type('h', 0.05); // and straight into the lava
    expect(h.w.fainting).toBe(true);
    h.swap();
    h.run(1.5);
    expect(h.w.save.chests).not.toContain('peaks.c');
    expect(h.w.modal).toBeNull();
    expect(h.w.save.scrolls).not.toContain('match');
    expect(h.stored!.scrolls).not.toContain('match');
  });
});

describe('the save', () => {
  it('is written when the tab is hidden', () => {
    const h = new Harness().start(saveAt('medium', 'hamlet', 4, 6));
    h.type('llll');
    expect(at(h)).toEqual([8, 6]);
    doc.visibilityState = 'hidden';
    doc.fire('visibilitychange');
    expect([h.stored!.x, h.stored!.y]).toEqual([8, 6]);
  });

  it('`:w` owns up when storage refuses the write, and `:q` keeps guarding', () => {
    const h = new Harness().start(saveAt('medium', 'hamlet', 4, 6));
    storage.broken = true;
    h.type('llllllll');
    h.type([':', 'w', '<CR>']);
    expect(toastText(h)).not.toContain('written');
    expect(toastText(h)).toContain('E514');
    h.type([':', 'q', '<CR>']);
    expect(h.next).toBeNull();
    expect(toastText(h)).toContain('E37');
    h.type([':', 'q', '!', '<CR>']);
    expect(h.next).toMatchObject({ kind: 'title' });
  });

  it('a checkpoint in a land this build does not know is dropped, so a defeat wakes at the entry', () => {
    const h = new Harness().start(saveAt('medium', 'hamlet', 22, 15, { hp: 1, checkpoint: { map: 'riverbank', x: 3, y: 4 } }));
    h.scene.key('j');
    h.run(0.05);
    expect(() => h.swap()).not.toThrow();
    expect(h.w.map.id).toBe('hamlet');
    expect(h.w.save.hp).toBeGreaterThan(0);
  });
});

describe('prompts and fights', () => {
  it('a fight that starts while the command line is open closes it', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const h = new Harness().start(saveAt('hard', 'hamlet', 13, 10, { flags: ['intro', 'been:hamlet', 'talk:inserta'] }));
    h.type([':', 'w', 'q'], 0.1);
    h.run(1);
    expect(h.battles.length).toBe(1);
    h.swap();
    h.endBattle({ outcome: 'flee', hp: 6 });
    h.swap();
    expect(h.w.cmd).toBeNull();
    h.type(['<CR>']);
    expect(h.next).toBeNull();
  });
});

describe('roaming bugs and the hero', () => {
  it('a bug never steps onto the tile the hero is landing on', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const h = new Harness().start(saveAt('hardcore', 'hamlet', 12, 10, { flags: ['intro', 'been:hamlet', 'talk:inserta'] }));
    const slime = h.w.map.ents.find((e: Any) => e.id === 'hamlet.g');
    h.run(0.95);
    h.scene.key('l');
    let shared = false;
    for (let t = 0; t < 2 && h.battles.length === 0; t += 1 / 60) {
      h.run(1 / 60);
      if (slime.x === h.w.hx && slime.y === h.w.hy) shared = true;
    }
    expect(shared).toBe(false);
    expect(h.battles.length).toBe(1);
  });

  it('fleeing never puts the hero on the bug that took his old tile', () => {
    const h = new Harness().start(saveAt('medium', 'hamlet', 12, 10));
    h.type('l');
    const slime = h.w.map.ents.find((e: Any) => e.id === 'hamlet.g');
    Object.assign(slime, { x: 12, y: 10 }); // it stepped into the tile he just left
    h.scene.key('h');
    h.scene.update(1 / 60);
    expect(h.battles.length).toBe(1);
    h.swap();
    h.endBattle({ outcome: 'flee', hp: 6 });
    h.swap();
    expect(at(h)).not.toEqual([slime.x, slime.y]);
  });
});

describe('search in the world (Lantern Lake)', () => {
  const lake = (x: number, y: number) => saveAt('medium', 'grep', x, y, { runes: ['w', 'b', 'e', '/'] });

  it('`*` skips the word it picked and finds the twin', () => {
    const h = new Harness().start(lake(7, 16));
    h.type('*', 1);
    expect(at(h)).toEqual([8, 3]);
  });

  it('`#` skips the word under the hero, too', () => {
    const h = new Harness().start(lake(10, 16));
    h.type('#', 1);
    expect(at(h)).toEqual([8, 3]);
  });

  it('`/<CR>` reuses the last offset as well as the last pattern', () => {
    const h = new Harness().start(lake(2, 15));
    h.type(['/', 'm', 'o', 'o', 'n', '/', 'e', '<CR>'], 1);
    expect(at(h)).toEqual([11, 16]);
    h.type(['/', '<CR>'], 1);
    expect(at(h)).toEqual([11, 3]);
    // `//<CR>` is the last pattern with no offset at all
    h.type(['/', '/', '<CR>'], 1);
    expect(at(h)).toEqual([8, 16]);
  });

  it('an offset that lands off the stones says so', () => {
    const h = new Harness().start(lake(3, 15));
    h.type(['/', 'm', 'o', 'o', 'n', '/', 'e', '+', '1', '<CR>'], 0.5);
    expect(at(h)).toEqual([3, 15]);
    expect(toastText(h)).not.toContain('under your feet');
    expect(toastText(h)).toContain('off the stones');
  });

  it('a pattern with nested repeats is refused, and says why (it could freeze the game)', () => {
    const h = new Harness().start(lake(3, 15));
    h.type(['/', ...'\\(m\\+\\)*', '<CR>'], 0.5);
    expect(at(h)).toEqual([3, 15]);
    expect(toastText(h)).toContain('Nested repeats');
  });
});

describe('the act ending', () => {
  const won = () => saveAt('medium', 'peaks', 17, 22, { flags: ['intro', 'been:hamlet', 'act2'], chests: ['hamlet.c'], runes: ['w', 'b', 'e'] });

  function ending(h: Harness, save: SaveData): EndingScene {
    const e = new EndingScene(h.app, save);
    e.enter();
    e.update(2); // past the moment a stray key is ignored
    return e;
  }

  it('Enter goes back to the adventure in hand, even when storage is blocked', () => {
    const h = new Harness();
    storage.blocked = true;
    const save = won();
    ending(h, save).key('<CR>');
    expect(h.next).toBeInstanceOf(WorldScene);
    const world = h.next as Any;
    expect(world.save).toBe(save);
    expect(world.save.chests).toEqual(['hamlet.c']);
  });

  it('a held Enter does not skip it', () => {
    const h = new Harness();
    ending(h, won()).key('<CR>', true);
    expect(h.next).toBeNull();
  });

  it('shows the time played, not the days since setting out', () => {
    const h = new Harness();
    const save = won();
    save.stats.startedAt = Date.now() - 3 * 24 * 3600_000;
    Object.assign(save.stats, { playMs: 90 * 60_000 });
    const e = ending(h, save) as Any;
    // in hours and minutes, as the Profile counts time played (an h:mm 1:30 reads as a minute and a half)
    expect(e.root.innerHTML).toContain('<b>1h 30m</b>');
    expect(e.root.innerHTML).not.toContain('4320m');
    Object.assign(save.stats, { playMs: 7 * 60_000 + 59_000 });
    const short = ending(h, save) as Any;
    expect(short.root.innerHTML).toContain('<b>7m</b>');
  });

  it('play time counts while the world runs (and not while nobody plays)', () => {
    const h = new Harness().start(saveAt('medium', 'hamlet', 4, 6));
    h.type('ll');
    h.run(5);
    const played = (h.w.save.stats.playMs as number) ?? 0;
    expect(played).toBeGreaterThan(5000);
    expect(played).toBeLessThan(6500);
    h.run(600); // ten minutes without a key
    expect(h.w.save.stats.playMs - played).toBeLessThan(121_000);
  });
});

describe('the status line', () => {
  const act2 = () => saveAt('medium', 'grep', 22, 22, { hp: 21, maxHp: 22, flags: ['intro', 'been:grep', 'act2'], runes: ['w', 'b', 'e', '}', 'm', '/', 'q'] });

  it('draws every heart and rune while it fits', () => {
    const h = new Harness().start(act2());
    Object.assign(h.w.status, { scrollWidth: 1280, clientWidth: 1280 });
    h.type('l');
    expect(h.w.status.className).toBe('statusline');
    expect(h.w.status.innerHTML.match(/<img /g)).toHaveLength(11);
    expect(h.w.status.innerHTML).toContain('<kbd class="">h</kbd>');
  });

  it('a line wider than the window is drawn compact: the hearts as a count, no innate h j k l', () => {
    const h = new Harness().start(act2());
    Object.assign(h.w.status, { scrollWidth: 1877, clientWidth: 1280 });
    h.type('l');
    expect(h.w.status.className).toBe('statusline compact');
    expect(h.w.status.innerHTML.match(/<img /g)).toHaveLength(1);
    expect(h.w.status.innerHTML).toContain('<span class="count">10½/11</span>');
    expect(h.w.status.innerHTML).not.toContain('<kbd class="">h</kbd>');
    expect(h.w.status.innerHTML).toContain('<kbd class="">q</kbd>');
    expect(h.w.status.innerHTML).toContain('class="seg pos"');
  });
});

describe(':delmarks', () => {
  const marked = () =>
    saveAt('medium', 'hamlet', 4, 6, {
      runes: ['m'],
      marks: { hamlet: { a: [4, 6], b: [5, 6], c: [6, 6], d: [7, 6] } },
    });

  it('takes a list of marks separated by spaces', () => {
    const h = new Harness().start(marked());
    h.type([':', ...'delmarks a b', '<CR>'], 0.05);
    expect(Object.keys(h.w.save.marks.hamlet).sort()).toEqual(['c', 'd']);
  });

  it('takes a range', () => {
    const h = new Harness().start(marked());
    h.type([':', ...'delmarks a-c', '<CR>'], 0.05);
    expect(Object.keys(h.w.save.marks.hamlet)).toEqual(['d']);
  });

  it('refuses a backward range with E475', () => {
    const h = new Harness().start(marked());
    h.type([':', ...'delm c-a', '<CR>'], 0.05);
    expect(Object.keys(h.w.save.marks.hamlet).sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(toastText(h)).toContain('E475');
  });
});

describe('a lectern in the Undertext', () => {
  const ACT12 = ['w', 'b', 'e', 'x', '0', '$', 'gg', 'G', 'f', 't', '%', '}', 'm', '/', 'q'];
  const below = (x: number, y: number, extra: Partial<SaveData> & Record<string, unknown> = {}) =>
    saveAt('medium', 'undertext', x, y, { facing: 'up', flags: ['intro', 'been:undertext', 'act2', 'act2:told', 'act2:done', 'act3:told'], runes: [...ACT12], ...extra });
  /** Bump the lectern above the hero, and wait for the lectern's code (it is fetched on first use). */
  async function stepUp(h: Harness) {
    h.type('k');
    await vi.dynamicImportSettled();
    h.run(0.1);
  }
  const bridge = ['mend ', 'every', 'line ', 'with ', 'care.'];

  it('the erased bridge comes back with u: in the land, in the save, and underfoot', async () => {
    const h = new Harness().start(below(17, 22));
    await stepUp(h);
    expect(h.w.inscribe?.room.id).toBe('undertext.E');
    expect(h.w.status.className).toContain('lectern');
    h.type('u');
    expect(h.w.map.cells[15][19].glyph).toBe('m');
    expect(h.stored?.['scripts' as keyof SaveData]).toEqual({ 'undertext.E': bridge });
    // the room lies open, at par; but it was solved by an undo, so it is no room solved without undoing anything
    expect(h.w.save.flags.filter((f: string) => f.startsWith('script:undertext.E'))).toEqual(['script:undertext.E', 'script:undertext.E:par']);
    h.type(['<Esc>']);
    expect(h.w.inscribe).toBe(null);
    // the hero walks out onto the stones and across
    h.type('llllkkkkkkk', 0.2);
    expect(at(h)).toEqual([21, 15]);
  });

  it('a room the save remembers lies as it was left, and :e! puts it back as found', async () => {
    const h = new Harness().start(below(17, 22, { scripts: { 'undertext.E': ['x', 'x'] } }));
    expect(h.w.map.cells[15][19].glyph).toBe('x');
    expect(h.w.map.cells[17][19].glyph).toBe(null);
    await stepUp(h);
    h.type([':', 'e', '!', '<CR>'], 0.05);
    expect(h.w.map.cells[17][19].glyph).toBe('l');
    expect(h.stored?.['scripts' as keyof SaveData]).toEqual({ 'undertext.E': bridge });
  });

  it('a rune not found yet is refused by name, and the stones stay as they are', async () => {
    const h = new Harness().start(below(15, 10));
    await stepUp(h);
    expect(h.w.inscribe?.room.id).toBe('undertext.B');
    h.type(['V', 'G', 'u'], 0.05);
    expect(toastText(h)).toContain('Selection Silk');
    expect(h.w.map.cells[3][12]).toMatchObject({ glyph: 'S', wall: true });
    // the knight's fingers never reach the stones either
    h.type(['x'], 0.05);
    expect(h.w.map.cells[3][12].glyph).toBe('S');
  });

  it('with the Selection Silk, a selection lowers the Silk Seal; :q steps back and the adventure goes on', async () => {
    const h = new Harness().start(below(15, 10, { runes: [...ACT12, 'v'] }));
    await stepUp(h);
    h.type(['V', 'j', 'u'], 0.05);
    // two lines lowered of three: the wall still stands, and the room is not open yet
    expect(h.w.save.flags.some((f: string) => f.startsWith('script:undertext.B'))).toBe(false);
    h.type(['u', 'V', 'G', 'u'], 0.05);
    expect(h.w.map.cells[3][12]).toMatchObject({ glyph: 's', wall: false });
    // open now, but with a change taken back and more keys than its par
    expect(h.w.save.flags.filter((f: string) => f.startsWith('script:undertext.B'))).toEqual(['script:undertext.B']);
    h.type([':', 'q', '<CR>'], 0.05);
    expect(h.w.inscribe).toBe(null);
    expect(h.inWorld).toBe(true);
    expect(h.next).toBe(null);
  });

  it("beside a lectern, the world's own command line edits its room", async () => {
    const h = new Harness().start(below(31, 4, { runes: [...ACT12, 'v', ':m'] }));
    h.type([':', ...'1m4', '<CR>'], 0.05);
    await vi.dynamicImportSettled();
    h.run(0.1);
    expect(h.w.map.cells[4][35].glyph).toBe('b');
    expect(h.w.map.cells[1][35].glyph).toBe(null);
    // the command ran, and the hero is back on his feet, ready to walk
    expect(h.w.inscribe).toBe(null);
    h.type(['l'], 0.2);
    expect(at(h)).toEqual([32, 4]);
  });

  it('`v` beside a lectern that answers to selections steps up to it, the selection begun', async () => {
    const h = new Harness().start(below(15, 10, { runes: [...ACT12, 'v'] }));
    h.type(['v'], 0.05);
    await vi.dynamicImportSettled();
    h.run(0.1);
    expect(h.w.inscribe?.room.id).toBe('undertext.B');
    expect(h.w.inscribe?.lectern.mode).toBe('visual');
    h.type(['j', 'j', 'u'], 0.05);
    expect(h.w.map.cells[5][12]).toMatchObject({ glyph: 's', wall: false });
  });

  /** A hero somewhere in Act III with every rune of the three acts (or the ones given). */
  const deep = (map: string, x: number, y: number, extra: Partial<SaveData> & Record<string, unknown> = {}) =>
    saveAt('medium', map, x, y, {
      facing: 'up',
      flags: ['intro', `been:${map}`, 'act2', 'act2:told', 'act2:done', 'act3:told'],
      runes: [...ACT12, 'v', ':m', ':s', ':g', ':norm'],
      ...extra,
    });
  const flagsOf = (h: Harness, room: string): string[] => h.w.save.flags.filter((f: string) => f === `script:${room}` || f.startsWith(`script:${room}:`));
  const linesOf = (h: Harness, room: string): string[] => h.w.map.rooms.find((r: Any) => r.id === room).lines;

  it('a room lies open only once the way through is open: one rung copied of four is no ladder', async () => {
    const h = new Harness().start(deep('burrows', 45, 5));
    await stepUp(h);
    expect(h.w.inscribe?.room.id).toBe('burrows.S');
    h.type([':', ...'1t1', '<CR>'], 0.05);
    h.run(0.5);
    expect(linesOf(h, 'burrows.S')).toEqual(['rung', 'rung', '', '', '']);
    // a dead-end rung is new ground, but the shaft still ends in the water: not open, no par, no achievement
    expect(flagsOf(h, 'burrows.S')).toEqual([]);
    expect(toastText(h)).not.toContain('open');
    h.type([':', ...'1,2t2', '<CR>'], 0.05);
    h.run(0.5);
    expect(flagsOf(h, 'burrows.S')).toEqual(['script:burrows.S', 'script:burrows.S:par', 'script:burrows.S:clean']);
    expect(toastText(h)).toContain('<em>The Shaft</em> lies open.');
  });

  it('a room with a plural name lies open in the plural: the Shutters lie open', async () => {
    const h = new Harness().start(deep('masks', 22, 14));
    await stepUp(h);
    expect(h.w.inscribe?.room.id).toBe('masks.B');
    h.type([':', ...'s/\\<SHUT\\>/OPEN/', '<CR>'], 0.05);
    h.run(0.5);
    expect(flagsOf(h, 'masks.B')).toContain('script:masks.B');
    expect(toastText(h)).toContain('<em>The Shutters</em> lie open.');
  });

  it(':w at a lectern says what it wrote: the adventure, not the room, so :e! still reads the stones as found', async () => {
    const h = new Harness().start(deep('masks', 22, 14));
    await stepUp(h);
    h.type([':', ...'s/\\<SHUT\\>/OPEN/', '<CR>', ':', 'w', '<CR>'], 0.05);
    expect(toastText(h)).toContain('&quot;glyphwalker.sav&quot; written. The stones are not');
    expect(toastText(h)).toContain('as found');
    h.type([':', 'e', '!', '<CR>'], 0.05);
    expect(linesOf(h, 'masks.B')).toEqual(['SHUTTERS SHUT']);
  });

  it('a wrong answer that closes the way is no open room: the Cog Rows with every row turned', async () => {
    const h = new Harness().start(deep('foundry', 24, 11));
    await stepUp(h);
    expect(h.w.inscribe?.room.id).toBe('foundry.C');
    h.type([':', ...'%norm ~', '<CR>'], 0.05);
    h.run(0.5);
    expect(linesOf(h, 'foundry.C')).toEqual(['cOGS', 'NUTS', 'cOGS', 'BOLT', 'cOGS']);
    expect(flagsOf(h, 'foundry.C')).toEqual([]);
    expect(toastText(h)).not.toContain('open');
    // taken back and done right: open, but with a change undone and more keys than its par
    h.type(['u', ':', ...'g/^C/norm ~', '<CR>'], 0.05);
    h.run(0.5);
    expect(linesOf(h, 'foundry.C')).toEqual(['cOGS', 'nUTS', 'cOGS', 'bOLT', 'cOGS']);
    expect(flagsOf(h, 'foundry.C')).toEqual(['script:foundry.C']);
  });

  it('a ruin of the Woven Wall tears into the chasm and says why; a doorway cut with a block opens the way', async () => {
    const h = new Harness().start(deep('lattice', 24, 8));
    await stepUp(h);
    expect(h.w.inscribe?.room.id).toBe('lattice.w');
    h.type(['V', 'G', 'u'], 0.05);
    h.run(0.5);
    expect(linesOf(h, 'lattice.w')).toEqual(['warpwarpwar', 'weftweftwef']);
    expect(h.w.map.cells[3][24]).toMatchObject({ glyph: null, t: '~' });
    expect(toastText(h)).toContain('The weave tears');
    expect(flagsOf(h, 'lattice.w')).toEqual([]);
    h.type(['u', '5', 'l', '<C-v>', 'j', 'l', 'u'], 0.05);
    h.run(0.5);
    expect(linesOf(h, 'lattice.w')).toEqual(['WARPWarPWAR', 'WEFTWefTWEF']);
    expect(flagsOf(h, 'lattice.w')).toEqual(['script:lattice.w']);
  });

  it('`u` beside a lectern steps up to it and undoes its room, as Tilde says', async () => {
    // beside the Erased Bridge's lectern (it stands at 17,21), not facing it
    const h = new Harness().start(below(18, 21, { facing: 'right' }));
    h.type(['u'], 0.05);
    await vi.dynamicImportSettled();
    h.run(0.1);
    expect(h.w.inscribe?.room.id).toBe('undertext.E');
    expect(h.w.map.cells[15][19].glyph).toBe('m');
    expect(toastText(h)).not.toContain('Save it for battles');
  });

  it('a reflexive Esc and then `u` still undoes the room: the hero steps back up', async () => {
    const h = new Harness().start(below(31, 4, { runes: [...ACT12, 'v', ':m'] }));
    await stepUp(h);
    expect(h.w.inscribe?.room.id).toBe('undertext.M');
    h.type([':', ...'1m4', '<CR>', '<Esc>'], 0.05);
    expect(h.w.inscribe).toBe(null);
    expect(h.w.map.cells[4][35].glyph).toBe('b');
    h.type(['u'], 0.05);
    expect(h.w.inscribe?.room.id).toBe('undertext.M');
    expect(h.w.map.cells[1][35].glyph).toBe('b');
    expect(h.w.map.cells[4][35].glyph).toBe(null);
    // Ctrl-r from beside it does the change again
    h.type(['<Esc>', '<C-r>'], 0.05);
    expect(h.w.map.cells[4][35].glyph).toBe('b');
    // `U` is no knight's edit: the lectern lets it through, and Vim's own answer says to use `u`
    h.type(['U'], 0.05);
    expect(toastText(h)).toContain('use u');
    expect(toastText(h)).not.toContain("knight's fingers");
  });

  it("a lectern numbers its room's lines down the frame, as :set number does, with ~ past the last line", async () => {
    const h = new Harness().start(deep('burrows', 19, 18));
    const draw = vi.spyOn(h.w.view, 'draw');
    const labels = (): { text: string; x: number; y: number; color: string }[] => {
      h.w.render(ctx, 1280, 720);
      return draw.mock.calls.at(-1)![5] as { text: string; x: number; y: number; color: string }[];
    };
    // beside the lectern, before stepping up: no numbers
    expect(labels().some((l) => /^[1-8~]$/.test(l.text))).toBe(false);
    await stepUp(h);
    expect(h.w.inscribe?.room.id).toBe('burrows.B');
    const room = h.w.inscribe.room;
    const gutter = () => labels().filter((l) => l.x < room.x * 16);
    expect(gutter().map((l) => l.text)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
    // one number per row of stones, beside its row
    expect(gutter().map((l) => Math.floor(l.y / 16) - room.y)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    h.type([':', ...'3,6d', '<CR>'], 0.05);
    expect(gutter().map((l) => l.text)).toEqual(['1', '2', '3', '4', '~', '~', '~', '~']);
    // and gone again once the hero steps back
    h.type(['<Esc>'], 0.05);
    expect(gutter()).toEqual([]);
  });

  it('the Searchlight does not see into a room, and says so', () => {
    const h = new Harness().start(below(21, 22, { runes: [...ACT12], scripts: { 'undertext.E': bridge } }));
    h.type(['/', ...'care', '<CR>'], 0.05);
    expect(toastText(h)).toContain('cannot see into');
    expect(at(h)).toEqual([21, 22]);
  });

  it('the stones sound like what moves them: the lectern, a substitution and the door it opens, then the solved room', async () => {
    const sfx = vi.spyOn(audio, 'sfx');
    const h = new Harness().start(below(37, 10, { runes: [...ACT12, ':s'] }));
    await stepUp(h);
    expect(h.w.inscribe?.room.id).toBe('undertext.d');
    expect(sfx).toHaveBeenCalledWith('lectern');
    sfx.mockClear();
    h.type([':', ...'%s/SHUT/OPEN/', '<CR>'], 0.05);
    h.run(0.5);
    const names = sfx.mock.calls.map((c) => c[0]);
    expect(names.filter((n) => n === 'substitute')).toHaveLength(1);
    expect(names.indexOf('substitute')).toBeLessThan(names.indexOf('doorOpen'));
    expect(names).toContain('roomSolved');
    expect(names).not.toContain('gate');
  });

  it('a sweep sounds once, the press once a row, and a selection lowered sinks', async () => {
    const sfx = vi.spyOn(audio, 'sfx');
    const played = () => sfx.mock.calls.map((c) => c[0]);
    // the Burning Rows, from the world's own command line beside their lectern
    const g = new Harness().start(below(33, 13, { runes: [...ACT12, ':g', ':m'] }));
    g.type([':', ...'g/ember/d', '<CR>'], 0.05);
    await vi.dynamicImportSettled();
    g.run(0.5);
    expect(g.w.map.rooms.find((r: Any) => r.id === 'undertext.G').lines).toEqual(['glyphrow', 'glyphrow', 'glyphrow', 'glyphrow']);
    expect(played().filter((n) => n === 'sweep')).toHaveLength(1);
    // the Margin: three lines, three strikes of the press
    sfx.mockClear();
    const n = new Harness().start(below(2, 11, { runes: [...ACT12, ':norm'] }));
    n.type([':', ...'%norm ~', '<CR>'], 0.05);
    await vi.dynamicImportSettled();
    n.run(0.5);
    expect(n.w.map.rooms.find((r: Any) => r.id === 'undertext.N').lines).toEqual(['ink', 'dry', 'now']);
    expect(played().filter((x) => x === 'clank')).toHaveLength(3);
    // the Silk Seal: raised stones lowered by a selection
    sfx.mockClear();
    const v = new Harness().start(below(15, 10, { runes: [...ACT12, 'v'] }));
    v.type(['v'], 0.05);
    await vi.dynamicImportSettled();
    v.run(0.1);
    v.type(['V', 'G', 'u'], 0.05);
    v.run(0.5);
    expect(played()).toEqual(expect.arrayContaining(['lower', 'roomSolved']));
    expect(played()).not.toContain('raise');
  });

  it('the lecterns are only spoken of in the Undertext: up in the Buffer, edits answer as they always have', () => {
    const runes = [...ACT12, 'v', ':m', ':s', ':g', ':norm'];
    const up = new Harness().start(saveAt('medium', 'hamlet', 4, 5, { runes }));
    up.type(['v'], 0.05);
    expect(toastText(up)).toContain('edits text. Save it for battles and shrines.');
    up.type([':', ...'s/a/b/', '<CR>'], 0.05);
    expect(toastText(up)).toContain('E492: Not an editor command: s/a/b/');
    expect(toastText(up)).not.toContain('lectern');
    up.type(['u'], 0.05);
    expect(toastText(up)).toContain('<kbd>u</kbd> edits text. Save it for battles and shrines.');
    // far from any lectern in the Undertext, the same keys say where they work
    const down = new Harness().start(below(24, 12, { runes }));
    down.type(['v'], 0.05);
    expect(toastText(down)).toContain('Selections take hold of stones at a lectern');
    down.type([':', ...'s/a/b/', '<CR>'], 0.05);
    expect(toastText(down)).toContain('That command edits stones');
    down.type(['u'], 0.05);
    expect(toastText(down)).toContain('Step up to a lectern and <kbd>u</kbd> undoes its room.');
    expect(toastText(down)).not.toContain('Save it for battles');
  });

  it('a first step into the Undertext looks for new achievements (the stairs down)', () => {
    const h = new Harness().start(
      saveAt('medium', 'scriptorium', 5, 19, { bugs: ['archive.Z'], flags: ['intro', 'been:scriptorium', 'act2', 'act2:told', 'act2:done', 'act3:told'], runes: [...ACT12] }),
    );
    const noted = vi.fn();
    h.app.noteAchievements = noted;
    h.type('jj', 0.2);
    expect(h.next).toBe(h.scene);
    h.swap();
    expect(h.w.map.id).toBe('undertext');
    expect(noted).toHaveBeenCalledTimes(1);
    // back up the stairs and down again: only the first arrival asks
    noted.mockClear();
    h.w.pendingMap = { to: 'undertext', at: 'a' };
    h.w.enter();
    expect(noted).not.toHaveBeenCalled();
  });

  it("the Overwriter's fall plays the true ending; the Archivist's points down the stairs", () => {
    const h = new Harness().start(saveAt('medium', 'core', 24, 3, { flags: ['intro', 'been:core', 'act2', 'act2:done'] }));
    h.w.fight(h.w.map.ents.find((e: { id: string }) => e.id === 'core.Z'));
    h.endBattle({ outcome: 'win', hp: 6 });
    expect(h.w.save.flags).toContain('act3:done');
    expect(h.next).toMatchObject({ kind: 'ending' });
    const e = new EndingScene(h.app, h.w.save) as Any;
    e.enter();
    expect(e.root.innerHTML).toContain('ZZ');
    expect(e.root.innerHTML).toContain('secrets');
    const two = new EndingScene(h.app, { ...h.w.save, flags: ['act2', 'act2:done'] }) as Any;
    two.enter();
    expect(two.root.innerHTML).toContain('go down');
    // one battle is a battle, as one perfect is a perfect (the battle's banner says Perfect!, its card, the
    // Gauntlet's tally and the Profile count perfects too)
    const one = new EndingScene(h.app, { ...h.w.save, stats: { ...h.w.save.stats, battles: 1, crits: 1 } }) as Any;
    one.enter();
    expect(one.root.innerHTML).toContain('<b>1</b><span>battle</span>');
    expect(one.root.innerHTML).toContain('<b>1</b><span>perfect</span>');
    expect(one.root.innerHTML).not.toContain('critical');
    const many = new EndingScene(h.app, { ...h.w.save, stats: { ...h.w.save.stats, battles: 9, crits: 7 } }) as Any;
    many.enter();
    expect(many.root.innerHTML).toContain('<b>7</b><span>perfects</span>');
  });
});

describe('talking, and mashing Enter through it', () => {
  it('Enter pressed again and again through a lesson ends with the lesson: it does not start the reminder', () => {
    const h = new Harness().start(saveAt('medium', 'hamlet', 4, 5));
    h.type('ll'); // walk into Elder Esc
    const lesson = h.w.modal;
    expect(lesson).toBeTruthy();
    const opened: Any[] = [];
    for (let i = 0; i < 40; i++) {
      h.scene.key('<CR>');
      h.run(0.18);
      if (h.w.modal && h.w.modal !== lesson && !opened.includes(h.w.modal)) opened.push(h.w.modal);
    }
    expect(lesson.closed).toBe(true);
    expect(opened).toEqual([]);
    // a deliberate Enter after a pause talks to him again
    h.run(0.5);
    h.scene.key('<CR>');
    h.run(0.05);
    expect(h.w.modal).toBeTruthy();
    expect(h.w.modal.lines).toEqual(DIALOGS.elder.again);
  });

  it('walking into someone still talks at once, even straight after a dialog', () => {
    const h = new Harness().start(saveAt('medium', 'hamlet', 4, 5, { flags: ['intro', 'been:hamlet', 'talk:elder'] }));
    h.type('ll');
    const first = h.w.modal;
    expect(first).toBeTruthy();
    h.run(0.4);
    h.scene.key('<CR>'); // the whole reminder shows
    h.scene.key('<CR>'); // and closes
    expect(h.w.modal).toBeNull();
    h.scene.key('l');
    h.run(0.05);
    expect(h.w.modal).toBeTruthy();
    expect(h.w.modal).not.toBe(first);
  });
});

describe('a leap that lands on a bug', () => {
  const vale = () => saveAt('medium', 'echo', 23, 4, { runes: ['}', 'm'], flags: ['intro', 'been:echo', 'talk:repeata'] });

  it('starts the fight, as walking into one does (a chasing cricket parked below the stanza)', () => {
    const h = new Harness().start(vale());
    const cricket = h.w.map.ents.find((e: Any) => e.def.t === 'bug' && e.x === 24 && e.y === 9);
    Object.assign(cricket, { x: 23, y: 8 }); // the landing tile below h-u-m
    h.scene.key('}');
    h.scene.update(1 / 60);
    expect(h.battles.length).toBe(1);
    expect(h.w.save.fight).toBe(cricket.id);
  });

  it('anyone or anything else on the landing tile is named, whatever the leap', () => {
    const h = new Harness().start(vale());
    const sign = h.w.map.ents.find((e: Any) => e.id === 'echo.L');
    Object.assign(sign, { x: 23, y: 8 });
    h.scene.key('}');
    h.scene.update(1 / 60);
    expect(h.battles.length).toBe(0);
    expect(at(h)).toEqual([23, 4]);
    expect(toastText(h)).toContain('Something stands where you would land.');
    Object.assign(sign, { x: sign.ox, y: sign.oy });
    const repeata = h.w.map.ents.find((e: Any) => e.def.t === 'npc');
    Object.assign(repeata, { x: 23, y: 8 });
    h.run(0.5);
    Object.assign(repeata, { x: 23, y: 8 });
    h.scene.key('}');
    h.scene.update(1 / 60);
    expect(at(h)).toEqual([23, 4]);
    expect(toastText(h)).toContain('Someone is standing where you would land.');
  });
});

describe('names in the middle of a sentence', () => {
  it('a page whose title has its own "The" is not "the The ..." (a chest a start kit already taught)', () => {
    const kit = { runes: ['w', 'b', 'e', 'x', '0', '$'], scrolls: ['basics', 'edits', 'words', 'fixes', 'blade', 'dash'] };
    const h = new Harness().start(saveAt('medium', 'wordwood', 25, 16, { facing: 'right', ...kit }));
    h.type(['<CR>'], 0.05); // the Delete Blade's chest, in the fenced pen
    expect(h.w.save.chests).toContain('wordwood.c');
    expect(toastText(h)).toContain('The chest holds the <em>Delete Blade</em>.');
  });

  it("a warden's seal names its warden mid-sentence: when the Archivist falls, when Queen Recursa falls", () => {
    const archive = enterBeside('scriptorium', (e) => e.def.t === 'seal' && e.def.bug === 'archive.Z');
    expect(toastText(archive)).toContain('It will break when <em>the Archivist</em> falls.');
    // the four wing seals stand in a column: the lowest one, the Hive's, is the one a hero walks up to
    const hive = enterBeside('scriptorium', (e) => e.def.t === 'seal' && e.def.bug === 'hive.Z');
    expect(toastText(hive)).toContain('It will break when <em>Queen Recursa</em> falls.');
  });
});

describe('the defeat card', () => {
  it('on Hardcore promises the hearts the rewind wakes him with, not a heart container it takes back', () => {
    const s = hamletAfterChest('hardcore', 13, 10, { facing: 'right' });
    const before: number = (s as Any).visit.maxHp;
    // a heart chest opened since he arrived: the rewind will take it back
    Object.assign(s, { maxHp: before + 2, hp: before + 2 });
    const h = new Harness().start(s);
    h.type('l', 0.05); // walk into the garden slime
    expect(h.battles.length).toBe(1);
    expect(h.battles[0].lose).toContain(`with ${heartsText(before)}.`);
    h.swap();
    h.endBattle({ outcome: 'lose' });
    h.swap();
    h.run(1);
    expect(h.w.save.hp).toBe(before);
    expect(h.w.save.maxHp).toBe(before);
  });
});

/** Stand beside whatever `pick` finds on a map, facing it, and press Enter. */
function enterBeside(map: string, pick: (e: Any) => boolean, extra: Partial<SaveData> & Record<string, unknown> = {}): Harness {
  const probe = new Harness().start(saveAt('medium', map, 1, 1));
  const ent = probe.w.map.ents.find(pick);
  const sides: [number, number, Dir][] = [[-1, 0, 'right'], [1, 0, 'left'], [0, 1, 'up'], [0, -1, 'down']];
  const free = (x: number, y: number) => !!probe.w.map.cells[y]?.[x] && standable(probe.w.map.cells[y][x]) && !probe.w.map.ents.some((e: Any) => e.x === x && e.y === y);
  const [dx, dy, facing] = sides.find(([dx, dy]) => free(ent.x + dx, ent.y + dy))!;
  const h = new Harness().start(saveAt('medium', map, ent.x + dx, ent.y + dy, { facing, flags: ['intro', `been:${map}`], ...extra }));
  h.scene.key('<CR>');
  h.run(0.05);
  return h;
}

describe('the people of the Undertext', () => {
  /** Stand beside a teacher, facing them, and press Enter. */
  function talkTo(map: string, dialog: string, extra: Partial<SaveData> & Record<string, unknown>): Harness {
    const h = enterBeside(map, (e) => e.def.t === 'npc' && e.def.dialog === dialog, extra);
    if (!h.w.modal) throw new Error(`no one to talk to in ${map}: hero at ${h.w.hx},${h.w.hy} facing ${h.w.facing}; toasts ${toastText(h)}`);
    return h;
  }

  it('do not send a hero for a rune he came down with', () => {
    for (const [map, dialog, rune] of [['lattice', 'vee', 'v'], ['burrows', 'comma', ':m'], ['marsh', 'gee', ':g'], ['foundry', 'norma', ':norm']]) {
      const errand = DIALOGS[dialog].lines.at(-1)!;
      const fetch = talkTo(map, dialog, { runes: [] });
      expect(fetch.w.modal?.lines.at(-1), dialog).toBe(errand);
      const held = talkTo(map, dialog, { runes: [rune] });
      const lines: string[] = held.w.modal?.lines;
      expect(lines.length, dialog).toBe(DIALOGS[dialog].lines.length);
      expect(lines.at(-1), dialog).toMatch(/already/);
      expect(lines, dialog).not.toContain(errand);
      // and `:messages` says it the same way
      const again = new Harness().start(saveAt('medium', map, held.w.hx, held.w.hy, { runes: [rune], flags: ['intro', `been:${map}`, `talk:${dialog}`] }));
      again.type([':', ...'messages', '<CR>'], 0.05);
      expect(again.w.modal?.lines, dialog).toEqual(lines);
    }
  });
});
