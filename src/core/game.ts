import { keyFromEvent } from '../vim/keys';
import { audio } from '../audio';
import { getSettings, type KeyRepeat } from '../rules';
import { bare, ISSUES_URL } from './links';
import { clamp, easeInOut, el, esc } from './util';

export interface Scene {
  enter?(): void;
  exit?(): void;
  update(dt: number): void;
  render(ctx: CanvasRenderingContext2D, w: number, h: number): void;
  /** `repeat` is true for keyboard auto-repeat (a held key). */
  key(tok: string, repeat?: boolean): void;
  /** A held key was let go (lets the world drop a step it queued for the hold). */
  keyUp?(tok: string): void;
  /**
   * Held h j k l walk the hero here (the world): they repeat as soon as the Key repeat option allows. Every other
   * held key, and every key in a scene that does not walk (a battle, a golf hole, a menu), waits at least Normal's
   * half second first (see Game.hold).
   */
  walks?: boolean;
  resize?(w: number, h: number): void;
}

export type TransitionKind = 'fade' | 'iris' | 'shatter';

/**
 * Normal's wait before a held key repeats: as long as the common system default, so a deliberate press of a slow
 * typist stays one keystroke. Only a held direction in the world (Scene.walks) may repeat sooner.
 */
const DELIBERATE_MS = 500;

/** The keys that walk the hero where a scene walks. */
const WALK_KEYS: ReadonlySet<string> = new Set(['h', 'j', 'k', 'l']);

/**
 * How a held key repeats, by the player's Key repeat option: wait `delay` ms, then repeat every `every` ms.
 * Fast (the default) makes a held direction walk almost at once, which is how the world is meant to feel;
 * Normal waits as long as the common system default; Slow suits a heavier hand; Off never repeats. Whatever the
 * option, a key that does not walk waits at least Normal's half second (see Game.hold), so `l` held a moment in a
 * battle never becomes `ll`. Screens where a stray repeat would cost something (lesson cards, the first key of a
 * kata) ignore repeats on their own.
 */
export const KEY_REPEAT: Readonly<Record<KeyRepeat, { delay: number; every: number } | null>> = {
  off: null,
  slow: { delay: 800, every: 110 },
  normal: { delay: DELIBERATE_MS, every: 45 },
  fast: { delay: 260, every: 45 },
};

/** How long `tok`, held down in a scene that walks or not, waits before its first repeat at `pace`. */
function repeatDelay(pace: { delay: number }, tok: string, walks: boolean): number {
  return walks && WALK_KEYS.has(tok) ? pace.delay : Math.max(pace.delay, DELIBERATE_MS);
}

/** What the crash card says. */
export const CRASH_TEXT = 'Something went wrong. Press Enter to return to the title; your progress is saved.';
/** And where to tell someone, should it happen again. */
export const CRASH_NOTE = `If it happens again, please report it at ${bare(ISSUES_URL)} and say what you were doing.`;

/**
 * What the card says when a file the game loads on demand would not arrive. A page opened before a new version went
 * up still asks for the old version's files, and those are gone (GitHub Pages replaces the whole site on every
 * deploy), so trying again or going back to the title would only fail again: a reload, which fetches the new
 * version, is the way on.
 */
export const STALE_TEXT = 'Part of the game could not be loaded: most likely a new version has come out since this page was opened. Press Enter to load it; your progress is saved.';
/** And what to do should a reload not help. */
export const STALE_NOTE = `If it keeps happening, check your connection, or report it at ${bare(ISSUES_URL)}.`;
/** While the page reloads. */
export const RELOADING_TEXT = 'Loading the new version…';

interface Transition {
  /** 'none': no picture, only the wait for a scene still loading. */
  kind: TransitionKind | 'none';
  t: number;
  dur: number;
  swapped: boolean;
  /** The scene to switch to; null while its code is still loading (the screen waits, covered). */
  next: Scene | null;
  /** Seconds spent waiting, covered, for `next`. */
  waited: number;
  cx: number;
  cy: number;
}

/** A held key: the scene that saw it go down, and the timer that repeats it there. */
interface Held {
  code: string;
  tok: string;
  scene: Scene;
  timer: number;
}

/** A card over the game that takes every key until Enter (a crash, a save taken over by another tab). */
interface Halt {
  el: HTMLElement;
  onEnter: () => void;
}

/** Owns the canvases, the main loop, keyboard input and scene switching. */
export class Game {
  readonly canvas = document.getElementById('game') as HTMLCanvasElement;
  readonly fx = document.getElementById('fx') as HTMLCanvasElement;
  readonly ui = document.getElementById('ui') as HTMLDivElement;
  private ctx = this.canvas.getContext('2d')!;
  private fxCtx = this.fx.getContext('2d')!;
  private cur: Scene | null = null;
  private transition: Transition | null = null;
  private last = 0;
  w = 0;
  h = 0;
  dpr = 1;
  time = 0;

  /** Recognised keystrokes so far (the title screen uses this to spot a blocked keyboard). */
  keysSeen = 0;
  /** The key being held down, and the timer that repeats it. */
  private held: Held | null = null;
  private halted: Halt | null = null;
  /** A scene whose code threw: it gets no more frames or keys, and is swapped out at once. */
  private broken: Scene | null = null;
  /** Errors caught by the crash guard, newest last (a few, for the console). */
  readonly errors: unknown[] = [];
  /** Where the crash card's Enter goes (the App points it at the title). */
  fallback: (() => void) | null = null;

  constructor() {
    this.trapKeys();
    window.addEventListener('resize', () => this.resize());
    this.resize();
    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('keyup', (e) => {
      if (this.held && e.code === this.held.code) this.release();
    });
    window.addEventListener('blur', () => this.release());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.release();
    });
    // a promise nobody handled (a chunk that failed to load, a scene's async step): the same card as a crash
    window.addEventListener('unhandledrejection', (e) => {
      e.preventDefault();
      this.crash(e.reason);
    });
    // Vite's loader reports a file it loads on demand that would not arrive (see STALE_TEXT), before the failure reaches
    // whoever asked for the file: offer the reload first, so the crash card or a "try again" never stands in for it.
    window.addEventListener('vite:preloadError', () => this.stale());
    // The game is keyboard-only; keep focus from wandering into the page.
    window.addEventListener('mousedown', () => audio.unlock());
    requestAnimationFrame((t) => this.frame(t));
  }

  /**
   * Browser extensions that give every page Vim keys (Vimium and friends) swallow h, j, k, l and friends
   * unless an editable element has focus. Making the whole page editable lets those keys through;
   * every edit the browser would then make is cancelled, and anything that slips past is removed.
   */
  private trapKeys() {
    const body = document.body;
    body.contentEditable = 'true';
    body.spellcheck = false;
    body.setAttribute('autocorrect', 'off');
    body.setAttribute('autocapitalize', 'off');
    const keep = new Set(Array.from(body.childNodes));
    const cancel = (e: Event) => e.preventDefault();
    for (const type of ['beforeinput', 'paste', 'drop', 'cut']) document.addEventListener(type, cancel);
    document.addEventListener('input', () => {
      for (const n of Array.from(body.childNodes)) if (!keep.has(n)) n.remove();
    });
    const focus = () => {
      if (document.activeElement !== body) body.focus({ preventScroll: true });
    };
    window.addEventListener('mousedown', () => setTimeout(focus));
    window.addEventListener('focus', focus);
    focus();
  }

  private resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = Math.floor(window.innerWidth * this.dpr);
    this.h = Math.floor(window.innerHeight * this.dpr);
    for (const c of [this.canvas, this.fx]) {
      c.width = this.w;
      c.height = this.h;
    }
    const s = this.live();
    if (s) this.guard(() => s.resize?.(this.w, this.h));
  }

  /** The scene on screen (during a transition, the one being left until the screen is covered). */
  get scene(): Scene | null {
    return this.cur;
  }

  /** The scene that may run: none while a card is up or once its code has thrown. */
  private live(): Scene | null {
    return this.halted || this.cur === this.broken ? null : this.cur;
  }

  private onKey(e: KeyboardEvent) {
    if (e.metaKey) return; // leave browser shortcuts alone
    const tok = keyFromEvent(e);
    if (!tok) return;
    // Ctrl+C over selected text (the Daily's share line, a Gauntlet run code) copies it, as anywhere else
    if (tok === '<C-c>' && (window.getSelection()?.toString() ?? '') !== '') return;
    e.preventDefault();
    // The game repeats held keys itself (see hold()), so the system's own repeats are ignored.
    if (e.repeat) return;
    this.keysSeen++;
    audio.unlock();
    // a new key ends the last one's hold
    this.release();
    if (this.halted) {
      if (tok === '<CR>') this.resume();
      return;
    }
    // keys pressed while the screen changes are dropped, and start no hold that could leak into the next scene
    const scene = this.transition ? null : this.live();
    if (!scene) return;
    this.guard(() => scene.key(tok, false));
    // the key may have left the scene (a menu choice, a door, a bug walked into): then it is not held there
    if (this.live() === scene && !this.transition) this.hold(e.code, tok, scene);
  }

  /**
   * Repeat a held key at a steady rate, in the scene that saw it go down and only while that scene is up.
   * macOS sends no auto-repeat at all for a letter held in an editable page (its press-and-hold accent feature),
   * and the page must be editable for Vim browser extensions to let keys through (see trapKeys), so the game
   * can't rely on the system's repeat. Only a direction held where the hero walks starts repeating before
   * Normal's half second (see repeatDelay): anywhere else a slow press is one keystroke.
   */
  private hold(code: string, tok: string, scene: Scene) {
    const pace = KEY_REPEAT[getSettings().keyRepeat] ?? null;
    const held: Held = { code, tok, scene, timer: 0 };
    this.held = held;
    if (!pace) return;
    const fire = () => {
      if (this.held !== held) return;
      if (this.live() !== scene) {
        this.release();
        return;
      }
      // while the screen changes (a scene re-entering itself, as the world does between maps) the hold waits
      if (!this.transition) this.guard(() => scene.key(tok, true));
      if (this.held === held) held.timer = window.setTimeout(fire, pace.every);
    };
    held.timer = window.setTimeout(fire, repeatDelay(pace, tok, !!scene.walks));
  }

  private release() {
    const h = this.held;
    if (!h) return;
    clearTimeout(h.timer);
    this.held = null;
    if (this.live() === h.scene) this.guard(() => h.scene.keyUp?.(h.tok));
  }

  /**
   * Switch scenes, optionally with a transition centred on (cx, cy) in 0..1 screen space. `next` may still be
   * loading (a scene's code is fetched on first use): the transition starts at once, so the game is busy from
   * this call as before, and holds the screen covered until the scene is there. A scene that fails to load
   * brings up the crash card.
   */
  go(next: Scene | Promise<Scene>, kind: TransitionKind | 'none' = 'fade', at?: { x: number; y: number }) {
    const ready = next instanceof Promise ? null : next;
    // a key held in this scene must not go on repeating into the next one (a scene that re-enters itself, as the
    // world does to change maps, keeps it: the hero walks on through the door)
    if (ready !== this.cur) this.release();
    // a scene that crashed is not shown fading out: it goes at once
    const instant = kind === 'none' || !this.cur || this.cur === this.broken;
    if (ready && instant) {
      this.transition = null;
      this.swap(ready);
      return;
    }
    const tr: Transition = {
      kind: instant ? 'none' : kind,
      // an instant switch only waits for the scene to load: it starts "covered"
      t: instant ? 0.5 : 0,
      dur: instant ? 0.001 : kind === 'shatter' ? 0.9 : 0.55,
      swapped: false,
      next: ready,
      waited: 0,
      cx: at?.x ?? 0.5,
      cy: at?.y ?? 0.5,
    };
    this.transition = tr;
    if (next instanceof Promise) {
      next.then(
        (scene) => {
          if (this.transition === tr) tr.next = scene;
        },
        (err) => {
          if (this.transition !== tr) return;
          this.transition = null;
          this.crash(err);
        },
      );
    }
  }

  get busy() {
    return this.transition !== null;
  }

  private swap(next: Scene) {
    const prev = this.cur;
    if (next !== prev) this.release();
    // a scene being left can't take the game down with it: an error in its exit is only logged
    if (prev) this.guard(() => prev.exit?.(), true);
    if (prev && prev === this.broken) {
      // whatever the crashed scene left on screen goes with it
      for (const c of Array.from(this.ui.children)) c.remove();
      this.broken = null;
    }
    this.cur = next;
    if (this.guard(() => next.enter?.())) this.guard(() => next.resize?.(this.w, this.h));
  }

  /**
   * Run a piece of scene code. If it throws, the error is logged and (unless `quiet`) the crash card goes up:
   * an exception must never stop the loop and freeze the game.
   */
  private guard(fn: () => void, quiet = false): boolean {
    try {
      fn();
      return true;
    } catch (err) {
      if (quiet) this.log(err);
      else this.crash(err);
      return false;
    }
  }

  private log(err: unknown) {
    this.errors.push(err);
    if (this.errors.length > 10) this.errors.shift();
    console.error('[glyphwalker] caught an error', err);
  }

  /** An error the game can't go on from: log it, stop the scene and show the crash card (once). */
  crash(err: unknown) {
    this.log(err);
    if (this.halted) return;
    this.broken = this.cur;
    this.transition = null;
    this.halt(CRASH_TEXT, () => this.fallback?.(), CRASH_NOTE);
  }

  /**
   * A file the game loads on demand would not arrive: most likely a new version went up since this page was opened
   * (see STALE_TEXT), so the card offers the reload that fetches it. Offline, the screens' own messages (reconnect,
   * then try again) are the better advice, and nothing is put up here.
   */
  private stale() {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    this.halt(STALE_TEXT, () => this.reloading(), STALE_NOTE);
  }

  /** Reload the page with a card still up, so the tab-close guard (see leave.ts) has no game in play to ask about. */
  private reloading() {
    this.halt(RELOADING_TEXT, () => this.reloading(), '', false);
    this.reload();
  }

  /** Reloads the page (tests put a stand-in here). */
  reload: () => void = () => location.reload();

  /**
   * Put a card over the game that takes every key: Enter closes it and runs `onEnter`. The scene underneath
   * stops (no frames, no keys) while it is up. A second card while one is up is ignored. `note`: a quieter line.
   * `legend`: show the Enter key under it (a card that only waits, such as a reload's, leaves it out).
   */
  halt(text: string, onEnter: () => void, note = '', legend = true) {
    if (this.halted) return;
    this.release();
    const small = note ? `<p class="g-halt-note">${esc(note)}</p>` : '';
    const keys = legend ? '<div class="g-halt-keys"><kbd>⏎</kbd> continue</div>' : '';
    const card = el('div', 'g-halt', `<div class="g-halt-card" role="alertdialog" aria-live="assertive"><p>${esc(text)}</p>${small}${keys}</div>`);
    this.ui.appendChild(card);
    this.halted = { el: card, onEnter };
  }

  /** A card is up (see halt). */
  get halting(): boolean {
    return this.halted !== null;
  }

  private resume() {
    const h = this.halted;
    if (!h) return;
    this.halted = null;
    h.el.remove();
    try {
      h.onEnter();
    } catch (err) {
      this.crash(err);
    }
  }

  private frame(now: number) {
    // first, so nothing below can stop the loop
    requestAnimationFrame((t) => this.frame(t));
    const dt = clamp((now - this.last) / 1000, 0, 0.05);
    this.last = now;
    this.time += dt;
    const tr = this.transition;
    if (tr) {
      tr.t += dt / tr.dur;
      if (!tr.swapped && tr.t >= 0.5) {
        if (tr.next) {
          tr.swapped = true;
          this.swap(tr.next);
        } else {
          // the next scene is still loading: hold the screen covered
          tr.t = 0.5;
          tr.waited += dt;
        }
      }
      if (tr.t >= 1 && this.transition === tr) this.transition = null;
    }
    const s = this.live();
    if (s && this.guard(() => s.update(dt))) {
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.guard(() => s.render(this.ctx, this.w, this.h));
    }
    this.drawTransition();
  }

  private drawTransition() {
    const c = this.fxCtx;
    const { w, h } = this;
    c.clearRect(0, 0, w, h);
    const tr = this.transition;
    if (!tr || tr.kind === 'none') return;
    // p: 0 -> 1 (covered) -> 0
    const p = tr.t < 0.5 ? easeInOut(tr.t * 2) : easeInOut((1 - tr.t) * 2);
    c.fillStyle = '#0d0e1a';
    if (tr.waited > 0.4) {
      // a slow connection: say why the screen stays dark
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#7f8bb0';
      c.font = `${Math.round(Math.min(w, h) / 40)}px "Pixelify Sans", system-ui, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('Loading…', w / 2, h / 2);
      return;
    }
    if (tr.kind === 'fade') {
      c.globalAlpha = p;
      c.fillRect(0, 0, w, h);
      c.globalAlpha = 1;
    } else if (tr.kind === 'iris') {
      const cx = tr.cx * w;
      const cy = tr.cy * h;
      const maxR = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy));
      const r = maxR * (1 - p);
      c.beginPath();
      c.rect(0, 0, w, h);
      c.arc(cx, cy, Math.max(r, 0), 0, Math.PI * 2, true);
      c.fill('evenodd');
    } else {
      // "shatter": the screen is eaten by blocky glitch columns — used when a battle begins
      const cols = 16;
      const rows = 9;
      const cw = Math.ceil(w / cols);
      const ch = Math.ceil(h / rows);
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const seed = ((x * 7 + y * 13) % 17) / 17;
          const local = clamp((p * 1.6 - seed * 0.6) / 1.0, 0, 1);
          if (local <= 0) continue;
          c.fillStyle = local < 0.35 ? '#73eff7' : local < 0.6 ? '#b13e53' : '#0d0e1a';
          const s = local < 0.6 ? local / 0.6 : 1;
          c.fillRect(x * cw + (cw * (1 - s)) / 2, y * ch + (ch * (1 - s)) / 2, cw * s + 1, ch * s + 1);
        }
      }
    }
  }
}
