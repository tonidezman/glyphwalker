import type { App } from '../app';
import { loadModes } from '../modes';
import { listModes, type ModeEntry } from '../modes/registry';
import { audio } from '../audio';
import type { Scene } from '../core/game';
import { loadArenaBest, loadSave } from '../core/save';
import { el, esc, rich } from '../core/util';
import { sprite, spriteUrl } from '../gfx/sprites';
import { DIFFICULTIES, DIFFICULTY_INFO, getDifficulty, getSettings, KEY_REPEATS, PALETTES, rules, type Difficulty, type KeyRepeat } from '../rules';
import { changeSettings, TEXT_SCALES } from '../rules/display';
import { DIFFICULTY_WARNING, NewGameSetup, type SetupEvent } from '../rules/newgame';
import { enterFreePlay, howToSeen, markHowToSeen, setFreePlayDifficulty } from '../rules/prefs';
import { FAMILIARITIES, FAMILIARITY_INFO, startKit, type Familiarity } from '../rules/start';
import { keyLabel } from '../vim/keys';
import { creditsHtml, SOURCE_URL } from './credits';
import { downloadText, pickTextFile, SaveDataScreen } from './savedata';
import { scrollById } from '../world/content';
import type { MapDef } from '../world/logic';
import type { Actor, WorldView } from '../world/view';

interface Item {
  id: 'continue' | 'new' | 'arena' | 'golf' | 'options' | `mode:${string}`;
  label: string;
  note: string;
}

/** A row of the options list; h/l adjusts it, or Enter (and l) opens its screen. */
interface OptRow {
  label: string;
  help: string;
  value(): string;
  adjust(dir: -1 | 1): void;
  /** A row that opens a screen of its own (Save data, Credits) instead of holding a value. */
  open?(): void;
}

/** The screens Options opens. */
type OptScreen = 'data' | 'credits';

const GAP = '<span class="gap"></span>';
/** Seconds without a single key before the title asks whether something is catching the keys. */
const KEY_HELP_AFTER = 20;
/** Seconds the hamlet takes to fade in behind the menu once its map has loaded. */
const ART_FADE = 0.6;
/** `enter`: the lockup drops in (once per visit to the title, never on a keystroke). */
const logoHtml = (enter: boolean) => `<div class="logo${enter ? ' enter' : ''}"><span class="l1">GLYPH</span><span class="l2">WALKER</span><span class="cursor"></span></div>
  <div class="tag">a Vim adventure</div>`;
const SOUND: Record<SetupEvent, 'menuMove' | 'menuSelect' | 'menuBack' | null> = {
  none: null,
  move: 'menuMove',
  next: 'menuSelect',
  back: 'menuBack',
  cancel: 'menuBack',
  start: 'menuSelect',
};
const BACK = ['q', '<Esc>', '<C-[>'];
const KEY_REPEAT_NAMES: Record<KeyRepeat, string> = { off: 'Off', slow: 'Slow', normal: 'Normal', fast: 'Fast' };

/** The neighbour of `cur` in `list` (undefined past either end: choices stop, they do not wrap). */
function neighbour<T>(list: readonly T[], cur: T, dir: -1 | 1): T | undefined {
  return list[list.indexOf(cur) + dir];
}

function choice<T>(list: readonly T[], cur: T, label: (v: T) => string): string {
  const i = list.indexOf(cur);
  return `<span class="val"><i class="arr l${i > 0 ? '' : ' off'}"></i><b>${esc(label(cur))}</b><i class="arr r${i < list.length - 1 ? '' : ' off'}"></i></span>`;
}

function bar(volume: number): string {
  const v = Math.round(volume * 10);
  return `<span class="bar">${'<i class="on"></i>'.repeat(v)}${'<i></i>'.repeat(10 - v)}</span>`;
}

const tenths = (v: number) => Math.min(1, Math.max(0, Math.round(v * 10) / 10));

/** The right-hand side of a row that opens a screen. */
const opens = (note: string) => `<span class="go">${note ? `<span>${esc(note)}</span>` : ''}<kbd>⏎</kbd></span>`;

/** How long the "starting again" card stays up before a restored or erased game reloads. */
const RESTART_MS = 900;

function hearts(n: number): string {
  return `<span class="t-hearts">${`<img src="${spriteUrl('heartFull', 3)}" alt="">`.repeat(n)}</span>`;
}

function keycaps(tokens: readonly string[]): string {
  return tokens.map((t) => `<kbd>${esc(keyLabel(t))}</kbd>`).join('');
}

/* ---------- what the title shows besides itself, fetched on first use ---------- */

/** The hamlet behind the menu, and the region names: the world's maps and view (shared with the adventure). */
interface Art {
  view(map: MapDef): WorldView;
  maps: Readonly<Record<string, MapDef>>;
  tile: number;
}
let art: Art | null = null;
let artLoading: Promise<Art> | null = null;

function loadArt(): Promise<Art> {
  artLoading ??= Promise.all([import('../world/view'), import('../world/logic'), import('../world/maps'), import('../gfx/tiles')]).then(
    ([v, l, m, t]) => (art = { view: (map) => new v.WorldView(l.parseMap(map)), maps: m.MAPS, tile: t.TILE }),
    (err: unknown) => {
      artLoading = null; // tried again on the next visit
      throw err;
    },
  );
  return artLoading;
}

/** The Golf Dojo's line: holes with a best on the tee free play uses now, of all of them. */
let golfLine: (() => string) | null = null;
let golfLoading: Promise<unknown> | null = null;

function loadGolfLine(): Promise<unknown> {
  golfLoading ??= Promise.all([import('../golf/progress'), import('../golf/holes')]).then(
    ([p, h]) => (golfLine = () => `${p.holesPlayed()} / ${h.HOLES.length} holes`),
    (err: unknown) => {
      golfLoading = null;
      throw err;
    },
  );
  return golfLoading;
}

/** Fetch the title's extras now (main.ts starts this while the fonts load, so the first frame has them). */
export function preloadTitle(): Promise<unknown> {
  return Promise.allSettled([loadArt(), loadGolfLine(), loadModes()]);
}

/** Title screen: the hamlet drifting by behind the logo, a j/k menu, options, and the New Adventure setup. */
export class TitleScene implements Scene {
  private root = el('div', 'title');
  private view: WorldView | null = null;
  /** Seconds since the hamlet appeared (it fades in). */
  private artAge = 0;
  private size: [number, number] = [0, 0];
  private items: Item[] = [];
  private sel = 0;
  private time = 0;
  private options = false;
  private optSel = 0;
  /** A screen opened from Options, and the Save data screen's state while it is up. */
  private screen: OptScreen | null = null;
  private data: SaveDataScreen | null = null;
  private setup: NewGameSetup | null = null;
  private keyHelpShown = false;
  /** The logo has made its entrance on this visit. */
  private logoShown = false;
  /** A mode being opened (its code and content are loading): the menu waits for it, Esc cancels. */
  private opening: { id: Item['id']; label: string; token: number } | null = null;
  private openings = 0;
  /** A line under the menu: a mode that could not load. */
  private notice: string | null = null;
  private entered = false;

  private readonly optRows: OptRow[] = [
    {
      label: 'Difficulty',
      help: 'For free play: the Battle Arena, the Golf Dojo, the Daily Kata, Practice and the Gauntlet. An adventure keeps the difficulty it was started on.',
      value: () => choice(DIFFICULTIES, getDifficulty(), (d) => DIFFICULTY_INFO[d].name),
      adjust: (dir) => {
        const d = neighbour(DIFFICULTIES, getDifficulty(), dir);
        if (d) setFreePlayDifficulty(d);
      },
    },
    {
      label: 'Text size',
      help: 'Scales every panel, caption and keycap.',
      value: () => choice(TEXT_SCALES, getSettings().textScale, (s) => `${s}%`),
      adjust: (dir) => {
        const textScale = neighbour(TEXT_SCALES, getSettings().textScale, dir);
        if (textScale) changeSettings({ textScale });
      },
    },
    {
      label: 'Calm mode',
      help: "No screen shake, flashes or blinking, and fewer particles. Until you choose, it follows your system's reduced-motion setting.",
      value: () => choice([false, true], getSettings().calm, (c) => (c ? 'On' : 'Off')),
      adjust: (dir) => changeSettings({ calm: dir > 0 }),
    },
    {
      label: 'Key repeat',
      help: 'A held key repeats after half a second (Normal), after longer and more gently (Slow), or never (Off). On Fast, a held h j k l walks almost at once.',
      value: () => choice(KEY_REPEATS, getSettings().keyRepeat, (k) => KEY_REPEAT_NAMES[k]),
      adjust: (dir) => {
        const keyRepeat = neighbour(KEY_REPEATS, getSettings().keyRepeat, dir);
        if (keyRepeat) changeSettings({ keyRepeat });
      },
    },
    {
      label: 'Colours',
      help: 'Colour-blind: blue and orange instead of red and green, and a mark beside every colour that means something.',
      value: () => choice(PALETTES, getSettings().palette, (p) => (p === 'cb' ? 'Colour-blind' : 'Standard')),
      adjust: (dir) => {
        const palette = neighbour(PALETTES, getSettings().palette, dir);
        if (palette) changeSettings({ palette });
      },
    },
    {
      label: 'Music',
      help: '',
      value: () => bar(audio.getMusicVolume()),
      adjust: (dir) => audio.setMusicVolume(tenths(audio.getMusicVolume() + dir * 0.1)),
    },
    {
      label: 'Sound effects',
      help: '',
      value: () => bar(audio.getSfxVolume()),
      adjust: (dir) => audio.setSfxVolume(tenths(audio.getSfxVolume() + dir * 0.1)),
    },
    {
      label: 'Save data',
      help: 'Your progress is kept in this browser. Export it to a file, bring it back from one, or erase it.',
      value: () => opens('export · import · erase'),
      adjust: () => {},
      open: () => this.openData(),
    },
    {
      label: 'Credits',
      help: 'Who made Glyphwalker, its licence, its fonts, and where its source lives.',
      value: () => opens(''),
      adjust: () => {},
      open: () => (this.screen = 'credits'),
    },
  ];

  constructor(private app: App) {}

  enter() {
    this.entered = true;
    this.app.game.ui.appendChild(this.root);
    audio.music('title');
    enterFreePlay();
    this.buildItems();
    this.draw();
    // anything earned since the last check (this also banks the adventure's lifetime tallies before a New
    // Adventure can wipe the save); the banners wait for the fade-in to finish, and the Profile's count is
    // drawn again once the check has stored what it found
    void this.app.noteAchievements(400).then(() => this.refresh());
    // the hamlet, the region names, the Dojo's count and the modes arrive when they have loaded
    if (art) this.showArt(art);
    else loadArt().then((a) => this.entered && this.showArt(a), (err: unknown) => console.error('[glyphwalker] the title backdrop failed to load', err));
    loadGolfLine().then(() => this.refresh(), () => {});
    void loadModes().then(() => this.refresh());
  }

  exit() {
    this.entered = false;
    // a mode still loading is not opened once the title is gone
    this.opening = null;
    this.closeScreen();
    this.root.remove();
  }

  resize(w: number, h: number) {
    this.size = [w, h];
    this.view?.resize(w, h);
  }

  private showArt(a: Art) {
    if (this.view) return;
    this.view = a.view(a.maps.hamlet);
    this.view.resize(...this.size);
    this.artAge = 0;
    this.refresh(); // the Continue row names its region
  }

  /** Something the menu shows has loaded: build the rows again and draw them if they are up. */
  private refresh() {
    if (!this.entered) return;
    this.buildItems();
    if (!this.options && !this.setup) this.draw();
  }

  private buildItems() {
    const save = loadSave();
    const mode = DIFFICULTY_INFO[getDifficulty()].name;
    const best = loadArenaBest();
    const was = this.items[this.sel]?.id;
    this.items = [];
    if (save) {
      const where = [art?.maps[save.map]?.name, DIFFICULTY_INFO[save.difficulty].name].filter(Boolean).join(' · ');
      this.items.push({ id: 'continue', label: 'Continue', note: where });
    }
    this.items.push({ id: 'new', label: 'New Adventure', note: 'Learn Vim one rune at a time' });
    this.items.push({ id: 'arena', label: 'Battle Arena', note: `${best ? `Best ${best}` : 'Endless bugs'} · ${mode}` });
    this.items.push({ id: 'golf', label: 'Golf Dojo', note: `${golfLine ? golfLine() : 'Vim golf'} · ${mode}` });
    for (const m of listModes()) this.items.push({ id: `mode:${m.id}`, label: m.label, note: m.note() });
    this.items.push({ id: 'options', label: 'Options', note: 'Difficulty, text, keys, colours, sound' });
    // rows that arrive late (the modes) never move the choice to another row
    const at = was ? this.items.findIndex((it) => it.id === was) : -1;
    this.sel = at >= 0 ? at : Math.min(this.sel, this.items.length - 1);
  }

  /* ---------- drawing ---------- */

  private draw() {
    const s = this.setup;
    if (s && s.step !== 'overwrite') {
      this.root.innerHTML = `<div class="t-inner t-setup">${this.setupHtml(s)}</div>`;
      // big text on a small window can outgrow the screen: keep the current choice in view, and on a card with
      // nothing to choose (Ready?, How to play) the footer with its keys
      const box = this.root.querySelector<HTMLElement>('.t-setup');
      const sel = box?.querySelector('.sel');
      if (sel) sel.scrollIntoView({ block: 'nearest' });
      else if (box) box.scrollTop = box.scrollHeight;
      return;
    }
    const body = this.options ? this.optionsBody() : s ? this.overwriteHtml() : this.menuHtml();
    // only the part below the logo is drawn again, so the lockup's entrance never replays on a keystroke
    let main = this.root.querySelector<HTMLElement>('.t-main');
    if (!main) {
      this.root.innerHTML = `<div class="t-inner t-main">${logoHtml(!this.logoShown)}</div><div class="t-credit">No mouse required. Or allowed.</div>`;
      this.logoShown = true;
      main = this.root.querySelector<HTMLElement>('.t-main');
    }
    if (main) {
      const tag = main.querySelector('.tag');
      while (main.lastElementChild && main.lastElementChild !== tag) main.lastElementChild.remove();
      main.insertAdjacentHTML('beforeend', body);
    }
    this.keepInView();
  }

  /**
   * Big text on a small window can make the menu taller than the screen: scroll it so the chosen row sits in the
   * middle, which also brings the footer into view at the end of the list. (The setup screens do the same.)
   */
  private keepInView() {
    const box = this.root.querySelector<HTMLElement>('.t-main');
    if (!box || box.scrollHeight <= box.clientHeight) return;
    // the credits have nothing to choose: their footer, with its keys, stays in view (j and k scroll the rest)
    if (this.screen === 'credits') {
      box.scrollTop = box.scrollHeight;
      return;
    }
    const sel = box.querySelector<HTMLElement>('li.sel, .confirm');
    if (!sel) return;
    box.scrollTop = Math.max(0, sel.offsetTop + sel.offsetHeight / 2 - box.clientHeight / 2);
  }

  private menuHtml(): string {
    const o = this.opening;
    const rows = this.items.map((it, i) => {
      const loading = o?.id === it.id;
      const note = loading ? 'Loading…' : it.note;
      return `<li class="${i === this.sel ? 'sel' : ''}${loading ? ' loading' : ''}"><span class="lbl">${it.label}</span><span class="note">${esc(note)}</span></li>`;
    });
    const notice = this.notice ? `<div class="t-notice" role="status">${esc(this.notice)}</div>` : '';
    const foot = o
      ? `<div class="t-foot">Opening ${esc(o.label)}… ${GAP} <kbd>Esc</kbd> cancel</div>`
      : `<div class="t-foot"><kbd>j</kbd><kbd>k</kbd> choose ${GAP} <kbd>⏎</kbd> select</div>`;
    return `<ul class="menu">${rows.join('')}</ul>${notice}${foot}`;
  }

  private optionsBody(): string {
    if (this.screen === 'data' && this.data) return this.data.html();
    if (this.screen === 'credits') return creditsHtml();
    return this.optionsHtml();
  }

  private optionsHtml(): string {
    const rows = this.optRows.map((r, i) => `<li class="${i === this.optSel ? 'sel' : ''}"><span class="lbl">${r.label}</span>${r.value()}</li>`);
    const row = this.optRows[this.optSel];
    const help = row.help;
    const use = row.open ? '<kbd>⏎</kbd> open' : '<kbd>h</kbd><kbd>l</kbd> adjust';
    return `<ul class="menu opts">${rows.join('')}</ul>
      <div class="o-help">${help ? esc(help) : '&nbsp;'}</div>
      <div class="t-foot"><kbd>j</kbd><kbd>k</kbd> choose ${GAP} ${use} ${GAP} <kbd>q</kbd> back</div>`;
  }

  /* ---------- the screens Options opens ---------- */

  private openData() {
    this.screen = 'data';
    this.data = new SaveDataScreen({
      store: () => {
        try {
          return typeof localStorage === 'undefined' ? null : localStorage;
        } catch {
          return null;
        }
      },
      download: downloadText,
      pick: pickTextFile,
      restart: () => this.restartSoon(),
      now: () => new Date(),
      nameOf: (map) => art?.maps[map]?.name,
      sfx: (name) => audio.sfx(name),
      changed: () => this.entered && this.screen === 'data' && this.draw(),
    });
  }

  private closeScreen() {
    this.data?.close();
    this.data = null;
    this.screen = null;
  }

  /**
   * Everything was replaced (an imported save) or erased: the game starts again from what storage now holds, after
   * a moment to read the card. A page that starts over is the one way to be sure nothing still held in memory (the
   * play clock, a cached setting) is written back over it.
   */
  private restartSoon() {
    void import('../achievements/clock').then(
      (c) => c.haltPlayClock(),
      () => {},
    );
    setTimeout(() => this.app.restart(), RESTART_MS);
  }

  private screenKey(tok: string) {
    if (this.screen === 'data' && this.data) {
      if (this.data.key(tok) === 'back') this.closeScreen();
      this.draw();
      return;
    }
    // the credits
    if (tok === 'o') {
      window.open(SOURCE_URL, '_blank', 'noopener');
      audio.sfx('menuSelect');
      return;
    }
    if (tok === 'j' || tok === 'k' || tok === '<Down>' || tok === '<Up>') {
      const box = this.root.querySelector<HTMLElement>('.t-main');
      if (box) box.scrollTop += (tok === 'j' || tok === '<Down>' ? 1 : -1) * Math.max(24, box.clientHeight / 6);
      return;
    }
    if (BACK.includes(tok) || tok === '<CR>' || tok === 'h' || tok === '<Left>') {
      this.closeScreen();
      audio.sfx('menuBack');
      this.draw();
    }
  }

  private overwriteHtml(): string {
    const save = loadSave();
    const what = save ? `Your adventure in <em>${esc(art?.maps[save.map]?.name ?? 'the Buffer')}</em> (${DIFFICULTY_INFO[save.difficulty].name})` : 'Your saved adventure';
    return `<div class="confirm">Start over? ${what} will be erased.<br><kbd>y</kbd> yes, start fresh ${GAP} <kbd>n</kbd> no</div>`;
  }

  private setupHtml(s: NewGameSetup): string {
    const head = (title: string) =>
      `<div class="s-head">${s.stepNumber ? `<div class="s-step">New adventure · ${s.stepNumber} / ${s.stepCount}</div>` : ''}<h2>${title}</h2></div>`;
    const foot = (...parts: string[]) => `<div class="t-foot">${parts.join(GAP)}</div>`;
    const back = '<kbd>Esc</kbd> back';
    switch (s.step) {
      case 'difficulty':
        return head('Choose your difficulty') + cardsHtml(s.difficulty) + foot('<kbd>h</kbd><kbd>l</kbd> choose', '<kbd>⏎</kbd> next', back);
      case 'familiarity':
        return head('How well do you know Vim?') + familiarityHtml(s.familiarity) + foot('<kbd>j</kbd><kbd>k</kbd> choose', '<kbd>⏎</kbd> next', back);
      case 'confirm':
        // the how-to card may still follow: only the last step begins the adventure
        return head('Ready?') + confirmHtml(s.difficulty, s.familiarity) + foot(s.begins ? '<kbd>⏎</kbd> begin the adventure' : '<kbd>⏎</kbd> next', back);
      case 'howto':
        return head('How to play') + howToHtml(s.difficulty) + foot('<kbd>⏎</kbd> begin the adventure', back);
      default:
        return '';
    }
  }

  /* ---------- keys ---------- */

  key(tok: string, repeat = false) {
    // a held key may slide a choice along, but never confirms one
    if (repeat && !this.repeatable(tok)) return;
    if (this.opening) this.openingKey(tok);
    else if (this.options) this.optionsKey(tok);
    else if (this.setup) this.setupKey(this.setup, tok);
    else this.menuKey(tok);
  }

  private repeatable(tok: string): boolean {
    if (['j', 'k', '<Down>', '<Up>'].includes(tok)) return true;
    // a held l slides a value along, but never opens a screen or acts on one
    const sliding = this.options && !this.screen && !this.optRows[this.optSel].open;
    return ['h', 'l', '<Left>', '<Right>'].includes(tok) && (sliding || this.setup?.step === 'difficulty');
  }

  private menuKey(tok: string) {
    if (tok === 'j' || tok === '<Down>') {
      this.sel = (this.sel + 1) % this.items.length;
      audio.sfx('menuMove');
    } else if (tok === 'k' || tok === '<Up>') {
      this.sel = (this.sel + this.items.length - 1) % this.items.length;
      audio.sfx('menuMove');
    } else if (tok === '<CR>' || tok === ' ' || tok === 'l') {
      audio.sfx('menuSelect');
      this.notice = null;
      const id = this.items[this.sel].id;
      if (id === 'continue') return this.app.adventure(false);
      if (id === 'arena') return this.app.arena();
      if (id === 'golf') return this.app.golf({ onExit: () => this.app.title() });
      if (id.startsWith('mode:')) {
        const m = listModes().find((x) => `mode:${x.id}` === id);
        if (m) this.openMode(m);
        return;
      }
      if (id === 'new') {
        const hasSave = loadSave() !== null;
        this.setup = new NewGameSetup({ hasSave, showHowTo: !hasSave && !howToSeen() });
      } else {
        this.options = true;
      }
    } else return;
    this.draw();
  }

  /**
   * Open a mode whose code (and for some, content) loads first. Meanwhile its row says so and the menu waits:
   * other choices are ignored and Esc cancels. The scene is shown only if the player is still waiting for it on
   * this title; a load that fails says so on screen.
   */
  private openMode(m: ModeEntry) {
    const token = ++this.openings;
    const id: Item['id'] = `mode:${m.id}`;
    this.opening = { id, label: m.label, token };
    this.draw();
    const current = () => this.opening?.token === token && this.app.game.scene === this;
    let pending: Promise<Scene>;
    try {
      pending = m.open(this.app);
    } catch (err) {
      pending = Promise.reject(err);
    }
    pending.then(
      (scene) => {
        if (!current()) return;
        this.opening = null;
        if (this.app.game.busy) return this.draw();
        this.app.game.go(scene, m.via ?? 'fade');
      },
      (err: unknown) => {
        if (!current()) return;
        console.error(`[glyphwalker] ${m.label} failed to load`, err);
        this.opening = null;
        this.notice = `${m.label} could not load. Check your connection, then press Enter to try again.`;
        audio.sfx('locked');
        this.draw();
      },
    );
  }

  private openingKey(tok: string) {
    if (!BACK.includes(tok)) return;
    // the player gave up waiting: the scene is dropped when it arrives
    this.opening = null;
    audio.sfx('menuBack');
    this.draw();
  }

  private optionsKey(tok: string) {
    if (this.screen) return this.screenKey(tok);
    const n = this.optRows.length;
    const row = this.optRows[this.optSel];
    if (row.open && (tok === '<CR>' || tok === 'l' || tok === ' ' || tok === '<Right>')) {
      row.open();
      audio.sfx('menuSelect');
      this.draw();
      return;
    }
    if (tok === 'j' || tok === '<Down>') {
      this.optSel = (this.optSel + 1) % n;
      audio.sfx('menuMove');
    } else if (tok === 'k' || tok === '<Up>') {
      this.optSel = (this.optSel + n - 1) % n;
      audio.sfx('menuMove');
    } else if (tok === 'h' || tok === 'l' || tok === '<Left>' || tok === '<Right>') {
      if (row.open) return;
      row.adjust(tok === 'h' || tok === '<Left>' ? -1 : 1);
      audio.sfx('menuSelect');
    } else if (BACK.includes(tok) || tok === '<CR>') {
      this.options = false;
      this.buildItems(); // the Arena and Golf notes name the mode
      audio.sfx('menuBack');
    } else return;
    this.draw();
  }

  private setupKey(s: NewGameSetup, tok: string) {
    // a card with nothing to choose may still be taller than the window: j and k scroll it
    if ((s.step === 'confirm' || s.step === 'howto') && ['j', 'k', '<Down>', '<Up>'].includes(tok)) {
      const box = this.root.querySelector<HTMLElement>('.t-setup');
      if (box) box.scrollTop += (tok === 'j' || tok === '<Down>' ? 1 : -1) * Math.max(24, box.clientHeight / 6);
      return;
    }
    const from = s.step;
    const ev = s.key(tok);
    const sound = SOUND[ev];
    if (sound) audio.sfx(sound);
    if (ev === 'start') {
      if (from === 'howto') markHowToSeen();
      this.app.adventure(true, s.difficulty, s.familiarity);
      return;
    }
    if (ev === 'cancel') this.setup = null;
    if (ev !== 'none') this.draw();
  }

  /* ---------- the world behind the menu ---------- */

  update(dt: number) {
    this.time += dt;
    // reading a menu takes a while: only a long silence suggests that something is eating the keys
    if (!this.keyHelpShown && this.time > KEY_HELP_AFTER && this.app.game.keysSeen === 0) {
      this.keyHelpShown = true;
      this.root.appendChild(
        el(
          'div',
          't-keyhelp',
          'Keys not reaching the game? A browser extension may be catching them. Click the page once, or switch the extension off for this site.',
        ),
      );
    }
    const v = this.view;
    if (!v || !art) return;
    this.artAge += dt;
    v.update(dt);
    const m = v.map;
    const T = art.tile;
    const cx = (m.w * T) / 2 + Math.sin(this.time * 0.07) * m.w * T * 0.3;
    const cy = (m.h * T) / 2 + Math.sin(this.time * 0.11 + 1) * m.h * T * 0.22;
    v.follow(cx, cy, dt, this.artAge < 0.1);
  }

  render(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const v = this.view;
    if (!v || !art) {
      ctx.fillStyle = '#0d0e1a';
      ctx.fillRect(0, 0, w, h);
      return;
    }
    const T = art.tile;
    const actors: Actor[] = [];
    for (const e of v.map.ents) {
      const d = e.def;
      const name = d.t === 'npc' ? d.sprite : d.t === 'chest' ? 'chest' : d.t === 'shrine' ? 'shrine' : d.t === 'sign' ? 'sign' : d.t === 'bug' ? d.kind : null;
      if (name) actors.push({ x: e.x * T, y: e.y * T, sprite: sprite(name), shadow: 11, z: d.t === 'bug' ? Math.abs(Math.sin(this.time * 4)) * 2 : 0 });
    }
    v.draw(ctx, w, h, actors, 0.45);
    // the hamlet fades in under the menu when it arrives after the first frame
    const fade = getSettings().calm ? 0 : 1 - this.artAge / ART_FADE;
    if (fade > 0) {
      ctx.fillStyle = `rgba(13, 14, 26, ${fade.toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }
  }
}

/* ---------- the New Adventure screens ---------- */

function cardsHtml(sel: Difficulty): string {
  const cards = DIFFICULTIES.map((d) => {
    const info = DIFFICULTY_INFO[d];
    return `<div class="d-card d-${d}${d === sel ? ' sel' : ''}">
      <div class="d-name">${esc(info.name)}</div>
      <div class="d-tag">${esc(info.tagline)}</div>
      ${hearts(rules(d).world.startHearts)}
      <ul class="d-points">${info.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
    </div>`;
  });
  const warn = DIFFICULTY_WARNING[sel];
  return `<div class="d-cards">${cards.join('')}</div>
    <div class="d-warn${warn ? ' show' : ''}">${warn ? esc(warn) : '&nbsp;'}</div>`;
}

function familiarityHtml(sel: Familiarity): string {
  const rows = FAMILIARITIES.map((f) => {
    const info = FAMILIARITY_INFO[f];
    return `<li class="${f === sel ? 'sel' : ''}"><span class="lbl">${esc(info.label)}</span><span class="note">${rich(info.blurb)}</span></li>`;
  });
  return `<ul class="menu f-list">${rows.join('')}</ul>`;
}

function confirmHtml(d: Difficulty, f: Familiarity): string {
  const info = DIFFICULTY_INFO[d];
  const kit = startKit(f);
  // the grimoire's pages, runes and scrolls alike (it counts them all as pages)
  const pages = kit.scrolls.map((id) => esc(scrollById(id).title)).join(', ');
  const row = (k: string, v: string) => `<div class="c-row"><span class="c-k">${k}</span><span class="c-v">${v}</span></div>`;
  return `<div class="c-card">
    ${row('Difficulty', `<b class="c-mode d-${d}">${esc(info.name)}</b> <span class="dim">${esc(info.tagline)}</span>`)}
    ${row('Vim', esc(FAMILIARITY_INFO[f].label))}
    ${row('Hearts', hearts(rules(d).world.startHearts))}
    ${row('Runes', keycaps(['h', 'j', 'k', 'l', ...kit.runes]))}
    ${row('Pages', pages)}
  </div>`;
}

function howToHtml(d: Difficulty): string {
  const row = (keys: string, text: string) => `<div class="h-row"><span class="h-keys">${keys}</span><span class="h-text">${text}</span></div>`;
  const stuck = rules(d).battle.hintRungs > 0 ? 'Stuck? <kbd>:hint</kbd> helps.' : 'This difficulty gives no hints.';
  return `<div class="c-card howto">
    ${row(keycaps(['h', 'j', 'k', 'l']), 'Walk west, south, north, east. A count repeats: <kbd>5j</kbd>')}
    ${row(keycaps(['<CR>']), 'Talk and open things: walk into them, or press Enter.')}
    ${row('<kbd>:help</kbd>', 'Your grimoire: every key you have learned so far.')}
    ${row('<kbd>:map</kbd>', 'Every region you have found, and what is left in each.')}
    ${row('<kbd>:w</kbd><kbd>:wq</kbd>', 'Save, or save and go back to the title. <kbd>:q!</kbd> leaves without saving.')}
    ${row(`<img class="h-bug" src="${spriteUrl('slime', 3)}" alt="">`, `Bugs scramble text. Mend it with real Vim edits before their clock runs out. ${stuck}`)}
  </div>`;
}
