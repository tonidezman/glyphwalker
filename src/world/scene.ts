import { heroSprite } from './heroFrame';
import type { App } from '../app';
import { audio, type SfxName } from '../audio';
import type { Scene } from '../core/game';
import { HOME_FLAG, writeSave, type Dir, type SaveData } from '../core/save';
import { clamp, easeInOut, el, esc, lerp, rich } from '../core/util';
import { P } from '../gfx/spriteData';
import { sprite, spriteUrl } from '../gfx/sprites';
import { TILE } from '../gfx/tiles';
import { teeBests } from '../golf/bests';
import { isHoleCleared } from '../golf/progress';
import { getSettings, rules } from '../rules';
import { Card, DialogBox, Grimoire, Toasts, WorldMap, type Modal } from '../ui/widgets';
import { patternRefusal } from '../vim/pattern';
import { exCommandName } from '../vim/telemetry';
import { ENEMIES } from '../battle/challenges';
import { bugKindOf, npcByDialog, sealsFor } from './atlas';
import { cellKey, explore, groundBeyond, roomOpen, type Reckoning } from './explore';
import { hasRune, RUNE_NAMES, scrollById } from './content';
import { DIALOGS, lessonLines, TEACHERS, tipFrom, type Dialog } from './dialogs';
import { danceText, follow, homing, MAX_PLAYBACK, melt, playback, Recorder, resting, watchers, type DanceBook } from './dance';
import { LiftedGates } from './gates';
import { deleteMarks, getMark, isMarkName, lastOffset, listMarks, markList, setMark, wrapped, type MarkBook, type MarkSpot } from './jumps';
import { tokens, WorldKeys, type WorldCmd } from './keys';
import type { Lectern } from './lectern';
import {
  applyProgress,
  cellAt,
  DIRS,
  entAt,
  JUMP_MOTIONS,
  jumpTo,
  keywordAt,
  paintRoom,
  parseMap,
  parseSearch,
  resolveMotion,
  roomAt,
  searchHits,
  searchMotion,
  standable,
  stepsClear,
  type Ent,
  type GameMap,
  type Motion,
  type Room,
  type SearchOffset,
  type Why,
} from './logic';
import { MAPS } from './maps';
import { EDIT_RUNES, readEx, solvedByUndo, torn, type ScriptBook } from './script';
import { pageOf, readFlag, secretTally, survey, visitFlag } from './survey';
import {
  bugDelay,
  bugHunts,
  defeatNote,
  hazardHit,
  heartsText,
  hurts,
  nearestOpen,
  planDefeat,
  settleDefeat,
  shrineHeals,
  startVisit,
  wakeHp,
  type DefeatCause,
  type Visit,
  type WakePlan,
} from './stakes';
import { gutterLabels, WorldView, type Actor, type Highlight, type Label } from './view';

type Anim =
  | { kind: 'step' | 'leap' | 'dash' | 'warp'; fx: number; fy: number; tx: number; ty: number; t: number; dur: number }
  | { kind: 'bump'; dx: number; dy: number; t: number; dur: number }
  | { kind: 'slash'; t: number; dur: number };

/**
 * The save as the world keeps it: the region visit, marks, last search and dances ride along, so they survive a
 * reload. `fight` names the bug being fought while a battle is on (a reload counts that fight as lost), and the
 * tallies keep the time played (`playMs`; a tally, so `:q` never minds it).
 */
type WorldSave = SaveData & MarkBook & DanceBook & ScriptBook & { visit?: Visit; fight?: string };

const FACE: Record<Dir, [number, number]> = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
const TINTS: Record<string, Record<string, string>> = {
  teal: { p: P.teal },
  red: { p: P.red },
  orange: { p: '#c96a3a' },
  violet: { p: '#6a3a9a' },
  gold: { p: '#a8741c' },
};
/** A seal glows in the colour of the family whose warden holds it. */
const SEAL_GLOW: Partial<Record<string, string>> = {
  crab: P.red,
  cricket: P.lime,
  eel: P.sky,
  wasp: P.yellow,
  klik: P.pink,
  owl: P.cyan,
  spider: P.lgray,
  mole: P.tan,
  shifter: P.teal,
  toad: P.green,
  automaton: P.orange,
};
/** Act II's world runes, shown in the rune bar once the Scriptorium is open. */
const ACT2_RUNES = ['}', 'm', '/', 'q'];
/** The Vim mode a lectern shows, as Vim's status line names it. */
const MODE_LABEL: Record<string, string> = { normal: 'NORMAL', insert: 'INSERT', visual: 'VISUAL', vline: 'V-LINE', vblock: 'V-BLOCK', cmdline: 'COMMAND' };
/** Keys that, typed beside a lectern, step up to it and start there: a selection, or taking a change back (or again). */
const LECTERN_KEYS = new Set(['v', 'V', '<C-v>', '<C-q>', 'u', 'U', '<C-r>']);
/**
 * How a command line run at a lectern sounds when it moves stones, by the rune it belongs to: a sweep clears rows,
 * the press works each row, a substitution rewrites, and line commands slide rows. (exCommandName names them.)
 */
const EX_SOUND: Readonly<Record<string, SfxName>> = {
  ':g': 'sweep',
  ':v': 'sweep',
  ':normal': 'clank',
  ':s': 'substitute',
  ':&': 'substitute',
  ':&&': 'substitute',
  ':~': 'substitute',
  ':d': 'rowMove',
  ':m': 'rowMove',
  ':t': 'rowMove',
  ':j': 'rowMove',
  ':put': 'rowMove',
  ':sort': 'rowMove',
  ':>': 'rowMove',
  ':<': 'rowMove',
};
/** The press strikes once for each row a `:normal` worked, up to this many. */
const PRESS_STRIKES = 8;
/** Seconds after a hazard hit during which further bumps bounce for free. */
const HURT_GRACE = 0.6;
/** `:mes`, `:mess` ... `:messages`, as Vim abbreviates it. */
const MESSAGES = /^mes(s(a(g(e(s)?)?)?)?)?$/;
/** `:reg`, `:registers`, `:di`, `:display`. */
const REGISTERS = /^(reg(i(s(t(e(r(s)?)?)?)?)?)?|di(s(p(l(a(y)?)?)?)?)?)$/;
/** `:wq`, `:x`, `:xit`, `:exit`, `:wqa`, `:xa` and their `!` forms: write, then back to the title. */
const WRITE_QUIT = /^(wq|x|xit|exi|exit|wqa|wqall|xa|xall)!?$/;
/** `:q`, `:quit`, `:qa`, `:qall` (refused with unwritten changes) and their `!` forms (never refused). */
const QUIT = /^(q|qu|qui|quit|qa|qal|qall|quita|quitall)!?$/;
/** `:ls`, `:buffers`, `:files`: the regions, as Vim lists its buffers. */
const BUFFERS = /^(ls|buffers|files)$/;
/** Motions whose count picks a place in a buffer (a line, a percentage), which the world cannot copy. */
const COUNTED: Partial<Record<string, string>> = {
  G: 'In a buffer a count picks the line: `3G` goes to line 3. Out here `G` just dashes down.',
  gg: 'In a buffer a count picks the line: `3gg` goes to line 3. Out here `gg` just dashes up.',
  $: 'In a buffer `3$` runs to the end of the third line down. Out here `$` just dashes along the row.',
  '%': 'In a buffer `50%` jumps halfway down the file. Out here `%` only warps between brackets.',
};
/** Wax and the drones' cradles share one honey glow. */
const WAX_GLOW = 'rgba(255,190,80,0.3)';
/** Play time stops counting after this many seconds without a key: a window left open is not play. */
const IDLE_PLAY = 60;
/** A fight or a shrine counts for at most this long (a tab left hidden in one does not count for hours). */
const AWAY_PLAY_MS = 20 * 60_000;
/** How long a chest is seen opening before the card for its page comes up. */
const CARD_DELAY = 0.45;
/**
 * After a dialog (or any card) closes, Enter and Space talk to no one for this long, and each one pressed meanwhile
 * starts the wait again: mashing Enter through a lesson ends with the lesson, instead of starting it over (the golf
 * medal card's CARD_GUARD). Walking into someone still talks at once.
 */
const TALK_GUARD = 0.4;
const WRITE_ERROR = 'E514: Write error (storage full or blocked?)';

/** The top-down adventure: one hero, one map at a time, Vim motions for legs. */
export class WorldScene implements Scene {
  /**
   * Held h j k l walk the hero here (Scene.walks in src/core/game.ts): they repeat at the Fast pace. Declared on the
   * class so a world opened from anywhere (the ending's "keep exploring" too) walks; App.adventure sets it as well.
   */
  readonly walks = true;
  private maps = new Map<string, GameMap>();
  private map: GameMap;
  private view: WorldView;
  private save: WorldSave;
  private visit: Visit;
  private root = el('div', 'world-ui');
  private status = el('div', 'statusline');
  private banner = el('div', 'banner');
  private toasts = new Toasts();
  private modal: Modal | null = null;

  private hx: number;
  private hy: number;
  private facing: Dir;
  private anim: Anim | null = null;
  private walkPhase = 0;
  private queue: string[] = [];
  /** Counts, keys waiting for another, `;` and `,`: read the same way the tests read them. */
  private keys = new WorldKeys();
  private cmd: string | null = null;
  private repeat: { key: string; left: number } | null = null;
  private rec = new Recorder();
  /** A dance being played back: the keys still to send, the drones copying it, how many keys it has sent. */
  private dance: { keys: string[]; watchers: Ent[]; sent: number } | null = null;
  /** Drones the camera keeps in the picture, and for how many more seconds after their dance. */
  private watching: { drones: Ent[]; left: number } | null = null;
  /** The `/` or `?` prompt being typed, with the count typed before it. */
  private search: { back: boolean; text: string; count: number } | null = null;
  private gates = new LiftedGates();
  private prev: { x: number; y: number };
  /** Where the next fade lands: an exit's spawn, or a capital mark's tile. */
  private pendingMap: { to: string; at?: string; x?: number; y?: number } | null = null;
  private pendingWake: WakePlan | null = null;
  /** Down and out: input is ignored until the wake-up. */
  private fainting = false;
  private hurtGrace = 0;
  /** After a hazard hit, a held key must be released before it walks again. */
  private holdBlock = false;
  /** The only queued key was put there by a held key (not typed). */
  private heldStep = false;
  private lastLesson: string | null = null;
  private bugTimers = new Map<string, number>();
  /** Where bugs and drones are drawn: they glide toward their tiles. */
  private bugPos = new Map<string, { x: number; y: number }>();
  private bugCooldown = 0;
  private dirty = true;
  private snapCam = true;
  /** Golf bests on the tee the adventure's mode plays (shrines follow it). */
  private golfBest = teeBests();
  /** Shrine holes cleared under the mode's golf rules (`clearWith`), worked out once per world entry. */
  private cleared = new Map<string, boolean>();
  private hinted = new Set<string>();
  private w = 0;
  private h = 0;
  private bannerFor = '';
  /** The save as last written, so `:q` can tell whether anything would be lost. */
  private written = '';
  /** The scene is on screen (a hidden tab writes the save only then). */
  private attached = false;
  /** Toasts sit at the bottom of the view while the hero is in its top third. */
  private toastsLow = false;
  /** At this lectern the toasts sit low: the map's edge held the room up under them at the top (see frameLectern). */
  private lecternToastsLow = false;
  /**
   * The card a chest's page is announced with, still to come (the page itself is already in the save). It waits
   * out its delay on the scene's own clock, so it never comes up over a battle, a fade or another scene.
   */
  private news: { lesson: string; chest: string; gates: Ent[]; wait: number } | null = null;
  /** Said when the hero wakes, before the wake-up itself (a fight the page closed on). */
  private wakeNote = '';
  /** Seconds since the last key, for play time. */
  private sinceKey = 0;
  /** Seconds left before Enter or Space may talk to anyone again (see TALK_GUARD). */
  private talkGuard = 0;
  /** The lectern code, once fetched (it brings the Vim engine): the Undertext's script rooms need it. */
  private lecternMod: typeof import('./lectern') | null = null;
  /** Each script room's open buffer in this land, by room id: its undo history lasts the visit. */
  private lecterns = new Map<string, Lectern>();
  /** The lectern the hero stands at, editing its room: every key goes to its buffer. */
  private inscribe: { ent: Ent; room: Room; lectern: Lectern } | null = null;
  /** A lectern being stepped up to while its code loads, and the keys typed meanwhile. */
  private lecternWait: { ent: Ent; keys: string[]; passing: boolean } | null = null;
  /** Per room, this visit: keys typed at its lectern, changes of the hero's still standing, and whether one was taken back. */
  private roomTally = new Map<string, { keys: number; changes: number; undone: boolean }>();
  /** Per room: the ground it leads to, reckoned from its lectern (to tell when it opens; see groundBeyond). */
  private beyond = new Map<string, Set<string>>();

  constructor(
    private app: App,
    save: SaveData,
  ) {
    this.save = save as WorldSave;
    if (!MAPS[save.map]) {
      save.map = 'hamlet';
      save.x = -1;
    }
    // a shrine in a land this build does not have (or off its edge) is nowhere to wake: a fall wakes at the entry
    const cp = save.checkpoint;
    if (cp && !(MAPS[cp.map] && cellAt(this.getMap(cp.map), cp.x, cp.y))) delete save.checkpoint;
    this.map = this.getMap(save.map);
    this.markVisited();
    // a visit snapshot without the land's changes predates the current rules: this arrival starts a new one
    const known = this.save.visit?.map === save.map && save.x >= 0 && Array.isArray(this.save.visit.undo);
    // a position saved without a region visit may come from an older layout of the map: keep it only if
    // it can still be walked to from the entrance, so nobody wakes inside a wall or a sealed vault
    const start = known || this.reachable(save.x, save.y) ? nearestOpen(this.map, save.x, save.y) : entrySpawn(this.map);
    this.hx = save.x = start.x;
    this.hy = save.y = start.y;
    this.facing = save.facing;
    this.prev = { x: this.hx, y: this.hy };
    this.visit = known ? this.save.visit! : this.beginVisit();
    // a hero written down and out, or in the middle of a fight (the page closed on it), has lost: the defeat
    // is settled as he arrives (enter() wakes him), so a reload never dodges one
    const fought = this.save.fight !== undefined;
    delete this.save.fight;
    if (fought || save.hp <= 0) {
      const plan = this.wakePlan(fought ? 'battle' : 'hazard');
      // there is no fight to retry after a reload: shake it off where you stand
      this.pendingWake = plan.refight ? this.wakePlan('hazard') : plan;
      if (fought) this.wakeNote = 'The page closed in the middle of a fight, so the fight counts as lost.';
    }
    // what storage holds: a save loaded and put where it can stand has nothing unwritten yet
    this.written = this.snapshot();
    const talks = save.flags.filter((f) => f.startsWith('talk:'));
    this.lastLesson = talks.length ? talks[talks.length - 1].slice(5) : null;
    this.view = new WorldView(this.map);
    this.root.append(this.banner, this.toasts.el, this.status);
  }

  private getMap(id: string): GameMap {
    let m = this.maps.get(id);
    if (!m) {
      m = parseMap(MAPS[id]);
      applyProgress(m, this.save);
      this.maps.set(id, m);
    }
    return m;
  }

  private reachable(x: number, y: number): boolean {
    if (x < 0 || !standable(cellAt(this.map, x, y))) return false;
    const from = entrySpawn(this.map);
    const s = this.save;
    const run = explore([this.map.id, from.x, from.y], { runes: s.runes, collect: false, travel: false, progress: s });
    return run.cells.has(cellKey(this.map.id, x, y));
  }

  /** A fresh region visit starts at the hero's feet (Hardcore rewinds to it). */
  private beginVisit(): Visit {
    this.visit = startVisit(this.save, { map: this.map.id, x: this.hx, y: this.hy });
    this.save.visit = this.visit;
    return this.visit;
  }

  private setMap(id: string) {
    this.gates.dropAll(this.map);
    this.lecterns.clear();
    this.roomTally.clear();
    this.beyond.clear();
    this.inscribe = null;
    this.map = this.getMap(id);
    // a warden beaten elsewhere may have broken a seal here since this land was last loaded (and drones go home)
    applyProgress(this.map, this.save);
    this.view.setMap(this.map);
    this.bugPos.clear();
    this.bugTimers.clear();
    this.markVisited();
  }

  /** The world map shows a region once the hero has set foot in it. */
  private markVisited() {
    const f = visitFlag(this.map.id);
    if (!this.save.flags.includes(f)) this.save.flags.push(f);
  }

  /* ---------- scene lifecycle ---------- */

  enter() {
    if (this.pendingMap) {
      const { to, at, x, y } = this.pendingMap;
      this.pendingMap = null;
      const first = !this.save.flags.includes(visitFlag(to));
      this.setMap(to);
      const sp = at ? this.map.spawns[at] : nearestOpen(this.map, x ?? 0, y ?? 0);
      this.hx = sp.x;
      this.hy = sp.y;
      this.prev = { x: sp.x, y: sp.y };
      this.beginVisit();
      this.persist();
      // a first step into the Undertext can earn an achievement (the stairs down): look once the save holds it
      if (first && pageOf(to) === 'undertext') this.app.noteAchievements(1500);
    }
    if (this.pendingWake) {
      const plan = this.pendingWake;
      this.pendingWake = null;
      this.wake(plan);
    }
    this.anim = null;
    this.queue.length = 0;
    this.repeat = null;
    this.dance = null;
    this.keys.clear();
    // a prompt half typed when something took the hero away (a bug's lunge) is gone, as an interrupted Vim prompt is
    this.cmd = null;
    this.search = null;
    this.inscribe = null;
    this.lecternWait = null;
    this.snapCam = true;
    this.golfBest = teeBests();
    this.cleared.clear();
    this.app.game.ui.appendChild(this.root);
    this.attached = true;
    document.addEventListener('visibilitychange', this.onHide);
    window.addEventListener('pagehide', this.onPageHide);
    document.fonts?.addEventListener('loadingdone', this.onFonts);
    audio.music(this.view.theme.music);
    if (this.bannerFor !== this.map.id) {
      this.bannerFor = this.map.id;
      this.showBanner(this.map.name);
    } else {
      // re-attaching the UI would otherwise replay the banner's animation
      this.banner.classList.remove('show');
    }
    this.dirty = true;
    if (!this.save.flags.includes('intro')) {
      this.save.flags.push('intro');
      // a hero who starts with every rune knows how to walk: no newcomer's toast
      if (!this.save.flags.includes(HOME_FLAG)) setTimeout(() => this.toasts.show('Move with `h` `j` `k` `l`. Walk into people and things to interact.', 6000), 900);
      this.persist();
    }
    if (this.save.flags.includes('act2') && !this.save.flags.includes('act2:told')) {
      this.save.flags.push('act2:told');
      setTimeout(() => {
        audio.sfx('seal');
        this.toasts.show('Behind the throne the seal is broken. Stairs climb north into the dark, toward the scratch of a thousand quills.', 7000);
      }, 900);
      this.persist();
    }
    if (this.save.flags.includes('act2:done') && !this.save.flags.includes('act3:told')) {
      this.save.flags.push('act3:told');
      setTimeout(() => {
        audio.sfx('seal');
        this.toasts.show('Far below the Scriptorium, under the deepest shelf of the stacks, a seal has cracked. Stairs lead down to where the text is raw.', 7000);
      }, 900);
      this.persist();
    }
  }

  exit() {
    this.root.remove();
    this.attached = false;
    document.removeEventListener('visibilitychange', this.onHide);
    window.removeEventListener('pagehide', this.onPageHide);
    document.fonts?.removeEventListener('loadingdone', this.onFonts);
  }

  /** A font the status line uses loads late (on first use): its width changes, so it is measured again. */
  private onFonts = () => {
    this.dirty = true;
  };

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.view.resize(w, h);
    this.snapCam = true;
    // a narrower window may need the compact status line (or no longer need it)
    this.dirty = true;
  }

  private showBanner(text: string) {
    this.banner.textContent = text;
    this.banner.classList.remove('show');
    void this.banner.offsetWidth;
    this.banner.classList.add('show');
  }

  /** Where the hero stands, as a save should record it: mid-move, the tile the move is landing on. */
  private stamp() {
    const s = this.save;
    const a = this.anim;
    const landing = a && 'tx' in a ? { x: a.tx, y: a.ty } : { x: this.hx, y: this.hy };
    s.map = this.map.id;
    s.x = landing.x;
    s.y = landing.y;
    s.facing = this.facing;
  }

  /** Write the save; false when storage refused it (full, or blocked), and then `:q` still guards what is unwritten. */
  private persist(): boolean {
    this.stamp();
    // a hero who is down is written as the wake-up will leave him: a reload while the screen fades keeps the defeat
    if (this.pendingWake) {
      const woken = this.woken(this.pendingWake);
      const ok = store(woken);
      // the write gave the copy a new revision (see writeSave): the save in hand takes it too, or its next write
      // would look older than storage and be refused as another tab's adventure
      if (woken.rev !== undefined) this.save.rev = woken.rev;
      return ok;
    }
    const ok = store(this.save);
    if (ok) this.written = this.snapshot();
    return ok;
  }

  /** A copy of the save as the wake-up will leave it: the region rewound (if the plan says so), the hero where he wakes. */
  private woken(plan: WakePlan): WorldSave {
    const s = JSON.parse(JSON.stringify(this.save)) as WorldSave;
    // the save carries the visit (beginVisit puts it there); a copy of it, so the rewind leaves the scene's alone
    const visit = s.visit ?? (JSON.parse(JSON.stringify(this.visit)) as Visit);
    settleDefeat(s, visit, plan, (id) => this.chestLesson(id));
    s.map = plan.at.map;
    s.x = plan.at.x;
    s.y = plan.at.y;
    s.facing = 'down';
    // waking in another land starts a visit there, as wake() does
    s.visit = plan.at.map === visit.map ? visit : startVisit(s, plan.at);
    return s;
  }

  /** The save as `:q` compares it: everything but the running tallies (the `:` of `:q` is itself a key pressed). */
  private snapshot(): string {
    const { stats: _tallies, ...rest } = this.save;
    return JSON.stringify(rest);
  }

  /** Something changed since the last write (what `:q` refuses to throw away). */
  private unsaved(): boolean {
    this.stamp();
    return this.snapshot() !== this.written;
  }

  /** Back to the title, writing first (`:wq`, `:x`, `ZZ`) or not (`:q`, `:q!`, `ZQ`). As in Vim, a failed write stays. */
  private quit(write: boolean) {
    if (write) {
      if (!this.persist()) {
        this.bell(WRITE_ERROR);
        return;
      }
      audio.sfx('save');
    } else audio.sfx('menuBack');
    this.app.title();
  }

  /** The tab is hidden or closed (a reload): write, so the hero is found where they stand, gates and all. */
  private onHide = () => {
    if (document.visibilityState !== 'hidden' || !this.attached) return;
    this.persist();
  };

  private onPageHide = () => {
    if (this.attached) this.persist();
  };

  /* ---------- input ---------- */

  key(tok: string, repeat = false) {
    this.sinceKey = 0;
    if (this.modal) {
      if (repeat) return; // a held key must not page through dialogue
      this.modal.key(tok);
      if (this.modal?.closed) this.closed();
      return;
    }
    if (this.lecternWait) {
      this.lecternWait.keys.push(tok);
      return;
    }
    if (this.inscribe) {
      this.save.stats.keys++;
      this.lecternKey(tok);
      return;
    }
    if (this.dance) {
      // Esc (or Ctrl-C) interrupts a dance as it does a Vim macro; anything else waits its turn
      if (tok === '<Esc>' || tok === '<C-c>') this.stopDance('interrupt');
      else if (!repeat && this.queue.length < 8) this.queue.push(tok);
      return;
    }
    if (this.cmd !== null || this.search !== null) {
      this.typed(tok);
      return;
    }
    if (this.fainting) return;
    if (repeat && (this.holdBlock || !rules().world.heldKeyWalk)) return;
    if (!repeat) this.holdBlock = false;
    // typed keys buffer generously; a held key only queues one step ahead so the hero stops when you let go
    if (this.queue.length < (repeat ? 1 : 8)) {
      this.queue.push(tok);
      this.heldStep = repeat;
    }
  }

  keyUp(tok: string) {
    // drop the step the hold queued, so letting go stops the hero right where it is
    if (this.heldStep && this.queue.length === 1 && this.queue[0] === tok) this.queue.length = 0;
    this.heldStep = false;
  }

  private open(m: Modal) {
    this.modal = m;
    this.root.appendChild(m.el);
    this.queue.length = 0;
    this.repeat = null;
    this.dance = null;
    this.keys.clear();
    audio.duck(0.55);
  }

  /** A key the player typed reaches the world; while a dance is being recorded, it keeps the key. */
  private typed(tok: string) {
    if (this.rec.reg !== null) this.rec.feed(tok);
    // keys pressed in Normal mode are counted; the keys a dance plays back are not
    if (this.cmd === null && this.search === null) this.save.stats.keys++;
    this.route(tok);
  }

  /** Typed keys and the keys a dance plays back go the same way: to an open prompt, or to Normal mode. */
  private route(tok: string) {
    if (this.cmd !== null) this.cmdKey(tok);
    else if (this.search !== null) this.searchKey(tok);
    else this.process(tok);
  }

  /** The modal on screen has closed itself. */
  private closed() {
    this.modal = null;
    this.talkGuard = TALK_GUARD;
  }

  private closeModal = () => {
    audio.duck(1);
    this.dirty = true;
  };

  private cmdKey(tok: string) {
    if (tok === '<Esc>' || (tok === '<BS>' && this.cmd === '')) {
      this.cmd = null;
    } else if (tok === '<BS>') {
      this.cmd = this.cmd!.slice(0, -1);
    } else if (tok === '<CR>') {
      const c = this.cmd!.trim();
      this.cmd = null;
      this.runCommand(c);
    } else if (tok.length === 1) {
      this.cmd += tok;
      audio.sfx('type');
    }
    this.dirty = true;
  }

  /** Typing at the `/` or `?` prompt. */
  private searchKey(tok: string) {
    const q = this.search!;
    if (tok === '<Esc>' || (tok === '<BS>' && q.text === '')) {
      this.search = null;
    } else if (tok === '<BS>') {
      q.text = q.text.slice(0, -1);
    } else if (tok === '<CR>') {
      this.search = null;
      this.runSearch(q);
    } else if (tok.length === 1) {
      q.text += tok;
      audio.sfx('type');
    }
    this.dirty = true;
  }

  private runCommand(c: string) {
    if (c === '') return;
    if (['h', 'help', 'grimoire'].includes(c)) {
      audio.sfx('menuSelect');
      this.open(new Grimoire(this.save.scrolls, this.closeModal, secretTally(this.save)));
    } else if (MESSAGES.test(c)) {
      this.replayLesson();
    } else if (c === 'w') {
      if (this.persist()) {
        audio.sfx('save');
        this.toasts.show('"glyphwalker.sav" written');
      } else this.bell(WRITE_ERROR);
    } else if (c === 'marks') {
      this.showMarks();
    } else if (REGISTERS.test(c)) {
      this.showDances();
    } else if (c === 'map' || BUFFERS.test(c)) {
      audio.sfx('menuSelect');
      this.open(new WorldMap(survey(this.save, this.map.id, (hole) => this.shrineCleared(hole)), c === 'map' ? 'map' : 'list', this.closeModal));
    } else if (/^(ma(r(k)?)?|k)\s*[a-zA-Z]$/.test(c)) {
      // `:mark a` (or `:k a`) drops a mark, as `ma` does
      if (hasRune(this.save.runes, 'm')) this.dropMark(c[c.length - 1]);
      else this.locked('m');
    } else if (/^delm(a(r(k(s)?)?)?)?(!|\s+.+)$/.test(c)) {
      // `:delm!`, or marks and ranges: `:delmarks a b`, `:delmarks a-c`
      const args = /^\S+!$/.test(c) ? '!' : c.replace(/^\S+\s+/, '');
      if (args !== '!' && !markList(args)) {
        this.bell(`E475: Invalid argument: ${args}`);
        return;
      }
      const n = deleteMarks(this.save, this.map.id, args);
      if (n) {
        audio.sfx('menuBack');
        this.toasts.show(`${n} mark${n > 1 ? 's' : ''} deleted.`);
      } else this.bell('E20: Mark not set');
      this.dirty = true;
    } else if (WRITE_QUIT.test(c)) {
      this.quit(true);
    } else if (QUIT.test(c)) {
      // as in Vim: `:q` will not throw away changes since the last write, `:q!` will
      if (c.includes('!') || !this.unsaved()) this.quit(false);
      else this.bell('E37: No write since last change (add ! to override)');
    } else if (this.lecternNear()) {
      // beside a lectern, a command line edits its room (and the hero stays where he is, ready to walk)
      this.openLectern(this.lecternNear()!, [':', ...c, '<CR>'], true);
    } else if (readEx(c).kind === 'edit' && pageOf(this.map.id) === 'undertext' && EDIT_RUNES.some((r) => hasRune(this.save.runes, r))) {
      // only the Undertext has stones that answer to a command line (up in the Buffer it is not a world command)
      this.bell(`That command edits stones. Stand at a lectern and its room hears it.`);
    } else {
      // toasts escape their text themselves
      this.bell(`E492: Not an editor command: ${c}`);
    }
  }

  /** A teacher's full lesson as said to this hero (no errand for a rune he holds already). */
  private lesson(d: Dialog): string[] {
    return lessonLines(d, (rune) => hasRune(this.save.runes, rune));
  }

  /** `:messages`: the last lesson an NPC gave, in full. */
  private replayLesson() {
    const npc = this.lastLesson ? npcByDialog(this.lastLesson) : null;
    if (!npc || !this.lastLesson) {
      this.bell('No messages yet. Talk to someone first.');
      return;
    }
    audio.sfx('menuSelect');
    this.open(new DialogBox(npc.name, this.lesson(DIALOGS[this.lastLesson]), portraitOf(npc), this.closeModal));
  }

  private process(tok: string) {
    // `v`, `V` or Ctrl-v beside a lectern step up to it and start a selection there; `u` or Ctrl-r take back (or
    // redo) its room's last change, as they would at the lectern (an Esc typed out of habit stepped back from it)
    const near = this.keys.shown === '' && LECTERN_KEYS.has(tok) ? this.lecternNear() : null;
    if (near) {
      this.openLectern(near, [tok]);
      return;
    }
    const cmd = this.keys.feed(tok, { can: (k) => hasRune(this.save.runes, k), recording: this.rec.reg !== null });
    if (cmd) this.run(cmd);
    this.dirty = true;
  }

  private run(c: WorldCmd) {
    switch (c.t) {
      case 'motion':
        this.motion(c.key, c.arg, c.count, c.again);
        break;
      case 'mark':
        this.dropMark(c.name);
        break;
      case 'jump':
        this.markJump(c.name);
        break;
      case 'search':
        this.openSearch(c.back, c.count);
        break;
      case 'next':
        this.repeatSearch(c.reverse, c.count);
        break;
      case 'star':
        this.starSearch(c.back, c.count);
        break;
      case 'record':
        this.record(c.name);
        break;
      case 'stop':
        this.stopRecording();
        break;
      case 'play':
        this.play(c.name, c.count);
        break;
      case 'slash':
        this.slash();
        break;
      case 'interact': {
        // Enter mashed through a dialog that just closed: wait for a deliberate one
        if (this.talkGuard > 0) {
          this.talkGuard = TALK_GUARD;
          break;
        }
        const [dx, dy] = FACE[this.facing];
        const e = entAt(this.map, this.hx + dx, this.hy + dy);
        if (e) this.interact(e);
        break;
      }
      case 'cmdline':
        this.cmd = '';
        // anything typed right behind the colon was queued as movement; it belongs to the command line
        // (a dance sends its own keys, so the queue waits)
        while (!this.dance && this.queue.length && this.cmd !== null) this.typed(this.queue.shift()!);
        break;
      case 'nosearch':
        this.bell('In Vim, `?` searches backward. `:help` opens your grimoire.');
        break;
      case 'quit':
        this.quit(c.save);
        break;
      case 'arrow':
        audio.sfx('locked');
        this.toasts.show('Arrow keys are a long way from home. Use `h` `j` `k` `l`.');
        this.stumble();
        break;
      case 'edit':
        if ((c.key === 'v' || c.key === 'V') && hasRune(this.save.runes, 'v') && pageOf(this.map.id) === 'undertext') {
          this.bell('Selections take hold of stones at a lectern: stand beside one first.');
        } else if ((c.key === 'u' || c.key === 'U') && pageOf(this.map.id) === 'undertext') {
          this.bell('Step up to a lectern and `u` undoes its room.');
        } else this.bell(`\`${c.key}\` edits text. Save it for battles and shrines.`);
        break;
      case 'locked':
        this.locked(c.key);
        break;
      case 'bell':
        this.bell();
        break;
    }
  }

  /** A key the hero has no rune for. */
  private locked(key: string) {
    audio.sfx('locked');
    this.toasts.show(`You have not found the *${RUNE_NAMES[key] ?? 'rune'}* yet.`);
    this.stumble();
  }

  /** A key that went nowhere: the bell, a reason, and (like any error in a Vim macro) the end of a dance. */
  private bell(text?: string) {
    audio.sfx('bell');
    if (text) this.toasts.show(text);
    this.stumble();
  }

  /* ---------- movement ---------- */

  private motion(key: string, arg: string, n: number, again: boolean) {
    if (!hasRune(this.save.runes, key)) {
      this.locked(key);
      return;
    }
    if (key in DIRS) {
      this.repeat = n > 1 ? { key, left: n - 1 } : null;
      this.doStep(key);
      return;
    }
    // a count means something else to these in a buffer: say so once, rather than drop it silently
    if (n > 1 && COUNTED[key]) this.hintOnce(`count${key}`, COUNTED[key], 5000);
    const m = resolveMotion(this.map, this.hx, this.hy, key, arg, n, again);
    if (m.ok) {
      if (m.kind !== 'warp') {
        if (m.x !== this.hx) this.facing = m.x > this.hx ? 'right' : 'left';
        else this.facing = m.y > this.hy ? 'down' : 'up';
      }
      if (JUMP_MOTIONS.has(key)) this.markJumpBack();
      this.start(m);
      this.danced(key, arg, n);
    } else {
      const dir: [number, number] =
        'wWeEfts$'.includes(key[0]) ? [1, 0] : key === 'gg' || key === '{' ? [0, -1] : key === 'G' || key === '}' ? [0, 1] : key === '%' ? [0, 0] : [-1, 0];
      if (dir[0]) this.facing = dir[0] > 0 ? 'right' : 'left';
      this.failed(m.why, dir, key, m.ent);
    }
  }

  private doStep(key: string) {
    const [dx, dy] = DIRS[key];
    this.facing = dx < 0 ? 'left' : dx > 0 ? 'right' : dy < 0 ? 'up' : 'down';
    const m = resolveMotion(this.map, this.hx, this.hy, key);
    if (m.ok) {
      this.start(m);
      this.danced(key, '', 1);
      return;
    }
    this.repeat = null;
    if (m.why === 'entity' && m.ent) {
      this.anim = { kind: 'bump', dx, dy, t: 0, dur: 0.12 };
      // the bump still works whatever is there (a lever, a chest), but it ends a dance
      this.stumble();
      this.interact(m.ent);
      return;
    }
    this.failed(m.why, [dx, dy], key);
  }

  /** Set off on a move. `sound` is what a warp sounds like: a mark jump and a search hit have their own. */
  private start(m: Extract<Motion, { ok: true }>, sound: SfxName = 'warp') {
    const dist = Math.abs(m.x - this.hx) + Math.abs(m.y - this.hy);
    const dur = m.kind === 'step' ? 0.105 : m.kind === 'leap' ? 0.2 + dist * 0.028 : m.kind === 'dash' ? 0.07 + dist * 0.022 : 0.5;
    this.anim = { kind: m.kind, fx: this.hx, fy: this.hy, tx: m.x, ty: m.y, t: 0, dur };
    this.prev = { x: this.hx, y: this.hy };
    if (m.kind === 'step') {
      this.walkPhase ^= 1;
      audio.sfx('step');
    } else if (m.kind === 'leap') {
      audio.sfx('leap');
      this.dust(this.hx, this.hy, 5);
    } else if (m.kind === 'dash') {
      audio.sfx('dash');
    } else {
      audio.sfx(sound);
      this.view.particles.burst(this.hx * TILE + 8, this.hy * TILE + 8, 24, [P.cyan, P.white, P.sky], { speed: 50, life: 0.6, grav: -20, glow: true });
    }
  }

  private dust(tx: number, ty: number, n: number) {
    this.view.particles.burst(tx * TILE + 8, ty * TILE + 14, n, ['#f4f4f4', '#d8d0c0'], { speed: 22, life: 0.35, grav: -10 });
  }

  private shake(amount: number) {
    if (!getSettings().calm) this.view.shake = amount;
  }

  /** A move that went nowhere. `ent`: who stands where it would have landed (a bug there is fought, as when walked into). */
  private failed(why: Why, dir: [number, number], key: string, ent?: Ent) {
    this.repeat = null;
    this.stumble();
    this.anim = { kind: 'bump', dx: dir[0], dy: dir[1], t: 0, dur: 0.14 };
    if (hurts(why, key)) {
      this.hazard(why, dir, key);
      return;
    }
    // a leap that would land on a bug (one parked on the landing tile, say) starts the fight, as walking into it does
    if (why === 'entity' && ent?.def.t === 'bug') {
      this.fight(ent);
      return;
    }
    audio.sfx('bump');
    switch (why) {
      case 'none':
        if ('wWeEbB'.includes(key)) this.toasts.show('No word that way on this line.');
        else if ('fFtT'.includes(key)) this.toasts.show('No such glyph that way on this line.');
        else if (key === '{' || key === '}') this.toasts.show('No stanza of stones that way in this column.');
        else if (key === "'") this.toasts.show('You are standing on that mark already.');
        else if (key === '/') this.toasts.show('The only match is the stone under your feet.');
        break;
      case 'offstone':
        this.toasts.show('That offset lands off the stones.');
        break;
      case 'entity':
        this.toasts.show(ent && ent.def.t !== 'npc' && ent.def.t !== 'drone' ? 'Something stands where you would land.' : 'Someone is standing where you would land.');
        break;
      case 'tall':
        this.toasts.show('Something tall is in the way.');
        break;
      case 'nobracket':
        this.toasts.show('Out here `%` warps from the bracket under your feet. In a buffer Vim would first look along the line for one.', 3600);
        break;
      default:
        break;
    }
  }

  /** Embers, liquid and mire: bounce back, lose the mode's hazard damage, and say why. */
  private hazard(why: Why, dir: [number, number], key: string) {
    const s = this.save;
    const runes = s.runes;
    const step = key in DIRS;
    // the bounce throws away whatever was typed ahead, and a held key must be let go
    this.queue.length = 0;
    this.holdBlock = true;
    const damage = this.hurtGrace > 0 ? 0 : rules().world.hazardDamage;
    const hit = hazardHit(s.hp, damage);
    audio.sfx(why === 'ember' || hit.lost ? 'hurt' : 'bump');
    if (why === 'ember') {
      this.view.particles.burst((this.hx + dir[0] * 0.6) * TILE + 8, this.hy * TILE + 8, 12, [P.orange, P.yellow, P.red], { speed: 45, life: 0.5, glow: true });
    }
    let text =
      why === 'ember'
        ? key === '/'
          ? 'That match starts on an ember! Name a cooler part of the word.'
          : 'Ember glyphs burn! Land on a cooler stone.'
        : why === 'liquid'
          ? step
            ? 'Too deep to wade.'
            : 'Nothing to land on there.'
          : step
            ? 'The mire swallows slow feet.'
            : 'That dash would end in the mire.';
    if (hit.lost) {
      s.hp = hit.hp;
      this.hurtGrace = HURT_GRACE;
      this.shake(0.5);
      this.flashHurt();
      text += ` *−${heartsText(hit.lost)}*`;
    }
    this.toasts.show(text);
    if (hit.defeated) {
      this.defeat('hazard');
      return;
    }
    if (hit.lost) this.dirty = true;
    if (why === 'liquid' && step) {
      this.hintOnce('liquid', hasRune(runes, 'w') ? 'Leap between rune-stones with `w`, `b` and `e`.' : 'Those stones in the water must be good for something...');
    } else if (why === 'mire' && step) {
      this.hintOnce('mire', hasRune(runes, '$') ? 'Dash across the mire with `0` or `$`.' : 'You need a way to cross in one rush.');
    }
  }

  private flashHurt() {
    if (getSettings().calm) return;
    this.root.classList.remove('hurt');
    void this.root.offsetWidth;
    this.root.classList.add('hurt');
  }

  private arrive() {
    const a = this.anim as Extract<Anim, { tx: number }>;
    this.hx = a.tx;
    this.hy = a.ty;
    this.save.stats.steps++;
    if (a.kind === 'leap') {
      audio.sfx('land');
      this.dust(this.hx, this.hy, 7);
    } else if (a.kind === 'dash') {
      this.dust(this.hx, this.hy, 9);
      this.shake(0.25);
    } else if (a.kind === 'warp') {
      this.view.particles.burst(this.hx * TILE + 8, this.hy * TILE + 8, 24, [P.cyan, P.white, P.sky], { speed: 50, life: 0.6, grav: -20, glow: true });
      this.snapCam = false;
    }
    this.anim = null;
    this.dirty = true;
    for (const door of this.gates.tick(this.map, this.hx, this.hy)) {
      audio.sfx('gate');
      this.dust(door.x, door.y, 10);
      this.shake(0.2);
    }
    // drones that lose sight of the hero fly home (never in the middle of a dance)
    if (!this.dance) homing(this.map, this.hx, this.hy, this.save.flags);
    const here = entAt(this.map, this.hx, this.hy);
    if (here?.def.t === 'exit') {
      this.queue.length = 0;
      this.repeat = null;
      this.dance = null;
      this.pendingMap = { to: here.def.to, at: here.def.at };
      audio.sfx('gate');
      this.app.game.go(this, 'iris', this.heroScreen());
      return;
    }
    // a jump (a leap, a dash, a mark, a search, a warp) can carry the hero past a gate: write it at once; plain
    // steps are written every twelfth (and when the tab is hidden or closed)
    if (a.kind !== 'step' || this.save.stats.steps % 12 === 0) this.persist();
  }

  private heroScreen() {
    return this.view.toScreen(this.hx * TILE + 8, this.hy * TILE + 8, this.w, this.h);
  }

  /* ---------- interactions ---------- */

  private interact(e: Ent) {
    const d = e.def;
    const s = this.save;
    if (d.t === 'npc') {
      const dlg = DIALOGS[d.dialog];
      const flag = `talk:${d.dialog}`;
      const first = !s.flags.includes(flag);
      this.lastLesson = d.dialog;
      this.open(
        new DialogBox(
          d.name,
          first ? this.lesson(dlg) : dlg.again,
          portraitOf(d),
          () => {
            this.closeModal();
            if (!first) return;
            s.flags.push(flag);
            this.settleNpcs();
            // a tip that asks for a walk is said so that the walk works from here (not straight back into the speaker)
            const tip = tipFrom(dlg, (aside) => {
              const walk: string[] = Array(dlg.walk?.count ?? 0).fill(dlg.walk?.key ?? 'l');
              return stepsClear(this.map, this.hx, this.hy, aside ? [aside, ...walk] : walk);
            });
            if (dlg.gives) this.learn(dlg.gives);
            // a hero who starts at home needs no newcomer's nudge to try the lesson
            else if (tip && !s.flags.includes(HOME_FLAG)) setTimeout(() => this.toasts.show(tip, 5000), 300);
            this.persist();
          },
          first ? {} : { repeat: this.lesson(dlg) },
        ),
      );
    } else if (d.t === 'sign') {
      // a secret stone counts as found once it has been read
      if (d.secret && !s.flags.includes(readFlag(e.id))) s.flags.push(readFlag(e.id));
      this.open(new DialogBox('', d.text, { sprite: 'sign' }, this.closeModal));
    } else if (d.t === 'chest') {
      if (s.chests.includes(e.id)) {
        this.toasts.show('Empty. You already took what was inside.');
        return;
      }
      s.chests.push(e.id);
      audio.sfx('chest');
      this.view.particles.burst(e.x * TILE + 8, e.y * TILE + 6, 26, [P.yellow, P.white, P.orange], { speed: 55, life: 0.9, grav: 30, up: 30, glow: true });
      // a player who started with this rune (a Vim-savvy start kit) gets a toast, not a "New rune found" card
      const news = !!d.heart || !s.scrolls.includes(d.lesson) || (d.runes ?? []).some((r) => !s.runes.includes(r));
      for (const r of d.runes ?? []) if (!s.runes.includes(r)) s.runes.push(r);
      if (d.heart) {
        s.maxHp += 2;
        s.hp = s.maxHp;
      }
      // the page goes into the save with the runes; only its card waits a moment (see `news`)
      if (!s.scrolls.includes(d.lesson)) s.scrolls.push(d.lesson);
      const gates = this.map.ents.filter((g) => g.def.t === 'gate' && g.def.chest === e.id && !g.gone);
      this.persist();
      if (news) this.news = { lesson: d.lesson, chest: e.id, gates, wait: CARD_DELAY };
      else {
        this.toasts.show(`The chest holds the *${scrollById(d.lesson).title.replace(/^The /, '')}*. You know it already.`);
        this.openGates(gates);
        // a hidden chest or a heart can earn an achievement (a new page announces its own, once read)
        this.app.noteAchievements(900);
      }
    } else if (d.t === 'gate') {
      audio.sfx('locked');
      this.toasts.show('A gate, latched from the other side. Whoever opens the chest within can open it.');
    } else if (d.t === 'shrine') {
      this.visitShrine(d.hole);
    } else if (d.t === 'bug') {
      this.fight(e);
    } else if (d.t === 'thorn') {
      this.toasts.show(hasRune(s.runes, 'x') ? 'Thorns. Face them and strike with `x`.' : 'Thorns block the way. A blade would make short work of them.');
    } else if (d.t === 'seal') {
      audio.sfx('locked');
      const w = wardenName(d.bug);
      this.toasts.show(`A warden's seal. It will break when *${w.replace(/^The /, 'the ')}* falls.`, 3600);
    } else if (d.t === 'lever') {
      this.pullLever(d.opens, d.moves);
    } else if (d.t === 'portcullis') {
      audio.sfx('locked');
      this.toasts.show('A portcullis. Somewhere there is a lever that lifts it.');
    } else if (d.t === 'lectern') {
      this.openLectern(e, []);
    } else if (d.t === 'wax') {
      audio.sfx('locked');
      this.toasts.show(
        hasRune(s.runes, 'q')
          ? 'Warm wax, sealed shut. It melts once a drone rests in every cradle that holds it.'
          : 'Warm wax, sealed shut. The drones made it; only the drones can melt it.',
        3600,
      );
    }
  }

  /** A lever lifts its portcullis for a few of the hero's moves. */
  private pullLever(opens: string, moves: number) {
    const door = this.map.ents.find((e) => e.id === opens);
    if (!door) return;
    this.gates.lift(door, moves);
    audio.sfx('lever');
    setTimeout(() => audio.sfx('portcullis'), 150);
    this.view.particles.burst(door.x * TILE + 8, door.y * TILE + 4, 14, [P.lgray, P.white, P.yellow], { speed: 35, life: 0.5, grav: 60, up: 20 });
    this.toasts.show(`*Clank.* The portcullis lifts. It holds for ${moves} moves.`, 3200);
    this.dirty = true;
  }

  /* ---------- lecterns (the Undertext's script rooms) ---------- */

  /** The lectern within one step of the hero (diagonals too), if any. */
  private lecternNear(): Ent | null {
    for (const e of this.map.ents) {
      if (e.gone || e.def.t !== 'lectern') continue;
      if (Math.abs(e.x - this.hx) <= 1 && Math.abs(e.y - this.hy) <= 1) return e;
    }
    return null;
  }

  /**
   * Step up to a lectern: its room's stones become a buffer, and `keys` are typed into it at once. `passing`: the
   * keys were a command typed at the world's prompt, so once they have run the hero steps back again (unless they
   * left the buffer mid-command).
   */
  private openLectern(ent: Ent, keys: string[], passing = false) {
    const d = ent.def;
    if (d.t !== 'lectern') return;
    const room = this.map.rooms.find((r) => r.id === d.room);
    if (!room) return;
    this.queue.length = 0;
    this.repeat = null;
    this.dance = null;
    this.keys.clear();
    if (!this.lecternMod) {
      // the engine comes on first use; keys typed meanwhile wait for it
      this.lecternWait = { ent, keys: [...keys], passing };
      import('./lectern').then(
        (mod) => {
          this.lecternMod = mod;
          const wait = this.lecternWait;
          this.lecternWait = null;
          if (wait && this.map.ents.includes(wait.ent)) this.openLectern(wait.ent, wait.keys, wait.passing && wait.keys.length === keys.length);
        },
        (err: unknown) => {
          this.lecternWait = null;
          console.error('[glyphwalker] the lectern failed to load', err);
          this.bell('The lectern will not open. (E484: Cannot open file)');
        },
      );
      return;
    }
    let lectern = this.lecterns.get(room.id);
    if (!lectern) {
      lectern = new this.lecternMod.Lectern(room.def, room.lines, (rune) => hasRune(this.save.runes, rune));
      this.lecterns.set(room.id, lectern);
    }
    this.inscribe = { ent, room, lectern };
    this.lecternToastsLow = false;
    // face the lectern
    if (ent.x !== this.hx) this.facing = ent.x > this.hx ? 'right' : 'left';
    else this.facing = ent.y > this.hy ? 'down' : 'up';
    audio.sfx('lectern');
    // each room says what it wants the first time the hero steps up to it in a session
    this.hintOnce(`lectern:${room.id}`, `*${room.def.name}.* ${room.def.hint.join(' ')}`, 7000);
    this.dirty = true;
    for (const k of keys) {
      if (!this.inscribe) break;
      this.lecternKey(k);
    }
    if (passing && this.inscribe?.lectern.mode === 'normal' && !this.inscribe.lectern.vim.pending) this.closeLectern();
  }

  private closeLectern() {
    if (!this.inscribe) return;
    this.inscribe = null;
    audio.sfx('menuBack');
    this.persist();
    this.dirty = true;
  }

  /** A key typed at the lectern goes to its buffer, past the lectern's rules. */
  private lecternKey(tok: string) {
    const ins = this.inscribe!;
    const before = ins.lectern.mode;
    // a command line this key runs: what it is says how the stones sound when they move
    const line = before === 'cmdline' && (tok === '<CR>' || tok === '<C-m>' || tok === '<C-j>') ? ins.lectern.vim.cmdline : null;
    const out = ins.lectern.key(tok);
    let tally = this.roomTally.get(ins.room.id);
    if (!tally) this.roomTally.set(ins.room.id, (tally = { keys: 0, changes: 0, undone: false }));
    tally.keys++;
    switch (out.kind) {
      case 'ok':
        if (out.changed) {
          // `u` takes back the hero's last change (a room found deleted starts with the Overwriter's, which is not his)
          if (before === 'normal' && (tok === 'u' || tok === 'U')) {
            if (tally.changes > 0) tally.undone = true;
            tally.changes = Math.max(0, tally.changes - 1);
          } else tally.changes++;
          this.repaintRoom(ins.room, ins.lectern.lines, line?.startsWith(':') ? EX_SOUND[exCommandName(line)] : undefined);
          this.checkOpened(ins.room);
        } else if (out.bell) audio.sfx('bell');
        else if (ins.lectern.mode !== before) audio.sfx(ins.lectern.mode === 'insert' ? 'modeInsert' : ins.lectern.mode === 'normal' ? 'modeNormal' : 'type');
        else if (tok.length === 1) audio.sfx('type', { volume: 0.4 });
        if (out.message) this.toasts.show(out.message);
        break;
      case 'leave':
        this.closeLectern();
        break;
      case 'restored':
        if (tally.changes > 0) tally.undone = true;
        tally.changes = 0;
        this.repaintRoom(ins.room, ins.lectern.lines);
        this.toasts.show('Every stone reads as it did before anyone touched it.');
        this.checkOpened(ins.room);
        break;
      case 'locked':
        this.locked(out.rune);
        break;
      case 'deaf': {
        const hears = ins.room.def.runes.map((r) => `the *${RUNE_NAMES[r] ?? r}*`).join(' and ') || 'nothing but `u` and `:e!`';
        this.bell(`This lectern does not answer to the *${RUNE_NAMES[out.rune] ?? out.rune}*. It answers to ${hears}.`);
        break;
      }
      case 'refused':
        this.bell(out.why);
        break;
      case 'world':
        this.lecternWorld(out.cmd);
        break;
    }
    this.dirty = true;
  }

  /** A command the world answers, typed at a lectern. */
  private lecternWorld(cmd: string) {
    const c = cmd.replace(/!$/, '');
    if (['h', 'he', 'hel', 'help'].includes(c)) {
      audio.sfx('menuSelect');
      this.open(new Grimoire(this.save.scrolls, this.closeModal, secretTally(this.save)));
    } else if (c === 'map' || c === 'ls') {
      audio.sfx('menuSelect');
      this.open(new WorldMap(survey(this.save, this.map.id, (hole) => this.shrineCleared(hole)), c === 'map' ? 'map' : 'list', this.closeModal));
    } else if (MESSAGES.test(c)) {
      this.replayLesson();
    } else if (/^w(r(i(t(e)?)?)?)?$/.test(c)) {
      // the adventure is written; a room's stones never are, so `:e!` still reads them back as they were found
      if (this.persist()) {
        audio.sfx('save');
        this.toasts.show('"glyphwalker.sav" written. The stones are not: `:e!` here still reads them as found.', 3600);
      } else this.bell(WRITE_ERROR);
    } else this.bell(`E492: Not an editor command: ${cmd}`);
  }

  /**
   * Lay a room's new text out as stones, keep it in the save, and show and sound what moved: `cmd` is the sound of
   * the command line that moved them (a sweep, the press, a substitution, rows sliding); without one, stones rising
   * (a raised stone, or a new one out of the gap) or sinking say it. A door that opens creaks after.
   */
  private repaintRoom(room: Room, lines: string[], cmd?: SfxName) {
    const old = this.map.cells.slice(room.y, room.y + room.def.h).map((r) => r.slice(room.x, room.x + room.def.w));
    const fell = (ls: readonly string[]) => ls.filter((l) => torn(room.def, l)).length;
    // a woven room's row lowered whole tears away: say why its stones fell, and how to get them back
    if (fell(lines) > fell(room.lines)) this.toasts.show('*The weave tears.* A row with no raised stone left cannot hold. A doorway, not a ruin: `u` weaves it back.', 4200);
    paintRoom(this.map, room, lines);
    const s = this.save;
    const found = room.def.text;
    const same = lines.length === found.length && lines.every((l, i) => l === found[i]);
    if (same) {
      if (s.scripts) delete s.scripts[room.id];
    } else (s.scripts ??= {})[room.id] = lines.slice();
    let moved = 0;
    let raised = 0;
    let lowered = 0;
    let opened = 0;
    const rows = new Set<number>();
    for (let y = 0; y < room.def.h; y++) {
      for (let x = 0; x < room.def.w; x++) {
        const a = old[y][x];
        const b = this.map.cells[room.y + y][room.x + x];
        if (a.glyph === b.glyph && a.hot === b.hot && !!a.wall === !!b.wall) continue;
        moved++;
        rows.add(y);
        if ((!a.wall && b.wall) || (!a.glyph && b.glyph)) raised++;
        else if ((a.wall && !b.wall) || (a.glyph && !b.glyph)) lowered++;
        if (b.door === 'open' && a.door !== 'open') opened++;
        const cx = (room.x + x) * TILE + 8;
        const cy = (room.y + y) * TILE + 8;
        if (b.hot) this.view.particles.burst(cx, cy, 4, [P.orange, P.yellow], { speed: 25, life: 0.4, glow: true });
        else this.view.particles.burst(cx, cy, 4, [P.cyan, P.white], { speed: 22, life: 0.45, grav: -10, glow: true });
      }
    }
    this.stoneSound(moved, raised, lowered, opened, rows.size, cmd);
    // the hero never stands in a room he edits (a lectern is two steps from its stones), but a save from an
    // older layout might put him there: never leave him standing in a wall
    if (!standable(cellAt(this.map, this.hx, this.hy))) {
      const spot = nearestOpen(this.map, this.hx, this.hy);
      this.hx = spot.x;
      this.hy = spot.y;
    }
    this.persist();
  }

  /** The sound of a room's stones changing (see repaintRoom): nothing visible moved is a keystroke. */
  private stoneSound(moved: number, raised: number, lowered: number, opened: number, rows: number, cmd?: SfxName) {
    if (moved === 0) {
      audio.sfx('type', { volume: 0.4 });
      return;
    }
    const main: SfxName = cmd ?? (raised > lowered ? 'raise' : lowered > 0 ? 'lower' : 'substitute');
    if (main === 'clank') {
      // the press strikes once for each row it worked, a little higher each time (their gap clears its minGap)
      for (let i = 0; i < Math.min(rows, PRESS_STRIKES); i++) setTimeout(() => audio.sfx('clank', { pitch: 1 + i * 0.04 }), i * 70);
    } else audio.sfx(main);
    if (opened > 0) setTimeout(() => audio.sfx('doorOpen'), 160);
  }

  /**
   * The first time a room opens (the hero can reach the ground it leads to: past its stones, closed while it lay as
   * found and opened by its solved text; see groundBeyond), the save says so: `script:<room>`, with `:par` when it
   * took no more keys than its scripted solution, and `:clean` when nothing of the hero's was taken back and the room
   * was not one solved by an undo (the achievements read these). New stones that lead nowhere open nothing.
   */
  private checkOpened(room: Room) {
    const flag = `script:${room.id}`;
    const s = this.save;
    if (s.flags.includes(flag)) return;
    const r = this.reckoning(room);
    let beyond = this.beyond.get(room.id);
    if (!beyond) this.beyond.set(room.id, (beyond = groundBeyond(r)));
    if (!roomOpen(r, beyond, room.lines)) return;
    const tally = this.roomTally.get(room.id) ?? { keys: 0, changes: 0, undone: false };
    s.flags.push(flag);
    if (tally.keys <= tokens(room.def.solution).length) s.flags.push(`${flag}:par`);
    // a room found deleted is solved by an undo: no room to earn "without undoing anything" in
    if (!tally.undone && !solvedByUndo(room.def)) s.flags.push(`${flag}:clean`);
    setTimeout(() => {
      audio.sfx('roomSolved');
      this.toasts.show(`*${room.def.name}* ${room.def.plural ? 'lie' : 'lies'} open.`, 2600);
    }, 250);
    this.persist();
    this.app.noteAchievements(900);
  }

  /** A room's ground as the hero stands now: his place, his runes, and what he has beaten, opened and cut. */
  private reckoning(room: Room): Reckoning {
    const s = this.save;
    return { map: this.map.id, room: room.id, x: this.hx, y: this.hy, runes: s.runes, progress: { bugs: [...s.bugs], chests: [...s.chests], flags: [...s.flags] } };
  }

  /** What a lectern draws over its room: the frame, the selection, the cursor. */
  private lecternMarks(): Highlight[] {
    const ins = this.inscribe;
    const out: Highlight[] = [];
    if (!ins) {
      // beside a lectern, its room shows a faint frame: these stones can be edited
      const near = this.lecternNear();
      const room = near?.def.t === 'lectern' ? this.map.rooms.find((r) => r.id === (near.def as { room: string }).room) : null;
      if (room) out.push({ x: room.x, y: room.y, w: room.def.w, h: room.def.h, kind: 'frame' });
      return out;
    }
    const { room, lectern } = ins;
    const { w, h } = room.def;
    out.push({ x: room.x, y: room.y, w, h, kind: 'frame' });
    const vim = lectern.vim;
    const line = vim.mode === 'vline';
    for (const r of vim.selectionRanges()) {
      if (r.row >= h) continue;
      const from = line ? 0 : Math.min(r.start, w);
      const to = line ? w : Math.min(Math.max(r.end, r.start + (vim.mode === 'vblock' ? 1 : 0)), w);
      if (to > from) out.push({ x: room.x + from, y: room.y + r.row, w: to - from, h: 1, kind: 'select' });
    }
    const c = vim.cursor;
    if (c.row < h && c.col < w) out.push({ x: room.x + c.col, y: room.y + c.row, kind: 'cursor' });
    return out;
  }

  private isDoor(x: number, y: number): boolean {
    return this.map.ents.some((e) => e.def.t === 'portcullis' && e.x === x && e.y === y);
  }

  /* ---------- marks ---------- */

  private dropMark(name: string) {
    setMark(this.save, name, { map: this.map.id, x: this.hx, y: this.hy });
    audio.sfx('mark');
    const where = /[A-Z]/.test(name) ? ' A capital mark works from any land.' : '';
    // the backtick is the exact-spot jump in Vim; `'` is the line-wise one (out here the two land alike)
    const n = esc(name);
    this.toasts.html(`Mark <em>${n}</em> dropped. <kbd>\`${n}</kbd> brings you back to this very spot (<kbd>'${n}</kbd> to its line, in a buffer).${where}`, 3600);
    this.dirty = true;
  }

  /** Where the hero stands becomes the jump-back mark (`''`), as before every jump in Vim. */
  private markJumpBack() {
    setMark(this.save, "'", { map: this.map.id, x: this.hx, y: this.hy });
  }

  private markJump(name: string) {
    if (!isMarkName(name) && name !== "'" && name !== '`') {
      this.bell();
      return;
    }
    const spot = getMark(this.save, name, this.map.id);
    if (!spot || !MAPS[spot.map]) {
      this.bell('E20: Mark not set');
      return;
    }
    if (spot.map !== this.map.id) {
      this.travel(spot);
      return;
    }
    const m = jumpTo(this.map, this.hx, this.hy, spot.x, spot.y);
    if (!m.ok) {
      this.failed(m.why, [0, 0], "'", m.ent);
      return;
    }
    // `''` swaps: the place you leave becomes the jump-back mark
    this.markJumpBack();
    this.start(m, 'jump');
  }

  /** A capital mark in another land: fade there, as through an exit. */
  private travel(spot: MarkSpot) {
    this.queue.length = 0;
    this.repeat = null;
    this.dance = null;
    this.pendingMap = { to: spot.map, x: spot.x, y: spot.y };
    audio.sfx('warp');
    this.app.game.go(this, 'iris', this.heroScreen());
  }

  private showMarks() {
    const list = listMarks(this.save, this.map.id, (id) => MAPS[id]?.name ?? id);
    audio.sfx(list.length ? 'menuSelect' : 'bell');
    // toasts escape their text themselves
    this.toasts.show(list.length ? `mark row:col · ${list.join(' · ')}` : 'No marks set. Drop one with `m` and a letter.', 6000);
  }

  /* ---------- dances (the world's macros) ---------- */

  private record(name: string) {
    this.rec.start(name);
    audio.sfx('record');
    if (watchers(this.map, this.hx, this.hy, this.save.flags).length) {
      this.hintOnce('watch', 'The drones watch you record. They only copy a dance played back with `@`.', 3600);
    }
  }

  private stopRecording() {
    const reg = this.rec.stop(this.save);
    if (!reg) return;
    audio.sfx('menuBack');
    const keys = this.save.dances?.[reg] ?? [];
    this.toasts.html(
      keys.length
        ? `Dance <em>${reg}</em> recorded: <kbd>${esc(danceText(keys))}</kbd> Play it with <kbd>@${reg}</kbd>.`
        : `Register <em>${reg}</em> is empty now: nothing was danced.`,
      2800,
    );
    this.persist();
  }

  /** `@a`, `3@a`, `@@`: send the register's keys again, as if typed. Drones in sight copy every move. */
  private play(name: string, count: number) {
    const p = playback(this.save, name, count);
    if (!p.ok) {
      this.bell(p.error);
      return;
    }
    if (this.dance) {
      // a dance played from inside a dance goes first, as typeahead does in Vim; one that calls itself forever is cut off
      this.dance.sent += p.keys.length;
      if (this.dance.sent > MAX_PLAYBACK) this.stopDance('interrupt');
      else this.dance.keys.unshift(...p.keys);
      return;
    }
    const seen = watchers(this.map, this.hx, this.hy, this.save.flags);
    this.dance = { keys: [...p.keys], watchers: seen, sent: p.keys.length };
    this.repeat = null;
    audio.sfx('replay');
    if (seen.length) {
      // the drones' glint lands after the replay's run of notes, so the two do not smear
      setTimeout(() => audio.sfx('rune', { pitch: 1.5, volume: 0.5 }), 260);
      for (const d of seen) this.view.particles.burst(d.x * TILE + 8, d.y * TILE + 4, 8, [P.yellow, P.white], { speed: 25, life: 0.5, grav: -20, glow: true });
    } else if (this.map.ents.some((d) => d.def.t === 'drone' && !resting(this.map, d, this.save.flags))) {
      this.hintOnce('unseen', 'No drone can see you dance from here. Drones only watch a dancer close to their comb.');
    }
  }

  /** A move of a dance: the drones watching copy it, and wax whose every cradle holds a drone melts. */
  private danced(key: string, arg: string, count: number) {
    if (!this.dance?.watchers.length) return;
    follow(this.map, this.dance.watchers, key, arg, count);
    for (const w of melt(this.map, this.save.flags)) {
      audio.sfx('gate');
      this.shake(0.25);
      this.view.particles.burst(w.x * TILE + 8, w.y * TILE + 8, 30, [P.yellow, P.orange, P.white], { speed: 45, life: 0.9, grav: 50, up: 10, glow: true });
      this.toasts.show('Every cradle holds a drone, and the wax softens and slides away.', 4200);
      this.persist();
    }
  }

  /** A key failed: a dance stops there, as a Vim macro does at its first error. */
  private stumble() {
    if (!this.dance) return;
    const watched = this.dance.watchers.length > 0;
    this.stopDance('stumble');
    if (watched) this.hintOnce('stumble', 'The drones stop with you: a dance ends at its first stumble.');
  }

  private stopDance(why: 'stumble' | 'interrupt') {
    if (!this.dance) return;
    this.dance = null;
    this.repeat = null;
    if (why === 'interrupt') {
      audio.sfx('bell');
      this.toasts.show('Interrupted');
    }
    this.dirty = true;
  }

  /** `:registers`: every dance recorded, as Vim lists its registers. */
  private showDances() {
    const d = this.save.dances ?? {};
    const regs = Object.keys(d).filter((r) => d[r].length).sort();
    audio.sfx(regs.length ? 'menuSelect' : 'bell');
    this.toasts.html(
      regs.length
        ? `<span class="dim">Type Name Content</span><br>${regs.map((r) => `c "${r} <kbd>${esc(danceText(d[r]))}</kbd>`).join('<br>')}`
        : rich(hasRune(this.save.runes, 'q') ? 'No dances recorded. `qa` starts one, `q` ends it.' : 'No dances recorded yet.'),
      6000,
    );
  }

  /** A tip shown once per session. */
  private hintOnce(id: string, text: string, ms = 4200) {
    if (this.hinted.has(id)) return;
    this.hinted.add(id);
    setTimeout(() => this.toasts.show(text, ms), 350);
  }

  /* ---------- search ---------- */

  private openSearch(back: boolean, count: number) {
    this.search = { back, text: '', count };
    // anything typed right behind the slash was queued as movement; it belongs to the prompt
    // (a dance sends its own keys, so the queue waits)
    while (!this.dance && this.queue.length && this.search !== null) this.typed(this.queue.shift()!);
  }

  private runSearch(q: { back: boolean; text: string; count: number }) {
    const parsed = parseSearch(q.text, q.back ? '?' : '/');
    if (!parsed) {
      this.bell('E488: Trailing characters');
      return;
    }
    // an empty pattern means the last one, as in Vim (and `/<CR>` with nothing typed keeps the last offset too)
    const pattern = parsed.pattern || this.save.lastSearch?.pattern || '';
    if (!pattern) {
      this.bell('E35: No previous regular expression');
      return;
    }
    // a pattern that could freeze the game is refused, as the editors refuse it, and says why
    const refused = patternRefusal(pattern);
    if (refused) {
      this.bell(refused);
      return;
    }
    const offset = lastOffset(q.text, this.save.lastSearch) ?? parsed.offset;
    this.save.lastSearch = { pattern, back: q.back, offset };
    this.searchJump(pattern, q.back, q.count, offset);
  }

  private repeatSearch(reverse: boolean, count: number) {
    const last = this.save.lastSearch;
    if (!last) {
      this.bell('E35: No previous regular expression');
      return;
    }
    this.searchJump(last.pattern, reverse ? !last.back : last.back, count, last.offset);
  }

  private starSearch(back: boolean, count: number) {
    const k = keywordAt(this.map, this.hx, this.hy);
    if (!k) {
      this.bell('E348: No string under cursor');
      return;
    }
    const offset: SearchOffset = { end: false, off: 0 };
    const pattern = `\\<${k.word}\\>`;
    this.save.lastSearch = { pattern, back, offset };
    // as in Vim, the search starts from the word's first letter, so the word picked is never the one found
    this.searchJump(pattern, back, count, offset, { x: k.x, y: this.hy });
  }

  /** `from`: where the search starts, when not at the hero's feet. */
  private searchJump(pattern: string, back: boolean, count: number, offset: SearchOffset, from = { x: this.hx, y: this.hy }) {
    const m = searchMotion(this.map, this.hx, this.hy, pattern, back, count, offset, from);
    if (m.ok) {
      if (wrapped(from, m, back)) this.toasts.show(back ? 'search hit TOP, continuing at BOTTOM' : 'search hit BOTTOM, continuing at TOP');
      this.markJumpBack();
      this.start(m, 'search');
    } else if (m.why === 'nomatch') {
      // the pattern is there, but only on a lectern's stones: say why the light will not go there
      if (searchHits(this.map, pattern, true).length) this.bell('The Searchlight cannot see into a lectern\'s stones: they are a buffer, not the land.');
      else this.bell(`E486: Pattern not found: ${pattern}`);
    } else {
      this.failed(m.why, [0, 0], '/', m.ent);
    }
  }

  private openGates(gates: Ent[]) {
    if (!gates.length) return;
    for (const g of gates) {
      g.gone = true;
      this.view.particles.burst(g.x * TILE + 8, g.y * TILE + 8, 18, [P.tan, P.yellow, P.white], { speed: 40, life: 0.6, grav: 40, up: 20 });
    }
    audio.sfx('gate');
    this.toasts.show('With a click, a gate nearby swings open.');
    this.dirty = true;
  }

  /** Teachers who have spoken step out of the road, once nobody stands where they want to go. */
  private settleNpcs() {
    for (const e of this.map.ents) {
      const d = e.def;
      if (d.t !== 'npc' || !d.aside || e.x !== e.ox || e.y !== e.oy) continue;
      if (!this.save.flags.includes(`talk:${d.dialog}`)) continue;
      const tx = e.ox + d.aside[0];
      const ty = e.oy + d.aside[1];
      if ((tx === this.hx && ty === this.hy) || entAt(this.map, tx, ty)) continue;
      e.x = tx;
      e.y = ty;
      this.view.particles.burst(e.ox * TILE + 8, e.oy * TILE + 12, 8, ['#f4f4f4', '#d8d0c0'], { speed: 20, life: 0.4, grav: -10 });
      this.dirty = true;
    }
  }

  private visitShrine(hole: string) {
    const s = this.save;
    const before = s.checkpoint;
    s.checkpoint = { map: this.map.id, x: this.hx, y: this.hy };
    const moved = !before || before.map !== s.checkpoint.map || before.x !== s.checkpoint.x || before.y !== s.checkpoint.y;
    this.persist();
    audio.sfx('menuSelect');
    const began = performance.now();
    this.app.golf(
      {
        holeId: hole,
        single: true,
        onExit: () => {
          this.played(performance.now() - began);
          const w = rules().world;
          // finished means cleared with the medal the mode's golf rules ask for, not merely solved
          const finished = isHoleCleared(hole);
          const hurt = s.hp < s.maxHp;
          let note = '';
          // a finished shrine is also a place to rest, as often as the mode allows
          if (shrineHeals(w.shrineHeal, { finished, healedThisVisit: this.visit.healed, hp: s.hp, maxHp: s.maxHp })) {
            s.hp = s.maxHp;
            this.visit.healed = true;
            note = 'The shrine restores your hearts.';
          } else if (finished && hurt && w.shrineHeal === 'once') {
            note = 'The shrines of this land have rested you once already. Leave and come back to rest again.';
          } else if (!finished && hurt && w.shrineHeal !== 'never' && teeBests()[hole] !== undefined) {
            const need = rules().golf.clearWith;
            note = `Clear this shrine with ${need === 'ace' ? 'an ace' : `${need} or better`} and it will restore your hearts.`;
          }
          if (moved && w.defeat === 'shrine') note = `${note} If you fall, you will wake here.`.trim();
          this.persist();
          if (note) {
            setTimeout(() => {
              if (s.hp === s.maxHp && hurt) audio.sfx('heal');
              this.toasts.show(note, 4200);
            }, 700);
          }
          this.app.game.go(this, 'fade');
        },
      },
      this.heroScreen(),
    );
  }

  /** The card for a chest's page, once the chest has been seen opening (unless a rewind has closed it again). */
  private announce() {
    const n = this.news!;
    this.news = null;
    if (this.save.chests.includes(n.chest)) this.learn(n.lesson, () => this.openGates(n.gates));
  }

  private learn(id: string, then?: () => void) {
    const s = this.save;
    if (!s.scrolls.includes(id)) s.scrolls.push(id);
    audio.sfx('rune');
    this.open(
      new Card(scrollById(id), () => {
        this.closeModal();
        then?.();
        // what the chest or the lesson held may have earned something (a hidden chest, a heart, every page);
        // achievements read the stored save, so the new page is written first
        this.persist();
        this.app.noteAchievements(500);
      }),
    );
  }

  private slash() {
    const [dx, dy] = FACE[this.facing];
    const tx = this.hx + dx;
    const ty = this.hy + dy;
    this.anim = { kind: 'slash', t: 0, dur: 0.16 };
    audio.sfx('slash');
    const cx = (this.hx + dx * 0.8) * TILE + 8;
    const cy = (this.hy + dy * 0.8) * TILE + 8;
    this.view.particles.burst(cx, cy, 8, [P.white, P.cyan], { speed: 60, life: 0.18, grav: 0, glow: true });
    const e = entAt(this.map, tx, ty);
    if (!e) return;
    if (e.def.t === 'thorn') {
      e.gone = true;
      this.save.flags.push(`cut:${e.id}`);
      audio.sfx('cut');
      this.view.particles.burst(tx * TILE + 8, ty * TILE + 8, 22, [P.green, P.lime, P.dgreen, P.red], { speed: 60, life: 0.7, grav: 120, up: 30 });
      this.persist();
    } else if (e.def.t === 'bug') {
      this.fight(e);
    }
  }

  private fight(e: Ent) {
    if (e.def.t !== 'bug' || this.app.game.busy) return;
    const d = e.def;
    this.inscribe = null;
    this.queue.length = 0;
    this.repeat = null;
    this.dance = null;
    // a battle is never saved: while it is on, storage says so, and a reload counts the fight as lost
    this.save.fight = e.id;
    this.persist();
    const began = performance.now();
    const plan = this.wakePlan('battle');
    audio.sfx('encounter');
    audio.music(null);
    this.app.battle(
      {
        kind: d.kind,
        warden: !!d.warden,
        theme: this.map.theme,
        hp: this.save.hp,
        maxHp: this.save.maxHp,
        runes: [...this.save.runes],
        // a rewind takes back any heart container found since arriving: promise the hearts he will really wake with
        lose: defeatNote(plan, plan.rewind ? this.visit.maxHp : this.save.maxHp),
        onEnd: (r) => {
          const s = this.save;
          delete s.fight;
          this.played(performance.now() - began);
          s.stats.battles++;
          s.stats.crits += r.crits;
          s.stats.keys += r.keys;
          if (r.outcome === 'win') {
            e.gone = true;
            s.bugs.push(e.id);
            s.hp = Math.min(s.maxHp, Math.max(r.hp, 1) + rules().battle.healOnWin);
            // the king opens Act II; the Archivist closes it (and opens the stairs down); the Overwriter ends it all
            const finale = d.kind === 'klik' ? 'act2' : d.kind === 'owl' && d.warden ? 'act2:done' : d.kind === 'overwriter' ? 'act3:done' : null;
            if (finale && !s.flags.includes(finale)) s.flags.push(finale);
            this.persist();
            if (finale) {
              this.app.ending(s);
              return;
            }
            const seals = d.warden ? sealsFor(e.id) : [];
            if (seals.length) {
              const where = MAPS[seals[0].slice(0, seals[0].indexOf('.'))]?.name ?? 'the Scriptorium';
              setTimeout(() => {
                audio.sfx('seal');
                this.toasts.show(`Far away, in ${where.replace(/^The /, 'the ')}, a seal cracks.`, 4200);
              }, 900);
            }
          } else if (r.outcome === 'lose') {
            this.defeat('battle', e);
            return;
          } else {
            s.hp = Math.max(r.hp, 1);
            // back to the tile he came from, unless a bug has taken it since (then he holds his ground)
            if (!entAt(this.map, this.prev.x, this.prev.y)) {
              this.hx = this.prev.x;
              this.hy = this.prev.y;
            }
            this.bugCooldown = 6;
            this.persist();
          }
          this.app.game.go(this, 'fade');
        },
      },
      this.view.toScreen(e.x * TILE + 8, e.y * TILE + 8, this.w, this.h),
    );
  }

  /* ---------- defeat ---------- */

  /** Where a defeat here would wake the hero, by the mode's rules. */
  private wakePlan(cause: DefeatCause): WakePlan {
    return planDefeat(rules().world.defeat, cause, {
      here: { map: this.map.id, x: this.hx, y: this.hy },
      entry: { map: this.visit.map, x: this.visit.x, y: this.visit.y },
      checkpoint: this.save.checkpoint,
    });
  }

  private defeat(cause: DefeatCause, bug?: Ent) {
    const s = this.save;
    const plan = this.wakePlan(cause);
    if (plan.refight && bug) {
      s.hp = wakeHp(plan.heal, s.maxHp);
      this.persist();
      this.fight(bug);
      return;
    }
    this.queue.length = 0;
    this.repeat = null;
    this.dance = null;
    this.fainting = true;
    this.pendingWake = plan;
    // storage holds the outcome at once (persist writes the woken hero): closing the page now dodges nothing
    this.persist();
    if (cause === 'hazard') audio.sfx('defeat');
    this.app.game.go(this, 'fade');
  }

  /** Runs while the screen is dark: undo the region if the mode says so, then wake somewhere safe. */
  private wake(plan: WakePlan) {
    const s = this.save;
    settleDefeat(s, this.visit, plan, (id) => this.chestLesson(id));
    if (plan.rewind) this.maps.delete(this.visit.map);
    const sameMap = plan.at.map === this.map.id && !plan.rewind;
    if (!sameMap) this.setMap(plan.at.map);
    for (const e of this.map.ents) {
      // bugs go back to their posts, and so do drones that are not resting in melted wax (before the hero is
      // placed, so he never wakes on a post)
      if (e.def.t !== 'bug' && (e.def.t !== 'drone' || resting(this.map, e, s.flags))) continue;
      e.x = e.ox;
      e.y = e.oy;
    }
    const spot = nearestOpen(this.map, plan.at.x, plan.at.y);
    this.hx = spot.x;
    this.hy = spot.y;
    this.prev = { ...spot };
    this.facing = 'down';
    if (plan.at.map !== this.visit.map) this.beginVisit();
    this.bugPos.clear();
    this.bugCooldown = 6;
    this.hurtGrace = 0;
    this.fainting = false;
    this.persist();
    const text =
      plan.note === 'rewind'
        ? 'The land rewinds. Everything since you arrived here is undone.'
        : plan.note === 'shake'
          ? 'You shake it off and catch your breath.'
          : `You wake ${plan.note === 'shrine' ? 'at the last shrine you visited' : 'where you entered this land'}, ${
              plan.heal === 'half' ? 'hearts half restored' : 'rested and ready to try again'
            }.`;
    const said = `${this.wakeNote} ${text}`.trim();
    this.wakeNote = '';
    setTimeout(() => this.toasts.show(said, 4500), 700);
  }

  private chestLesson(id: string): string | undefined {
    const mid = id.slice(0, id.indexOf('.'));
    if (!MAPS[mid]) return undefined;
    const e = this.getMap(mid).ents.find((x) => x.id === id);
    return e?.def.t === 'chest' ? e.def.lesson : undefined;
  }

  /* ---------- simulation ---------- */

  /** Time spent away in a fight or at a shrine counts as play, up to a point. */
  private played(ms: number) {
    const s = this.save.stats;
    s.playMs = (s.playMs ?? 0) + Math.min(Math.max(0, ms), AWAY_PLAY_MS);
  }

  update(dt: number) {
    this.view.update(dt);
    this.modal?.update?.(dt);
    if (this.modal?.closed) this.closed();
    this.talkGuard = Math.max(0, this.talkGuard - dt);
    this.hurtGrace = Math.max(0, this.hurtGrace - dt);
    // play time: the world's own clock runs only while it is on screen (a hidden tab gets no frames)
    if ((this.sinceKey += dt) <= IDLE_PLAY) this.save.stats.playMs = (this.save.stats.playMs ?? 0) + dt * 1000;
    // a toast drawn over the hero hides the very thing it talks about: near the top of the view they drop low. At a
    // lectern they keep to the top edge (unless the map's edge holds the room up under them), and the camera frames
    // the room and the hero in the space they leave (see frameLectern)
    const lectern = !!this.inscribe;
    const low = lectern ? this.lecternToastsLow : this.heroScreen().y < 1 / 3;
    if (low !== this.toastsLow) {
      this.toastsLow = low;
      this.toasts.el.classList.toggle('low', low);
    }
    this.toasts.el.classList.toggle('top', lectern && !low);

    if (this.anim) {
      const a = this.anim;
      a.t += dt / a.dur;
      if (a.kind === 'dash' && a.t < 1) {
        const p = easeInOut(Math.min(a.t, 1));
        this.view.particles.emit({
          x: lerp(a.fx, a.tx, p) * TILE + 4 + Math.random() * 8,
          y: lerp(a.fy, a.ty, p) * TILE + 4 + Math.random() * 10,
          color: Math.random() < 0.5 ? P.cyan : P.white,
          max: 0.3,
          size: 2,
          glow: true,
        });
      }
      if (a.t >= 1) {
        if (a.kind === 'bump' || a.kind === 'slash') this.anim = null;
        else this.arrive();
      }
    }

    const calm = () => !this.modal && !this.app.game.busy && !this.fainting;
    if (this.news && calm() && (this.news.wait -= dt) <= 0) this.announce();
    const idle = calm();
    if (!this.anim && idle) {
      const prompt = this.cmd !== null || this.search !== null;
      if (!prompt && this.repeat && this.repeat.left > 0) {
        this.repeat.left--;
        this.doStep(this.repeat.key);
      } else if (this.dance?.keys.length) {
        // a dance sends its next key once the last move has landed (into a prompt it opened, too)
        this.route(this.dance.keys.shift()!);
        this.dirty = true;
      } else if (this.dance) {
        this.dance = null;
        this.dirty = true;
      } else if (!prompt && this.queue.length) {
        this.heldStep = false;
        this.typed(this.queue.shift()!);
      }
    }

    // the land holds still while the hero edits it at a lectern
    if (idle && !this.inscribe && !this.lecternWait) {
      this.settleNpcs();
      this.updateBugs(dt);
    }

    const hp = this.heroPos();
    const focus = this.focus(hp.x + 8, hp.y + 8, dt);
    this.view.follow(focus.x, focus.y, dt, this.snapCam);
    this.snapCam = false;
    if (this.dirty) this.renderStatus();
  }

  /**
   * Where the camera looks: at the hero, or during a dance (and a moment after) at the hero and the
   * drones copying him together, so the dance can be watched. Drones too far away to share the screen
   * are left out of the picture.
   */
  private focus(x: number, y: number, dt: number): { x: number; y: number } {
    if (this.inscribe) return this.frameLectern(x, y);
    if (this.dance?.watchers.length) this.watching = { drones: this.dance.watchers, left: 1.2 };
    else if (this.watching && (this.watching.left -= dt) <= 0) this.watching = null;
    if (!this.watching) return { x, y };
    const { w, h } = this.view.viewSize;
    let [x0, x1, y0, y1] = [x, x, y, y];
    for (const d of this.watching.drones) {
      const p = this.bugPos.get(d.id) ?? { x: d.x * TILE, y: d.y * TILE };
      const [nx0, nx1, ny0, ny1] = [Math.min(x0, p.x + 8), Math.max(x1, p.x + 8), Math.min(y0, p.y + 8), Math.max(y1, p.y + 8)];
      if (nx1 - nx0 > w - TILE * 2 || ny1 - ny0 > h - TILE * 2) continue;
      [x0, x1, y0, y1] = [nx0, nx1, ny0, ny1];
    }
    // toasts gather at the top of the screen: frame the dance a little lower when there is room
    const lift = Math.max(0, Math.min(TILE * 1.5, (h - TILE * 2 - (y1 - y0)) / 2));
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 - lift };
  }

  /**
   * At a lectern: the room and the hero (with his lectern) in one picture, framed in the space the toasts and the status
   * line leave. When that space is too short for both, the room stays whole in it and the camera comes as near the
   * whole picture as it can; when even the room does not fit, its first lines show. The toasts keep to the top edge,
   * unless the map's edge stops the camera with the room under them: then they drop low while he stands there.
   */
  private frameLectern(x: number, y: number): { x: number; y: number } {
    const { room: r, ent: l } = this.inscribe!;
    const { w, h } = this.view.viewSize;
    const S = this.view.scale || 1;
    // (measured where there is a layout to measure)
    const box: DOMRect | null = this.toasts.el.children.length ? (this.toasts.el.getBoundingClientRect?.() ?? null) : null;
    const status = Math.max(0, this.h - (this.status.getBoundingClientRect?.()?.top ?? this.h)) / S;
    // what the toasts cover, in art pixels from their edge of the view (a margin past them)
    const top = box && !this.toastsLow ? box.bottom / S + 4 : 0;
    const bottom = box && this.toastsLow ? Math.max(status, (this.h - box.top) / S + 4) : status;
    const x0 = Math.min(x, r.x * TILE);
    const x1 = Math.max(x, (r.x + r.def.w) * TILE);
    const cx = x1 - x0 < w - TILE ? (x0 + x1) / 2 : (r.x + r.def.w / 2) * TILE;
    const y0 = Math.min(y - 8, l.y * TILE, r.y * TILE);
    const y1 = Math.max(y + 8, (l.y + 1) * TILE, (r.y + r.def.h) * TILE);
    const [ry0, ry1] = [r.y * TILE, (r.y + r.def.h) * TILE];
    // the middle of the free space lies (top - bottom) / 2 below the middle of the view; the room must stay inside it
    const cy = ry1 - ry0 > h - top - bottom ? ry0 - top + h / 2 : clamp((y0 + y1) / 2 - (top - bottom) / 2, ry1 + bottom - h / 2, ry0 - top + h / 2);
    // where the camera really stops (it never leaves the map): a room held up under the toasts sends them low
    const mh = this.map.h * TILE;
    const camY = mh <= h ? (mh - h) / 2 : clamp(cy - h / 2, 0, mh - h);
    if (box && !this.toastsLow && ry0 - camY < top) this.lecternToastsLow = true;
    return { x: cx, y: cy };
  }

  private updateBugs(dt: number) {
    const w = rules().world;
    this.bugCooldown = Math.max(0, this.bugCooldown - dt);
    // the hero holds the tile he stands on and, while he moves, the one he is landing on
    const a = this.anim;
    const heroAt = (x: number, y: number) => (x === this.hx && y === this.hy) || (!!a && 'tx' in a && x === a.tx && y === a.ty);
    for (const e of this.map.ents) {
      if (e.gone || (e.def.t !== 'bug' && e.def.t !== 'drone')) continue;
      const pos = this.bugPos.get(e.id) ?? { x: e.x * TILE, y: e.y * TILE };
      this.bugPos.set(e.id, pos);
      // drones keep pace with a dance; bugs amble
      const k = 1 - Math.exp(-dt * (e.def.t === 'drone' ? 14 : 10));
      pos.x += (e.x * TILE - pos.x) * k;
      pos.y += (e.y * TILE - pos.y) * k;
      if (e.def.t === 'drone' || e.def.warden) continue;
      // a bug found standing on the hero (nothing should put it there) steps off to a free neighbour
      if (!a && e.x === this.hx && e.y === this.hy) this.stepOff(e);
      let t = (this.bugTimers.get(e.id) ?? 1 + Math.random()) - dt;
      if (t <= 0) {
        t = bugDelay(w.bugStep, Math.random());
        const dxh = this.hx - e.x;
        const dyh = this.hy - e.y;
        // a bug stays passive until the player has met the teacher of the skills it tests
        const taught = this.bugTaught(e.def.kind);
        const hunting = bugHunts(w.bugChase, { dist: Math.abs(dxh) + Math.abs(dyh), taught, cooldown: this.bugCooldown });
        const steps: [number, number][] = hunting
          ? Math.abs(dxh) >= Math.abs(dyh)
            ? [[Math.sign(dxh), 0], [0, Math.sign(dyh)]]
            : [[0, Math.sign(dyh)], [Math.sign(dxh), 0]]
          : [([[1, 0], [-1, 0], [0, 1], [0, -1]] as [number, number][])[Math.floor(Math.random() * 4)]];
        for (const [sx, sy] of steps) {
          if (!sx && !sy) continue;
          const nx = e.x + sx;
          const ny = e.y + sy;
          if (heroAt(nx, ny)) {
            // bumping into the hero starts a fight only where the mode lets bugs hunt (and once he has landed)
            if (!this.anim && bugHunts(w.bugChase, { dist: 1, taught, cooldown: this.bugCooldown })) this.fight(e);
            break;
          }
          if (this.bugCanStand(e, nx, ny)) {
            e.x = nx;
            e.y = ny;
            break;
          }
        }
      }
      this.bugTimers.set(e.id, t);
    }
  }

  /** Where a roaming bug may step: open ground near its post, with nobody on it. */
  private bugCanStand(e: Ent, x: number, y: number): boolean {
    const c = cellAt(this.map, x, y);
    return (
      !!c &&
      standable(c) &&
      !c.glyph &&
      !entAt(this.map, x, y) &&
      !this.isDoor(x, y) &&
      // a script room's floor shows between its stones: no bug wanders into a buffer
      !roomAt(this.map, x, y) &&
      Math.abs(x - e.ox) <= 4 &&
      Math.abs(y - e.oy) <= 4
    );
  }

  private stepOff(e: Ent) {
    for (const [dx, dy] of Object.values(DIRS)) {
      if (!this.bugCanStand(e, e.x + dx, e.y + dy)) continue;
      e.x += dx;
      e.y += dy;
      return;
    }
  }

  /** Has the player met the teacher whose lessons this kind of bug tests, or come knowing that lesson already? */
  private bugTaught(kind: string): boolean {
    const t = TEACHERS[kind];
    if (!t || this.save.flags.includes(`talk:${t}`)) return true;
    const page = DIALOGS[t]?.gives;
    return page !== undefined && this.save.scrolls.includes(page);
  }

  private heroPos(): { x: number; y: number; z: number; alpha: number } {
    const a = this.anim;
    let x = this.hx * TILE;
    let y = this.hy * TILE;
    let z = 0;
    let alpha = 1;
    if (a) {
      const t = Math.min(a.t, 1);
      if (a.kind === 'bump') {
        const p = Math.sin(t * Math.PI) * 3;
        x += a.dx * p;
        y += a.dy * p;
      } else if (a.kind === 'slash') {
        const [dx, dy] = FACE[this.facing];
        const p = Math.sin(t * Math.PI) * 4;
        x += dx * p;
        y += dy * p;
      } else if (a.kind === 'warp') {
        alpha = Math.abs(1 - t * 2);
        if (t >= 0.5) {
          x = a.tx * TILE;
          y = a.ty * TILE;
        }
        z = (1 - alpha) * 10;
      } else {
        const p = a.kind === 'step' ? t : easeInOut(t);
        x = lerp(a.fx, a.tx, p) * TILE;
        y = lerp(a.fy, a.ty, p) * TILE;
        if (a.kind === 'leap') z = Math.sin(t * Math.PI) * (7 + Math.abs(a.tx - a.fx) * 1.6);
      }
    }
    return { x, y, z, alpha };
  }

  /* ---------- drawing ---------- */

  render(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const time = this.view.time;
    const actors: Actor[] = [];
    const labels: Label[] = [];
    for (const e of this.map.ents) {
      const d = e.def;
      if (e.gone) {
        // a lifted portcullis shows its spikes in the top of the doorway, and how many moves it has left
        const left = this.gates.movesLeft(e.id);
        if (d.t === 'portcullis' && left !== undefined) {
          actors.push({ x: e.x * TILE, y: e.y * TILE, sprite: sprite('portcullisUp'), shadow: 0, sortBias: -8 });
          labels.push({ x: e.x * TILE + 8, y: e.y * TILE - 2, text: String(left), color: left <= 1 ? P.orange : P.yellow });
        }
        continue;
      }
      const ax = e.x * TILE;
      const ay = e.y * TILE;
      switch (d.t) {
        case 'npc':
          actors.push({ x: ax, y: ay, z: Math.sin(time * 2.4 + e.x) > 0.4 ? 1 : 0, sprite: sprite(d.sprite, { remap: d.tint ? TINTS[d.tint] : undefined }), shadow: 11 });
          break;
        case 'sign':
          actors.push({ x: ax, y: ay, sprite: sprite('sign'), shadow: 8 });
          break;
        case 'chest': {
          const open = this.save.chests.includes(e.id);
          actors.push({ x: ax, y: ay, sprite: sprite(open ? 'chestOpen' : 'chest'), shadow: 13, glow: open ? undefined : 'rgba(255,205,117,0.22)', glowR: 18 + Math.sin(time * 3) * 3 });
          if (!open && Math.random() < 0.04) this.view.particles.emit({ x: ax + 2 + Math.random() * 12, y: ay + 2 + Math.random() * 8, vy: -8, color: P.yellow, max: 0.8, glow: true });
          break;
        }
        case 'shrine': {
          const done = this.shrineCleared(d.hole);
          actors.push({
            x: ax,
            y: ay,
            sprite: sprite('shrine', done ? { remap: { r: P.yellow } } : {}),
            shadow: 13,
            glow: done ? 'rgba(255,205,117,0.25)' : 'rgba(115,239,247,0.3)',
            glowR: 20 + Math.sin(time * 2.5 + e.x) * 4,
          });
          if (Math.random() < 0.05) this.view.particles.emit({ x: ax + Math.random() * 16, y: ay + 12, vy: -10 - Math.random() * 8, color: done ? P.yellow : P.cyan, max: 1, glow: true });
          break;
        }
        case 'thorn':
          actors.push({ x: ax, y: ay, sprite: sprite('thorn'), shadow: 12 });
          break;
        case 'gate':
          actors.push({ x: ax, y: ay, sprite: sprite('gate'), shadow: 0 });
          break;
        case 'seal': {
          const glow = SEAL_GLOW[bugKindOfCached(d.bug)] ?? P.pink;
          actors.push({ x: ax, y: ay, sprite: sprite('seal', { remap: { P: glow } }), shadow: 0, glow: 'rgba(233,138,176,0.28)', glowR: 16 + Math.sin(time * 2 + e.y) * 3 });
          break;
        }
        case 'lever':
          actors.push({ x: ax, y: ay, sprite: sprite(this.gates.movesLeft(d.opens) !== undefined ? 'leverPulled' : 'lever'), shadow: 10 });
          break;
        case 'portcullis':
          actors.push({ x: ax, y: ay, sprite: sprite('portcullis'), shadow: 0 });
          break;
        case 'lectern': {
          const here = this.inscribe?.ent === e;
          actors.push({ x: ax, y: ay, sprite: sprite('lectern'), shadow: 12, glow: here ? 'rgba(115,239,247,0.35)' : 'rgba(115,239,247,0.12)', glowR: 16 + Math.sin(time * 2 + e.x) * 2 });
          break;
        }
        case 'bug': {
          const pos = this.bugPos.get(e.id) ?? { x: ax, y: ay };
          const floats = d.kind === 'wraith' || d.kind === 'eel' || d.kind === 'wasp' || d.kind === 'shifter' || d.kind === 'overwriter';
          const heavy = d.kind === 'golem' || d.kind === 'owl' || d.kind === 'automaton' || d.kind === 'mole';
          const hop = floats
            ? 2 + Math.sin(time * (d.kind === 'wasp' ? 9 : 3) + e.ox) * 1.5
            : Math.abs(Math.sin(time * (d.kind === 'cricket' || d.kind === 'toad' ? 6 : 4.5) + e.ox)) * (heavy ? 1 : d.kind === 'cricket' || d.kind === 'toad' ? 4 : 2.5);
          actors.push({
            x: pos.x,
            y: pos.y,
            z: hop,
            sprite: sprite(d.kind),
            shadow: 12,
            scale: d.kind === 'klik' || d.kind === 'overwriter' || (d.kind === 'owl' && d.warden) ? 1.5 : d.warden ? 1.25 : 1,
            alpha: d.kind === 'wraith' ? 0.85 : 1,
            glow: d.warden ? 'rgba(177,62,83,0.4)' : undefined,
            glowR: 24 + Math.sin(time * 4) * 4,
          });
          break;
        }
        case 'drone': {
          const pos = this.bugPos.get(e.id) ?? { x: ax, y: ay };
          const rests = resting(this.map, e, this.save.flags);
          // a drone copying a dance hovers higher and glows
          const dancing = !!this.dance?.watchers.includes(e);
          actors.push({
            x: pos.x,
            y: pos.y,
            z: rests ? 1 : 3 + Math.sin(time * 11 + e.ox) * 1.2 + (dancing ? 2 : 0),
            sprite: sprite('drone', { flip: Math.sin(time * 1.3 + e.oy) < 0 }),
            shadow: 10,
            glow: dancing ? 'rgba(255,220,120,0.45)' : undefined,
            glowR: 18,
          });
          break;
        }
        case 'cradle':
          actors.push({ x: ax, y: ay, sprite: sprite('cradle'), shadow: 0, sortBias: -10, glow: WAX_GLOW, glowR: 12 + Math.sin(time * 2 + e.x) * 2 });
          break;
        case 'wax':
          actors.push({ x: ax, y: ay, sprite: sprite('wax'), shadow: 0, glow: WAX_GLOW, glowR: 16 + Math.sin(time * 1.5 + e.y) * 2 });
          break;
        case 'exit':
          break;
      }
    }

    // marks dropped in this land: a pennant and the letter
    for (const [name, at] of this.marksHere()) {
      actors.push({ x: at.x * TILE, y: at.y * TILE, sprite: sprite('waymark'), shadow: 6, sortBias: -6 });
      labels.push({ x: at.x * TILE + 11, y: at.y * TILE + 5, text: name, color: P.ink });
    }
    // at a lectern its room's lines are numbered down the frame, as `:set number` numbers a buffer's: hints name lines
    if (this.inscribe) {
      const { room, lectern } = this.inscribe;
      labels.push(...gutterLabels({ x: room.x, y: room.y, h: room.def.h }, lectern.vim.lines.length, lectern.vim.cursor.row));
    }

    const hp = this.heroPos();
    const name = heroSprite(this.facing, this.anim, this.walkPhase);
    actors.push({
      x: hp.x,
      y: hp.y,
      z: hp.z,
      alpha: hp.alpha,
      sprite: sprite(name, { flip: this.facing === 'left' }),
      shadow: 10,
      glow: 'rgba(115,239,247,0.10)',
      glowR: 30,
      sortBias: 1,
    });
    this.view.draw(ctx, w, h, actors, 0, labels, this.lecternMarks());
  }

  /** Is this shrine's hole cleared under the mode's golf rules? Worked out once per world entry. */
  private shrineCleared(hole: string): boolean {
    let done = this.cleared.get(hole);
    if (done === undefined) this.cleared.set(hole, (done = isHoleCleared(hole, this.golfBest)));
    return done;
  }

  /** Every lettered mark that points into this land (the jump-back mark stays invisible). */
  private marksHere(): [string, MarkSpot][] {
    const out: [string, MarkSpot][] = [];
    for (const [k, [x, y]] of Object.entries(this.save.marks?.[this.map.id] ?? {})) if (isMarkName(k)) out.push([k, { map: this.map.id, x, y }]);
    for (const [k, m] of Object.entries(this.save.fileMarks ?? {})) if (m.map === this.map.id) out.push([k, m]);
    return out;
  }

  private renderStatus() {
    this.dirty = false;
    const s = this.save;
    if (this.inscribe) {
      this.status.className = 'statusline lectern';
      this.status.innerHTML = this.lecternStatus();
      return;
    }
    if (this.cmd !== null) {
      this.status.className = 'statusline cmd';
      this.status.innerHTML = `<span class="cmdline">:${esc(this.cmd)}<span class="caret"></span></span><span class="spacer"></span><span class="seg dim">:help · :map · :messages · :w save · :q title</span>`;
      return;
    }
    if (this.search !== null) {
      this.status.className = 'statusline cmd';
      this.status.innerHTML = `<span class="cmdline">${this.search.back ? '?' : '/'}${esc(this.search.text)}<span class="caret"></span></span><span class="spacer"></span><span class="seg dim">Enter blinks to the match · Esc never mind</span>`;
      return;
    }
    this.status.className = 'statusline';
    this.status.innerHTML = this.normalStatus(false);
    // big text in a 16:9 window does not fit every heart and rune: a line wider than the screen is drawn compact
    // (the hearts as a count, the rune bar without the innate h j k l), and past that the rune bar gives way at its
    // start (world.css), so the position never leaves the screen
    if (this.status.scrollWidth > this.status.clientWidth) {
      this.status.className = 'statusline compact';
      this.status.innerHTML = this.normalStatus(true);
      // and where even that is cut short, the rune bar fades out at the cut
      const runes = this.status.querySelector('.runes');
      const first = runes?.firstElementChild;
      if (runes && first && first.getBoundingClientRect().left < runes.getBoundingClientRect().left) runes.classList.add('cut');
    }
  }

  /** At a lectern the status line is the room's: Vim's mode, the room, the command line or the keys so far. */
  private lecternStatus(): string {
    const { room, lectern } = this.inscribe!;
    const vim = lectern.vim;
    const line = vim.cmdline;
    if (line !== null) {
      return `<span class="cmdline">${esc(line)}<span class="caret"></span></span><span class="spacer"></span><span class="seg dim">Enter runs it on the stones · Esc never mind</span>`;
    }
    const mode = vim.mode;
    const c = vim.cursor;
    const hidden = vim.lines.length > room.def.h ? `<span class="seg dim">+${vim.lines.length - room.def.h} below</span>` : '';
    return `
      <span class="mode ${mode}">${MODE_LABEL[mode] ?? mode.toUpperCase()}</span>
      <span class="seg area">${esc(room.def.name)}</span>
      ${hidden}
      <span class="spacer"></span>
      <span class="seg pending">${esc(vim.pending)}</span>
      <span class="seg dim">Esc steps back · u undo · :e! as found</span>
      <span class="seg pos">${c.row + 1}:${c.col + 1}</span>`;
  }

  private normalStatus(compact: boolean): string {
    const s = this.save;
    let hearts = '';
    if (compact) {
      const whole = Math.floor(s.hp / 2);
      const have = `${whole || s.hp % 2 === 0 ? whole : ''}${s.hp % 2 ? '½' : ''}`;
      hearts = `${heartImg(s.hp >= 2 ? 'heartFull' : s.hp === 1 ? 'heartHalf' : 'heartEmpty')}<span class="count">${have}/${s.maxHp / 2}</span>`;
    } else {
      for (let i = 0; i < s.maxHp / 2; i++) {
        const v = s.hp - i * 2;
        hearts += heartImg(v >= 2 ? 'heartFull' : v === 1 ? 'heartHalf' : 'heartEmpty');
      }
    }
    const pend = this.keys.shown;
    // Vim's own words for it, bottom left
    const rec = this.rec.reg !== null ? `<span class="seg rec">recording @${this.rec.reg}</span>` : '';
    // Hard and Hardcore hide the rune bar and the position: you are expected to know both
    let hud = '';
    if (rules().world.hud) {
      const act2 = s.flags.includes('act2') || ACT2_RUNES.some((r) => hasRune(s.runes, r));
      const act3 = s.flags.includes('act2:done') || EDIT_RUNES.some((r) => hasRune(s.runes, r));
      const show = [...(compact ? [] : ['h', 'j', 'k', 'l']), 'w', 'b', 'e', 'x', '0', '$', 'gg', 'G', 'f', 't', '%', ...(act2 ? ACT2_RUNES : []), ...(act3 ? EDIT_RUNES : [])];
      const runes = show.map((k) => `<kbd class="${hasRune(s.runes, k) ? '' : 'off'}">${hasRune(s.runes, k) ? esc(k) : '·'}</kbd>`).join('');
      hud = `<span class="seg runes">${runes}</span><span class="seg pos">${this.hy + 1}:${this.hx + 1}</span>`;
    }
    return `
      <span class="mode normal">NORMAL</span>
      <span class="seg area">${esc(this.map.name)}</span>
      <span class="seg hearts">${hearts}</span>
      ${rec}
      <span class="spacer"></span>
      <span class="seg pending">${esc(pend)}</span>
      ${hud}`;
  }
}

/**
 * Write the save and say whether storage kept it: false when storage is full or blocked, or when another tab has
 * saved this adventure since (writeSave refuses a stale copy, and the App says so).
 */
function store(save: SaveData): boolean {
  return writeSave(save);
}

/**
 * A heart for the status line. Its size is given up front: a data URL decodes a moment later, and the status line
 * is measured (does it fit?) as soon as it is drawn.
 */
function heartImg(name: string): string {
  const sp = sprite(name);
  return `<img src="${spriteUrl(name, 3)}" width="${sp.width * 3}" height="${sp.height * 3}" alt="">`;
}

/** Where a fresh arrival (or a legacy save) starts on a map. */
function entrySpawn(map: GameMap): { x: number; y: number } {
  return map.spawns.s ?? map.spawns.a ?? map.spawns.b ?? Object.values(map.spawns)[0];
}

function portraitOf(npc: { sprite: string; tint?: string }) {
  return { sprite: npc.sprite, opts: npc.tint ? { remap: TINTS[npc.tint] } : undefined };
}

/** The name of the warden a seal waits on. */
function wardenName(bugId: string): string {
  const kind = bugKindOfCached(bugId);
  return kind ? ENEMIES[kind].wardenName : 'its warden';
}

const kinds = new Map<string, ReturnType<typeof bugKindOf>>();
function bugKindOfCached(bugId: string) {
  if (!kinds.has(bugId)) kinds.set(bugId, bugKindOf(bugId));
  return kinds.get(bugId) ?? 'klik';
}
