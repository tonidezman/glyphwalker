import type { Challenge } from './challenges';
import type { App } from '../app';
import { audio, type MusicName, type SfxName } from '../audio';
import type { Scene } from '../core/game';
import { loadArenaBest, recordArena } from '../core/save';
import { clamp, easeOut, el, esc, PERFECT, perfects, rich, rng } from '../core/util';
import { Particles } from '../gfx/particles';
import { P } from '../gfx/spriteData';
import { sprite, spriteUrl } from '../gfx/sprites';
import { THEMES, type Theme } from '../gfx/tiles';
import type { ForgeRequest } from '../forge';
import { recordRound, type RoundRecord } from '../learn';
import { coach, type Tip } from '../learn/coach';
import { DIFFICULTY_INFO, getSettings, rules, type BattleRules, type Rules } from '../rules';
import { EditorView, staticLines, staticWindow, type StaticView } from '../ui/editor';
import { keycaps, tipHtml } from '../ui/widgets';
import { fitStage, type Box, type Fighter, type StageFit } from './stage';
import { parseKeys, Vim } from '../vim';
import { knowsMotion } from '../world/content';
import type { BugKind } from '../world/logic';
import { ENEMIES, type EnemyDef } from './challenges';
import {
  arenaFoe,
  arenaSpeed,
  ASSIST_RUNG,
  Encounter,
  fleeCheck,
  FOREMAN_SEAL,
  hurtScale,
  isBoss,
  keyLen,
  localMet,
  modPace,
  modRules,
  modSeal,
  paceFor,
  recapFacts,
  Round,
  roundPoints,
  scorePoints,
  scoreShare,
  solveDamage,
  timeoutDamage,
  type DemoSpec,
  type HintContent,
  type LessonCard,
  type MetStore,
  type RoundEvent,
  type RoundPlan,
  watchDemo,
} from './encounters';
import { timeoutRung } from './encounters/hints';
import { KeyGate } from './encounters/keygate';
import { howToFight } from './encounters/lessons';
import { shapeOf } from './encounters/keyshape';

export interface BattleResult {
  outcome: 'win' | 'lose' | 'flee';
  hp: number;
  crits: number;
  keys: number;
  score: number;
  waves: number;
  /** The fraction of a half-heart a damage gloss left owed (see hurtScale): pass it to the next fight as `owed`. */
  owed: number;
  /** Half-hearts the rules restore after a won fight; the caller applies them on top of `hp`. */
  heal?: number;
}

export interface BattleConfig {
  kind: BugKind;
  warden: boolean;
  theme: string;
  hp: number;
  maxHp: number;
  /** endless waves, score attack */
  arena?: boolean;
  /** Rule changes for this one fight (the Gauntlet's buffs and handicaps). See BattleMods. */
  mods?: BattleMods;
  /**
   * Deal rounds from here instead of the enemy's own deck (deterministic modes such as the Gauntlet). The fight is
   * then duels and ghost duels only (no hydras, echoes, trawls, macro trials or heists); a warden still fights
   * with its boss file. Such a fight is scored and shared, so it has no first-meeting lessons (nor does the Arena):
   * every player meets the same timed rounds.
   */
  deck?: () => Challenge;
  /** Seed for anything random in the fight, so a replayed run is identical. */
  seed?: number;
  /** How many rounds must be won (overrides the enemy's HP; 0 or undefined = use HP). Every solved round takes
   * exactly one, critical or not. Ignored when the warden fights with a boss file, and in the Arena. */
  rounds?: number;
  /** Where the mastery records say the rounds were played (default 'arena' in the Arena, else 'battle'). */
  source?: RoundRecord['source'];
  /** What losing costs, in a sentence for the defeat card ("You will wake at the last shrine ..."). */
  lose?: string;
  /** A fraction of a half-heart still owed from earlier fights under a damage gloss (BattleResult.owed). */
  owed?: number;
  /**
   * The world runes the hero holds (an adventure's save). Reach rounds, their par lines, demos and hints then
   * use only motions the road has taught. Omitted in free play, where every motion is fair game.
   */
  runes?: readonly string[];
  onEnd(r: BattleResult): void;
}

/** Per-fight rule changes. Every field is optional and defaults to "no change". */
export interface BattleMods {
  /** Multiplies the round clock. */
  clockScale?: number;
  /** Keys the player may not use (a seal; refused with a bell and a message naming `sealName`). */
  deny?: readonly string[];
  sealName?: string;
  /** Keys that do not count toward par (e.g. ['.'] for "the dot is free"). */
  freeKeys?: readonly string[];
  /** Added to the critical-hit allowance (negative makes criticals stricter). */
  critSlack?: number;
  /** Damage dealt by a critical (default 2) and by a plain hit (default 1). */
  critDamage?: number;
  hitDamage?: number;
  /** Multiplies the half-hearts lost to timeouts and strikes. */
  damageScale?: number;
  /** Multiplies the score. */
  scoreScale?: number;
}

type State = 'intro' | 'card' | 'demo' | 'active' | 'hit' | 'hurt' | 'phase' | 'dying' | 'result';

const HURT_SECONDS = 1;
const DYING_SECONDS = 1;
/** Seconds per key when a ghost demonstrates a solution. */
const DEMO_STEP = 0.3;
/** Cards (and demos and the result) ignore keys this long, so typing ahead cannot dismiss them unread. */
const CARD_GUARD = 0.35;
/** Extra seconds a boss's own words stay up before its phase opens (the clock waits; typed keys are kept). */
const DIRE_SECONDS = 1.6;
/** Lines the editor shows before it scrolls; a longer goal shows a window of as many lines around the fault. */
const BATTLE_ROWS = 14;
/** The panel's top should stay below this share of the window, leaving the fighters room (see fitPanel). */
const PANEL_TOP_MIN = 0.24;
/** At big text a tall file's panes show at least this many rows (they scroll with the cursor). */
const MIN_PANE_ROWS = 5;
/** Themes fought under a night sky: the backdrop twinkles with stars. */
const NIGHT_THEMES = new Set(['swamp', 'peaks', 'scriptorium', 'vale', 'lake', 'archive', 'undertext', 'lattice', 'burrows', 'masks', 'marsh', 'foundry', 'core']);
/**
 * Grounds pale enough under the panel (the shore's sand, the Core's blank page) that the recap's and the footer's
 * quieter text needs a lighter tone to stay readable (see .battle.pale in battle.css; every other ground passes).
 */
const PALE_GROUNDS = new Set(['shore', 'core']);
/** Each Act II and Act III family announces itself with its own cry. */
const CRY: Partial<Record<BugKind, SfxName>> = {
  crab: 'crab',
  cricket: 'cricket',
  eel: 'eel',
  wasp: 'wasp',
  owl: 'owl',
  spider: 'spider',
  mole: 'mole',
  shifter: 'shifter',
  toad: 'toad',
  automaton: 'automaton',
  overwriter: 'overwriter',
};
/** The Overwriter's sky, top and horizon, phase by phase: it goes darker as the world is unwritten. */
const OVERWRITER_SKY: readonly [string, string][] = [
  ['#1a0f2a', '#6a1f3f'],
  ['#140a22', '#4f1234'],
  ['#0d0618', '#360b27'],
  ['#05030a', '#1f0513'],
];
/** Final bosses that bring their own theme even when not placed as a warden (they always fight with their boss file). */
const FINAL_MUSIC: Partial<Record<BugKind, MusicName>> = { overwriter: 'overwriter' };
/** The bosses drawn largest: each act's last, King Klik, the Archivist (the owl warden) and the Overwriter. */
const finalBoss = (kind: BugKind, warden: boolean) => kind === 'klik' || kind === 'overwriter' || (kind === 'owl' && warden);
/** The tag a round's kind shows before its prompt, and whether its key budget is shown. */
const ROUND_TAG: Partial<Record<RoundPlan['type'], [string, boolean]>> = {
  echo: ['echo', true],
  trial: ['macro trial', true],
  heist: ['heist', false],
  trawl: ['trawl', false],
  web: ['web', true],
  burrow: ['burrow', true],
  shift: ['shift', true],
  glob: ['glob', true],
  norm: ['assembly line', true],
};

/** Is the host command `ex` the Ex command `full`, abbreviated to at least `min` letters, with or without `!`? */
function exIs(ex: string, full: string, min: number): boolean {
  const m = /^([a-z]+)!?$/.exec(ex);
  return !!m && m[1].length >= min && full.startsWith(m[1]);
}

/** Ex commands that write (`:w`, `:wq`, `:x`, `:up` ...), with their shortest abbreviations. */
const WRITES: readonly [string, number][] = [
  ['write', 1],
  ['wq', 2],
  ['xit', 1],
  ['exit', 3],
  ['wall', 2],
  ['wqall', 3],
  ['xall', 2],
  ['update', 2],
];

/** What the placeholders of a shape hint stand for, as far as this shape uses them: " · # a number, _ a key". */
function shapeLegend(shape: readonly string[]): string {
  const parts = [shape.includes('#') && '# a number', shape.includes('_') && '_ a key', shape.includes('…') && '… typed text'].filter(Boolean);
  return parts.length ? ` · ${parts.join(', ')}` : '';
}

/** "½ heart", "1 heart", "1½ hearts". */
function hearts(half: number): string {
  const whole = Math.floor(half / 2);
  const s = `${whole || ''}${half % 2 ? '½' : ''}`;
  return `${s} heart${half > 2 ? 's' : ''}`;
}

/** The first row where two texts differ, or null when they match. */
function firstDiff(a: readonly string[], b: readonly string[]): number | null {
  for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) return Math.min(i, b.length - 1);
  return null;
}

interface Demo {
  spec: DemoSpec;
  vim: Vim;
  i: number;
  t: number;
  typed: string[];
  then: () => void;
}

/** A fight in a text buffer: repair what the bug corrupted before its attack lands. */
export class BattleScene implements Scene {
  private root = el('div', 'battle');
  private heartsEl = el('div', 'hearts');
  private enemyName = el('div', 'nm');
  private hpFill = el('i');
  private hpText = el('span', 'hp-text');
  private promptEl = el('div', 'b-prompt');
  private noteEl = el('div', 'b-note');
  private timerFill = el('i');
  private timerEl = el('div', 'b-timer');
  private ghostEl = el('div', 'b-ghost');
  private goalWrap = el('div', 'editor goal');
  private goalBody = el('div', 'ed-body');
  private footKeys = el('span', 'keys');
  private footPar = el('span', 'par');
  private hintEl = el('div', 'b-hint');
  private recapEl = el('div', 'b-recap');
  private announce = el('div', 'b-announce');
  private floaters = el('div', 'b-floaters');
  private resultEl = el('div', 'b-result');
  private cardEl = el('div', 'b-card');
  private waveEl = el('div', 'b-wave');
  private editor = new EditorView('corrupted.txt', BATTLE_ROWS);
  /** The HUD plates and the panel: the fighters stand in the room they leave (see fitStage). */
  private heroPlate = el('div', 'b-plate hero', '<div class="nm">Blink</div>');
  private enemyPlate = el('div', 'b-plate enemy');
  private panel = el('div', 'b-panel');

  private readonly r: Rules = rules();
  /** The mode's battle rules with this fight's mods applied. */
  private readonly b: BattleRules;
  private readonly calm = getSettings().calm;
  private readonly met: MetStore = localMet();
  /** Everything random in the fight draws from here (seeded when the config asks). */
  private readonly rand: () => number;
  private theme: Theme;
  private enemy!: EnemyDef;
  private encounter!: Encounter;
  private kind: BugKind;
  private warden: boolean;
  private enemyHp = 1;
  private enemyMax = 1;
  /** The enemy's HP is a number of rounds to win (BattleConfig.rounds). */
  private roundsMode = false;
  private hp: number;
  private round: Round | null = null;
  /** A round waiting behind its lesson cards and demo. */
  private lesson: { plan: RoundPlan; cards: LessonCard[] } | null = null;
  private demo: Demo | null = null;
  /** Held keys and keys typed in pauses: what reaches the round, and when (see KeyGate). */
  private readonly gate = new KeyGate();
  private timeouts = 0;
  /** The fraction of a half-heart a damage gloss has left owed (see hurtScale). */
  private owed: number;
  private lastTick = 0;
  /** Ghost keys shown in the strip (-1: none yet, -2: the race is veiled). */
  private ghostShown = -1;
  private escNoted = false;
  private noteTimer = 0;
  /** Seconds the goal pane has been up this round (it fades after rules.goalFadeSeconds). */
  private roundT = 0;
  /** The goal's rows the pane has shown this round: it never fades before every one has been on screen. */
  private goalSeen: boolean[] = [];
  /** A goal pane showing rows its window had not reached yet, from this row, before it may fade (null: in step). */
  private goalPeek: number | null = null;
  /** The current attempt has been sent to the mastery records. */
  private recorded = false;
  /** The round's file is longer than the panes' window (BATTLE_ROWS): its goal is shown without numbers when it is not in step. */
  private long = false;
  /** The goal pane's last first difference, for a window that is not in step with the buffer (see goalHtml). */
  private goalFocus = 0;
  private recaps: string[] = [];
  /** The habit coach's biggest saving this fight, for the result card (rules.coach 'summary'). */
  private bestTip: Tip | null = null;

  private state: State = 'intro';
  private stateT = 0;
  /** Seconds the intro or phase card stays up before the next round is dealt. */
  private hold = 0;
  private time = 0;
  private crits = 0;
  private combo = 0;
  private keys = 0;
  private score = 0;
  private wave = 0;
  private outcome: BattleResult['outcome'] = 'win';
  private particles = new Particles();
  private shake = 0;
  private heroFlash = 0;
  private enemyFlash = 0;
  private lunge = 0; // >0 hero lunging, <0 enemy lunging
  /** 0..1: how far the stage is raised to make room for a tall file. */
  private lift = 0;
  /** The fighters' ground line and sizes, eased toward what fitStage says (null until the first frame). */
  private stageFit: StageFit | null = null;
  private stageAt = 0;
  /** The middle of the enemy as last drawn, in canvas pixels: where hits burst. */
  private enemyMid = 0;
  private stars: { x: number; y: number; s: number }[] = [];

  constructor(
    private app: App,
    private cfg: BattleConfig,
  ) {
    this.b = modRules(this.r.battle, cfg.mods);
    this.rand = cfg.seed !== undefined ? rng(cfg.seed) : Math.random;
    this.theme = THEMES[cfg.theme];
    this.hp = cfg.hp;
    this.owed = cfg.owed ?? 0;
    this.kind = cfg.kind;
    this.warden = cfg.warden;
    for (let i = 0; i < 60; i++) this.stars.push({ x: Math.random(), y: Math.random() * 0.5, s: Math.random() });
    this.setEnemy(cfg.kind, cfg.warden);

    const top = el('div', 'b-top');
    this.heroPlate.appendChild(this.heartsEl);
    const bar = el('div', 'hpbar');
    bar.append(this.hpFill, this.hpText);
    this.enemyPlate.append(this.enemyName, bar);
    top.append(this.heroPlate, this.waveEl, this.enemyPlate);

    const panel = this.panel;
    this.timerEl.appendChild(this.timerFill);
    const eds = el('div', 'b-eds');
    this.goalWrap.append(el('div', 'ed-title', '<span class="dots"><i></i><i></i><i></i></span><span class="name">goal</span>'), this.goalBody);
    eds.append(this.editor.el, this.goalWrap);
    const foot = el('div', 'b-foot');
    const help = this.b.hintRungs ? '<kbd>:hint</kbd> · ' : '';
    const reset = this.b.restart === 'sealed' ? '' : '<kbd>:e!</kbd> reset · ';
    foot.append(this.footKeys, this.footPar, el('span', 'help', `<kbd>u</kbd> undo · ${reset}${help}<kbd>:q</kbd> flee`));
    panel.append(this.promptEl, this.noteEl, this.timerEl, this.ghostEl, eds, this.hintEl, this.recapEl, foot);
    this.root.append(top, this.floaters, this.announce, panel, this.cardEl, this.resultEl);
    this.root.classList.toggle('calm', this.calm);
    this.root.classList.toggle('pale', PALE_GROUNDS.has(this.cfg.theme));
  }

  private get boss() {
    return isBoss(this.kind, this.warden);
  }

  private setEnemy(kind: BugKind, warden: boolean, forgeLevel?: ForgeRequest['level']) {
    const cfg = this.cfg;
    this.kind = kind;
    this.warden = warden;
    this.enemy = ENEMIES[kind];
    this.encounter = new Encounter({
      kind,
      warden,
      arena: cfg.arena,
      rules: this.b,
      met: this.met,
      r: this.rand,
      deck: cfg.deck,
      ban: modSeal(cfg.mods),
      free: cfg.mods?.freeKeys,
      forgeLevel,
      ...(cfg.runes ? { knows: (k: string) => knowsMotion(cfg.runes!, k) } : {}),
      // a scored fight (the Arena, a Gauntlet deck) is the same timed fight for everyone: no untimed lessons
      ...(cfg.arena || cfg.deck ? { lessons: false } : {}),
    });
    const rounds = !cfg.arena && !this.encounter.boss ? (cfg.rounds ?? 0) : 0;
    this.roundsMode = rounds > 0;
    this.enemyMax = rounds > 0 ? rounds : this.encounter.hpFor(warden ? this.enemy.wardenHp : this.enemy.hp);
    this.enemyHp = this.enemyMax;
    this.enemyName.textContent = warden ? this.enemy.wardenName : this.enemy.name;
  }

  /** The fight's track: a warden may bring its own theme (the Archivist does), and so does the Overwriter. */
  private music(): MusicName {
    const own = FINAL_MUSIC[this.kind] ?? (this.warden ? this.enemy.wardenMusic : undefined);
    return own ?? this.enemy.music;
  }

  /** The enemy's family cry, if it has one (Act II's families do). */
  private cry(volume = 1) {
    const cry = CRY[this.kind];
    if (cry) audio.sfx(cry, { volume });
  }

  enter() {
    this.app.game.ui.appendChild(this.root);
    audio.music(this.music());
    this.cry();
    this.renderBars();
    // an endurance fight (BattleConfig.rounds) says how many wins it takes instead of a taunt; a boss whose first
    // phase has words of its own says those
    const intro = this.encounter.boss?.phases[0]?.intro;
    this.say(`${this.warden ? this.enemy.wardenName : this.enemy.name} attacks!`, this.roundsMode ? `Win ${this.enemyMax} rounds to beat it.` : (intro?.line ?? this.enemy.taunt));
    this.root.classList.add('intro');
    this.root.classList.toggle('final', finalBoss(this.kind, this.warden));
    this.state = 'intro';
    this.stateT = 0;
    this.hold = this.b.introSeconds + (intro && !this.roundsMode ? DIRE_SECONDS : 0);
    if (intro && !this.roundsMode) this.announce.classList.add('dire');
    if (this.cfg.arena) this.waveEl.textContent = 'Wave 1';
  }

  exit() {
    this.root.remove();
  }

  /** A new window size: the panel may fit at full size again, or no longer, and the panes show more or fewer columns. */
  resize() {
    if (this.state !== 'active') return;
    this.fitPanel();
    this.renderEditor();
  }

  /* ---------- dealing rounds ---------- */

  private pace() {
    return modPace(paceFor(this.b, this.enemy, this.warden, this.cfg.arena ? arenaSpeed(this.wave) : 1), this.cfg.mods);
  }

  private deal() {
    if (this.encounter.exhausted) {
      this.die();
      return;
    }
    const plan = this.encounter.next();
    if (plan.lesson.length) {
      this.lesson = { plan, cards: [...plan.lesson] };
      this.showCard();
    } else this.begin(plan);
  }

  private showCard() {
    const l = this.lesson!;
    const card = l.cards[0];
    const next = l.cards.length > 1 ? 'next' : l.plan.demo ? 'watch a ghost do one' : 'fight';
    // Esc skips the cards still to come and the demo; on a last card with no demo there is nothing to skip
    const skip = l.cards.length > 1 || l.plan.demo ? ' · <kbd>Esc</kbd> skip' : '';
    this.cardEl.innerHTML = `<div class="r-card lesson"><div class="kicker">first meeting</div><h2>${esc(card.title)}</h2><p>${rich(card.body)}</p><div class="card-foot"><kbd>⏎</kbd> ${next}${skip}</div></div>`;
    this.cardEl.classList.add('show');
    this.state = 'card';
    this.stateT = 0;
    // the round comes after the cards: nothing typed before them is meant for it
    this.gate.clear();
  }

  private cardKey(tok: string) {
    if (this.stateT < CARD_GUARD) return;
    const l = this.lesson!;
    if (tok === '<Esc>') {
      this.begin(l.plan);
      return;
    }
    if (tok !== '<CR>' && tok !== ' ') return;
    audio.sfx('dialogNext');
    l.cards.shift();
    if (l.cards.length) this.showCard();
    else {
      this.cardEl.classList.remove('show');
      // only now, with the demo really playing, can it assist the round (Esc skips it and keeps the critical)
      const demo = watchDemo(l.plan);
      if (demo) {
        this.layout(l.plan); // the demo shows the round's own buffer, so size the panel for it first
        this.promptEl.innerHTML = 'Watch the ghost. Your round is <b>untimed</b>: take your time.';
        this.playDemo(demo, () => this.begin(l.plan));
      } else this.begin(l.plan);
    }
  }

  /** Size the panel and name the file for a round's buffer (tall files get smaller text and a raised stage). */
  private layout(plan: RoundPlan) {
    const c = plan.ch;
    const rows = Math.max(c.text.split('\n').length, c.target?.split('\n').length ?? 0);
    const long = rows > BATTLE_ROWS;
    this.root.classList.remove('intro');
    this.root.classList.toggle('reach', c.kind === 'reach');
    this.root.classList.toggle('big', rows > 6);
    this.root.classList.toggle('long', long);
    this.long = long;
    this.goalFocus = c.target !== undefined ? (firstDiff(c.text.split('\n'), c.target.split('\n')) ?? 0) : 0;
    // every row the panes can show, until fitPanel finds the panel too tall for the window
    this.editor.rows = BATTLE_ROWS;
    this.editor.resetScroll();
    this.editor.setTitle(plan.file ?? (plan.phase ? this.encounter.boss!.file : plan.hydra ? 'hydra.txt' : c.kind === 'reach' ? 'weak-point.txt' : 'corrupted.txt'));
  }

  private begin(plan: RoundPlan) {
    this.lesson = null;
    this.cardEl.classList.remove('show');
    const rd = new Round(plan, this.b, this.pace());
    this.round = rd;
    this.escNoted = false;
    this.ghostShown = -1;
    this.recorded = false;
    this.showGoal(plan.ch);
    this.ghostEl.classList.remove('veiled', 'over');
    const c = plan.ch;
    this.layout(plan);
    this.root.classList.toggle('ghost', plan.timing === 'ghost');
    this.root.classList.toggle('untimed', plan.timing === 'untimed');
    // Easy's clock waits for the first key, and its bar says so while it waits
    this.root.classList.toggle('firstkey', plan.timing === 'clock' && this.b.clockOnFirstKey);
    this.promptEl.innerHTML = this.promptHtml(plan, rd);
    this.hintEl.innerHTML = '';
    this.hintEl.classList.remove('show', 'once');
    this.note('');
    if (plan.phase) this.syncBossHp();
    this.state = 'active';
    this.stateT = 0;
    this.renderClock();
    this.renderEditor();
    // a round that opened with a lesson card has been told all of it already
    this.firstTimeTip(c.kind, !plan.lesson.length);
    this.fitPanel();
    this.gate.goLive();
    this.flushQueue();
  }

  /**
   * Big text on a short window can make the panel climb into the fighters' ground: then it steps down to a
   * smaller unit (`tight`, see battle.css), so the prompt never meets the plates and the fighters keep room to
   * stand. Measured once the round's buffer is drawn, from the layout (not the panel's entrance animation).
   */
  private fitPanel() {
    const was = this.root.classList.contains('tight');
    const rows = this.editor.rows;
    this.root.classList.remove('tight');
    this.editor.rows = BATTLE_ROWS;
    const big = getSettings().textScale > 100;
    // the panes as they would be with every row they can show, before anything is measured
    if (big && rows !== BATTLE_ROWS) this.redraw();
    // a line wider than the panes steps down too: fewer lines need to scroll sideways (see EditorView)
    if (big && (this.climb() > 0 || this.tooWide())) this.root.classList.add('tight');
    // another size shows another number of columns: draw the panes again
    if (this.root.classList.contains('tight') !== was || (!big && rows !== BATTLE_ROWS)) this.redraw();
    // bigger text never makes a tall file's code smaller (battle.css): it shows fewer rows instead, and its panes scroll
    const tall = this.root.classList.contains('big');
    for (let i = 0; big && tall && i < BATTLE_ROWS && this.climb() > 0 && this.editor.rows > MIN_PANE_ROWS; i++) {
      const fewer = Math.max(1, Math.ceil(this.climb() / this.lineHeight()));
      this.editor.rows = Math.max(MIN_PANE_ROWS, this.shownRows() - fewer);
      this.redraw();
    }
  }

  private redraw() {
    if (this.demo) this.renderDemo();
    else this.renderEditor();
  }

  /** How far the panel's top climbs past where it should stay (PANEL_TOP_MIN of the window), in pixels: 0 or less when clear. */
  private climb(): number {
    return window.innerHeight * PANEL_TOP_MIN - this.panel.offsetTop;
  }

  /** One row of the buffer as drawn, in pixels. */
  private lineHeight(): number {
    const line = this.editor.el.querySelector<HTMLElement>('.ed-body .line');
    return line?.getBoundingClientRect().height || 20;
  }

  /** Rows the panes show now: their window, or fewer when neither the buffer nor the goal is that tall. */
  private shownRows(): number {
    const vim = this.demo?.vim ?? this.round?.vim;
    const target = this.demo ? this.demo.spec.target : this.round?.plan.ch.target;
    return Math.min(this.editor.rows, Math.max(vim?.lines.length ?? 1, target?.split('\n').length ?? 0));
  }

  /** The widest line of the buffer or goal on screen (the demo's, or the round's) does not fit the panes now. */
  private tooWide(): boolean {
    const texts = this.demo ? [this.demo.spec.text, this.demo.spec.target] : [this.round?.plan.ch.text, this.round?.plan.ch.target];
    const widest = Math.max(0, ...texts.flatMap((t) => (t ?? '').split('\n').map((l) => l.length)));
    return widest + 1 > this.editor.columns();
  }

  private promptHtml(plan: RoundPlan, rd: Round): string {
    const tag = (t: string, cls = '') => `<span class="lbl ${cls}">${t}</span>`;
    const budget = ` <span class="dim">Budget: ${rd.budget} keys.</span>`;
    let lead = '';
    let tail = '';
    const kind = ROUND_TAG[plan.type];
    if (plan.phase) lead = tag(`phase ${plan.phaseNo + 1}/${plan.phases}`);
    else if (plan.hydra) {
      lead = tag('hydra');
      tail = budget;
    } else if (plan.seal) lead = `${tag('sealed', 'err')}${keycaps([...plan.seal.keys], 'off')} `;
    else if (kind) {
      lead = tag(kind[0]);
      if (kind[1]) tail = budget;
    } else if (plan.timing === 'ghost') lead = tag('ghost duel');
    if (plan.phase && plan.timing === 'ghost') lead += tag('ghost race');
    // the Foreman's seal is a rule, not a set of keys: its keycaps stand for every key that would start typing
    if (plan.foreman) lead += `${tag(esc(FOREMAN_SEAL.name), 'err')}${keycaps([...FOREMAN_SEAL.keys], 'off')} `;
    if (plan.tally) lead = tag('tally') + lead;
    if (plan.ban) lead += `${tag(esc(plan.ban.name), 'err')}${keycaps([...plan.ban.keys], 'off')} `;
    if (plan.timing === 'untimed') tail += ` <span class="dim">Untimed.</span>`;
    return `${lead}${rich(plan.ch.prompt)}${tail}`;
  }

  /**
   * The very first edit and the very first chase each get one line of explanation, unless a lesson card has just
   * said it (`show` false): either way the tip counts as seen.
   */
  private firstTimeTip(kind: Challenge['kind'], show: boolean) {
    const key = `glyphwalker.tip.${kind}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, '1');
    } catch {
      return;
    }
    if (!show) return;
    this.hintEl.innerHTML = `<span class="lbl">how to fight</span>${rich(howToFight(kind, this.b))}`;
    this.hintEl.classList.add('show', 'once');
  }

  /* ---------- drawing the panel ---------- */

  /**
   * The goal pane beside the buffer. A target as short as the buffer's window shows whole. A taller one shows a window
   * as tall as the buffer's, kept in step with it (the same first line, numbered alike) while the first thing still
   * wrong is in the buffer's window; otherwise the lines around that, and in a long file without numbers: finding
   * them is the point.
   */
  private goalHtml(lines: readonly string[], target: string, need?: boolean[], track = false): string {
    // the goal shows the same columns as the buffer beside it, so a long line scrolls in both panes together
    const cols = this.editor.window;
    const all = target.split('\n');
    const rows = this.editor.rows;
    let view: StaticView = cols;
    if (all.length > rows) {
      this.goalFocus = firstDiff(lines, all) ?? this.goalFocus;
      const top = this.editor.firstRow;
      const inStep = this.goalFocus >= top && this.goalFocus < top + rows;
      // a goal about to fade first shows the changed rows its window never reached (numbered as out of step)
      if (track && this.goalPeek !== null) view = { rows, top: this.goalPeek, numbers: !this.long, ...cols };
      else view = { rows, ...(inStep ? { top } : { focus: this.goalFocus }), numbers: inStep || !this.long, ...cols };
    }
    if (track) {
      const [first, last] = staticWindow(all.length, view);
      this.goalSeen.fill(true, first, last);
    }
    return staticLines(target, need, view);
  }

  /**
   * The goal pane is up again, in step with the buffer: for a new round (`ch`: none of its goal seen yet, though a row
   * the buffer starts with as well needs no showing), or for the same round retried after a timeout (`ch` null: the
   * rows already seen stay seen).
   */
  private showGoal(ch: Challenge | null) {
    this.roundT = 0;
    this.goalPeek = null;
    if (ch) {
      const text = ch.text.split('\n');
      this.goalSeen = (ch.target?.split('\n') ?? []).map((l, i) => l === text[i]);
    }
    this.goalWrap.classList.remove('recall');
  }

  /**
   * Hardcore's goal fades `goalFadeSeconds` after it is shown, but only once every row it changes has been on screen:
   * a goal taller than the panes first shows the changed rows its window has not reached, for as long again. (A
   * trawl's one changed row is in its window from the start, so it fades as it always did.)
   */
  private fadeGoal() {
    const fade = this.b.goalFadeSeconds;
    if (fade === null || this.roundT < fade || this.goalWrap.classList.contains('recall')) return;
    const unseen = this.goalSeen.indexOf(false);
    if (unseen < 0) {
      this.goalWrap.classList.add('recall');
      return;
    }
    this.goalPeek = unseen;
    this.roundT = 0;
    this.renderEditor();
  }

  private renderEditor() {
    const rd = this.round;
    if (!rd) return;
    const c = rd.plan.ch;
    const p = rd.plan.phase;
    const goals = p?.kind === 'reach' ? p.points.filter((_, i) => !rd.struck.has(i)) : undefined;
    const need = this.editor.render(rd.vim, { target: this.b.showDiff ? c.target : undefined, goal: c.goal ?? null, goals });
    if (c.target !== undefined) this.goalBody.innerHTML = this.goalHtml(rd.vim.lines, c.target, need, true);
    // an open `:` command line shows in the editor's status line and is settled when it runs (`:hint` is free)
    const n = rd.settledKeys;
    this.footKeys.innerHTML = keycaps(rd.session.settledLog.slice(-22));
    const budget = rd.budget !== null ? ` · budget <b class="${n > rd.budget ? 'over' : ''}">${rd.budget}</b>${rd.heads ? ` · heads +${rd.heads}` : ''}` : '';
    this.footPar.innerHTML = `<b class="${n > rd.par ? 'over' : ''}">${n}</b> ${n === 1 ? 'key' : 'keys'} · par ${rd.par}${budget}`;
    this.fitFootKeys();
  }

  /**
   * The key strip clips on the right, so a row wider than the strip (large text, `Ctrl-V` keycaps) would hide the
   * newest keys: the oldest give way instead, until the row fits.
   */
  private fitFootKeys() {
    const strip = this.footKeys;
    while (strip.scrollWidth > strip.clientWidth && strip.querySelectorAll('kbd').length > 1) strip.querySelector('kbd')!.remove();
  }

  private renderClock() {
    const rd = this.round;
    if (!rd) return;
    if (rd.plan.timing === 'ghost') {
      if (!this.b.ghostDuring) {
        // the rival races unseen; its progress shows once the round is over
        if (this.ghostShown === -2) return;
        this.ghostShown = -2;
        this.ghostEl.classList.add('veiled');
        this.ghostEl.innerHTML = '<span class="lbl">ghost</span><span class="veil">racing unseen</span>';
        return;
      }
      const typed = rd.ghostTyped;
      if (typed === this.ghostShown) return;
      if (typed > this.ghostShown && this.ghostShown >= 0) audio.sfx('type', { volume: 0.35, pitch: 0.7 });
      this.ghostShown = typed;
      this.ghostEl.innerHTML = this.ghostPips(typed, keyLen(rd.ghostKeys), `${typed}/${keyLen(rd.ghostKeys)}`);
      return;
    }
    const f = rd.timed ? clamp(rd.timeLeft / rd.clockMax, 0, 1) : 1;
    this.timerFill.style.width = `${f * 100}%`;
    this.timerEl.classList.toggle('wait', rd.timed && !rd.running);
    const low = rd.running && rd.timeLeft < 3.2;
    this.timerEl.classList.toggle('low', low);
    if (low && Math.floor(rd.timeLeft) !== this.lastTick) {
      this.lastTick = Math.floor(rd.timeLeft);
      audio.sfx('timerTick');
    }
  }

  private ghostPips(typed: number, n: number, count: string): string {
    return `<span class="lbl">ghost</span><span class="pips">${'<i class="on"></i>'.repeat(typed)}${'<i></i>'.repeat(Math.max(0, n - typed))}</span><span class="count">${count}</span>`;
  }

  /** After a ghost race: where the rival was when it ended. */
  private revealGhost(rd: Round, won: boolean) {
    const n = keyLen(rd.ghostKeys);
    const typed = won ? rd.ghostTyped : n;
    this.ghostShown = typed;
    this.ghostEl.classList.remove('veiled');
    this.ghostEl.classList.add('over');
    this.ghostEl.innerHTML = this.ghostPips(typed, n, won ? `you won · ghost ${typed}/${n}` : `ghost ${n}/${n} first`);
  }

  private renderBars() {
    let html = '';
    for (let i = 0; i < this.cfg.maxHp / 2; i++) {
      const v = this.hp - i * 2;
      html += `<img src="${spriteUrl(v >= 2 ? 'heartFull' : v === 1 ? 'heartHalf' : 'heartEmpty', 4)}">`;
    }
    this.heartsEl.innerHTML = html;
    this.hpFill.style.width = `${(clamp(this.enemyHp, 0, this.enemyMax) / this.enemyMax) * 100}%`;
    this.hpText.textContent = `${Math.max(0, this.enemyHp)} / ${this.enemyMax}${this.roundsMode ? ' rounds' : ''}`;
  }

  private syncBossHp() {
    this.enemyHp = (this.round?.open ?? 0) + this.encounter.woundsAfter();
    this.renderBars();
  }

  private say(big: string, small = '') {
    this.announce.innerHTML = `<div class="big">${esc(big)}</div>${small ? `<div class="small">${esc(small)}</div>` : ''}`;
    this.announce.classList.remove('show', 'dire');
    void this.announce.offsetWidth;
    this.announce.classList.add('show');
  }

  /** A short line under the prompt: refusals, restarts, reminders. */
  private note(msg: string, cls = '') {
    this.noteEl.className = `b-note ${cls}`;
    this.noteEl.textContent = msg;
    this.noteTimer = msg ? 2.6 : 0;
  }

  private float(text: string, cls: string, side: 'enemy' | 'hero') {
    const f = el('div', `floater ${cls} ${side}`, esc(text));
    this.floaters.appendChild(f);
    setTimeout(() => f.remove(), 1200);
  }

  private burst(big: boolean, n = big ? 50 : 24) {
    const { w, h } = this.app.game;
    // Particles.burst itself keeps a quarter in calm mode
    this.particles.burst(w * 0.66, this.enemyMid || h * 0.27, n, big ? [P.yellow, P.white, P.orange, P.cyan] : [P.white, P.lgray], {
      speed: h * 0.5,
      life: 0.6,
      grav: h * 0.8,
      size: Math.max(3, h / 160),
      glow: big && !this.calm,
    });
  }

  /* ---------- hints and demos ---------- */

  private hint() {
    const out = this.round!.hint(this.hp);
    if (!out.ok) {
      audio.sfx('bell');
      this.note(out.msg, 'err');
      return;
    }
    if (out.step.cost > 0) this.hurtBy(out.step.cost);
    if (this.state !== 'active') return;
    this.showRung(out.step.rung, out.content);
    if (out.step.rung >= 4) this.playDemo(out.content.demo, () => this.resume());
  }

  private showRung(rung: number, h: HintContent) {
    // counted from the first rung the mode offers (Hard's single hint is the shape: "shape 1/1")
    const from = Math.min(this.b.hintFrom, rung);
    const of = Math.max(this.b.hintRungs, rung) - from + 1;
    const where = h.where ? ` <span class="where">${esc(h.where)}</span>` : '';
    let body: string;
    if (rung <= 1) body = `This one wants <b>${esc(h.family)}</b>.`;
    else if (rung === 2) body = `${keycaps(h.shape, 'hint shape')} <span class="dim">${esc(h.family + shapeLegend(h.shape))}</span>`;
    else body = `${keycaps(h.keys, 'hint')} <span class="dim">${rung >= 4 ? 'watch the ghost · ' : ''}no critical this round</span>`;
    const label = rung >= 4 ? 'ghost' : rung === ASSIST_RUNG ? 'keys' : rung === 2 ? 'shape' : 'hint';
    this.hintEl.innerHTML = `<span class="lbl">${label} ${rung - from + 1}/${of}</span>${body}${where}`;
    this.hintEl.classList.remove('once');
    this.hintEl.classList.add('show');
  }

  /** Types `spec.keys` into a scratch copy of a buffer, then hands control back through `then`. */
  private playDemo(spec: DemoSpec, then: () => void) {
    this.demo = { spec, vim: new Vim({ text: spec.text, cursor: spec.cursor, readonly: spec.readonly }), i: 0, t: -0.5, typed: [], then };
    this.state = 'demo';
    this.stateT = 0;
    this.root.classList.add('demo');
    this.root.classList.remove('intro');
    this.root.classList.toggle('reach', spec.target === undefined);
    this.renderDemo();
    this.fitPanel();
  }

  private stepDemo(dt: number) {
    const d = this.demo!;
    d.t += dt;
    while (d.t >= DEMO_STEP && d.i < d.spec.keys.length) {
      d.t -= DEMO_STEP;
      const k = d.spec.keys[d.i++];
      d.vim.feed(k);
      d.typed.push(k);
      audio.sfx('type', { volume: 0.5 });
      this.renderDemo();
    }
    if (d.i >= d.spec.keys.length && d.t > 0.9) this.endDemo();
  }

  private renderDemo() {
    const d = this.demo!;
    const need = this.editor.render(d.vim, { target: this.b.showDiff ? d.spec.target : undefined, goals: d.spec.goals });
    if (d.spec.target !== undefined) this.goalBody.innerHTML = this.goalHtml(d.vim.lines, d.spec.target, need);
    this.footKeys.innerHTML = `<span class="ghost-lbl">ghost</span>${keycaps(d.typed.slice(-22), 'hint')}`;
    this.footPar.textContent = `${d.typed.length} / ${d.spec.keys.length} keys`;
    this.fitFootKeys();
  }

  private endDemo() {
    const d = this.demo;
    if (!d) return;
    this.demo = null;
    this.root.classList.remove('demo');
    d.then();
  }

  /** Back to the live round after a demo. */
  private resume() {
    const rd = this.round!;
    this.root.classList.toggle('reach', rd.plan.ch.kind === 'reach');
    this.state = 'active';
    this.renderEditor();
    this.gate.goLive();
    this.flushQueue();
  }

  /* ---------- input ---------- */

  /** `repeat`: the game's own repeat of a held key (see KeyGate for where those may go). */
  key(tok: string, repeat = false) {
    // a held key repeats only into the live round that took its press: it never turns a card, ends a demo,
    // closes the result or waits in the queue
    if (repeat && this.state !== 'active') return;
    switch (this.state) {
      case 'result':
        if (this.stateT >= CARD_GUARD && (tok === '<CR>' || tok === ' ' || tok === '<Esc>')) this.finish();
        return;
      case 'card':
        this.cardKey(tok);
        return;
      case 'demo':
        // like a card, so a second press cannot skip the ghost before it has typed a key
        if (this.stateT >= CARD_GUARD) this.endDemo();
        return;
      case 'active':
        if (this.gate.admit(tok, repeat)) this.input(tok, repeat);
        return;
      case 'dying':
        return;
      default:
        // a pause: kept with the buffer on screen, and replayed only if that very buffer is live again
        this.gate.hold(tok, repeat, this.round?.session ?? null);
    }
  }

  /** Keys typed in the pause that just ended, if they were typed at the buffer now live (see KeyGate). */
  private flushQueue() {
    for (const t of this.gate.replay(this.round?.session ?? null)) this.key(t);
  }

  private input(tok: string, repeat = false) {
    const rd = this.round!;
    const ev = rd.key(tok);
    if (!ev.some((e) => e.t === 'bell' && e.msg)) this.keys++;
    // a held key that is refused or fails stops repeating: one press rings (and on Hardcore pays) once at most
    if (repeat && ev.some((e) => e.t === 'bell')) this.gate.stop();
    // draw the key before acting on it, so the winning key visibly lands (the cursor on the weak point, the
    // last fix in the buffer, the whole key log in the footer) before the round is judged
    this.renderEditor();
    for (const e of ev) {
      this.onEvent(e, repeat);
      if (this.state !== 'active') break;
    }
    // a restart, a hint or a head grown back changed the round: draw it again
    if (this.state === 'active' && ev.length) this.renderEditor();
  }

  /** `repeat`: the event came from a held key's repeat, whose bell costs no heart (its press may have paid). */
  private onEvent(e: RoundEvent, repeat = false) {
    switch (e.t) {
      case 'bell':
        if (e.msg) {
          audio.sfx('bell');
          this.note(e.msg, 'err');
          if (!this.calm) this.editor.pulse('shake');
        }
        if (this.b.bellHalfHearts > 0 && !repeat) this.hurtBy(this.b.bellHalfHearts);
        break;
      case 'ex':
        this.command(e.cmd);
        break;
      case 'head':
        audio.sfx('enemyAttack', { volume: 0.7 });
        this.note(`A head grows back on line ${e.row + 1}! Repeat the fix instead of retyping it.`, 'err');
        this.float('+1 head', 'heal', 'enemy');
        if (!this.calm) this.editor.pulse('shake');
        break;
      case 'wounds':
        this.onWounds(e.delta, e.scored);
        break;
      case 'strike':
        this.timeout('strike');
        break;
      case 'escape':
        if (!this.escNoted) this.note('That matches the goal. Press Esc to finish.');
        this.escNoted = true;
        break;
      case 'solved':
        this.solved();
        break;
    }
  }

  private command(ex: string) {
    if (ex === 'e!' || ex === 'e' || ex === 'restart') {
      const refused = this.round!.restart();
      if (refused) {
        audio.sfx('bell');
        this.note(refused, 'err');
      } else {
        this.note(this.b.restart === 'keep-count' ? 'Buffer restored. Keys already spent still count.' : 'Buffer restored.');
        if (this.round!.plan.phase) this.syncBossHp();
      }
    } else if (ex === 'hint' || ex === 'h' || ex === 'help') {
      this.hint();
      // asking for help before the first key never starts a clock that waits for it (Easy)
      if (this.state === 'active' || this.state === 'demo') this.round!.rearmWait();
    } else if (exIs(ex, 'quit', 1) || exIs(ex, 'qall', 2) || exIs(ex, 'quitall', 5)) {
      // ZQ arrives as `q!`
      this.flee();
    } else if (WRITES.some(([full, min]) => exIs(ex, full, min))) {
      // the "done" reflex (`:wq`, `:x`, and ZZ, which arrives as `x`) is not running away: it costs nothing
      this.note('Nothing to write: the round ends the moment the buffer matches. :q flees.');
    } else {
      this.note(`E492: Not an editor command: ${ex}`, 'err');
    }
  }

  private flee() {
    if (this.cfg.arena) {
      this.endRound(false);
      this.outcome = 'lose';
      this.endArena();
      return;
    }
    const f = fleeCheck(this.b, this.boss, this.hp);
    if (!f.ok) {
      const no = this.kind === 'klik' ? 'There is no fleeing the king!' : this.kind === 'overwriter' ? 'There is no page left to flee to!' : 'The warden blocks your way!';
      this.say(no, 'Wardens cannot be fled at this difficulty.');
      return;
    }
    this.endRound(false);
    this.hp = f.hp;
    this.outcome = 'flee';
    audio.sfx('menuBack');
    this.finish();
  }

  /* ---------- outcomes ---------- */

  /** A round (or one attempt at it) is over: tell the mastery records, once per attempt. */
  private endRound(solved: boolean) {
    const rd = this.round;
    if (!rd || this.recorded || (!solved && rd.done)) return;
    this.recorded = true;
    const c = rd.plan.ch;
    recordRound({
      source: this.cfg.source ?? (this.cfg.arena ? 'arena' : 'battle'),
      keys: [...rd.session.log],
      solution: c.solution,
      ...(c.best ? { best: c.best } : {}),
      ...(c.skills ? { skills: c.skills } : {}),
      solved,
      assisted: rd.assisted,
      ms: Math.round(rd.elapsed * 1000),
      ...(c.id ? { id: c.id } : {}),
    });
  }

  /** Wounds closed (delta < 0) or reopened. Only a wound closed for the first time this phase scores. */
  private onWounds(delta: number, scored: number) {
    this.addScore(40 * scored);
    if (delta < 0) {
      audio.sfx('hit');
      this.float(`-${-delta}`, '', 'enemy');
      if (!this.calm) this.enemyFlash = 1;
      this.burst(false, 14);
    } else if (delta > 0) {
      audio.sfx('enemyAttack', { volume: 0.6 });
      this.float(`+${delta}`, 'heal', 'enemy');
      this.note('A wound reopened.', 'err');
    }
    this.syncBossHp();
  }

  private addScore(points: number) {
    this.score += scorePoints(points, this.r.arena.scoreScale, this.cfg.mods);
  }

  private hurtBy(half: number) {
    if (half <= 0) {
      this.float('free', 'heal', 'hero');
      return;
    }
    this.hp -= half;
    audio.sfx('hurt');
    if (!this.calm) {
      this.heroFlash = 1;
      this.shake = 0.9;
      this.editor.pulse('hurt');
    }
    this.float(`-${hearts(half)}`, 'hurt', 'hero');
    this.renderBars();
    if (this.hp <= 0 && this.state === 'active') {
      this.endRound(false);
      this.round?.expire();
      this.state = 'hurt';
      this.stateT = 0;
      this.lunge = -1;
    }
  }

  /**
   * One line after each round: your keys, how far under par you came, a coach's tip, and the best known line
   * (shown as the rules allow). The line is called `best` only when it is shorter than par, and is shown after a
   * solve only when it beats what you typed: a longer line is never offered as the better way.
   */
  private recap(rd: Round, solved: boolean, tip: string | null = null) {
    const best = parseKeys(rd.ghostKeys);
    const reveal = solved ? ASSIST_RUNG : timeoutRung(this.b);
    const full = keycaps(best.slice(0, 36), 'best');
    const shown = reveal >= ASSIST_RUNG ? full : reveal === 2 ? keycaps(shapeOf(best), 'best') : '<span class="dim">revealed at the end</span>';
    const f = recapFacts({ solved, keys: rd.keys, par: rd.par, lineLen: best.length });
    // a line the round's seal or the fight's ban jams (a Gauntlet blot over a boss file) says so
    const jammed = f.line && rd.jammed(rd.ghostKeys) ? ' (uses jammed keys)' : '';
    const line = (keys: string) => {
      const bits = [solved ? `you: <b>${rd.keys}</b> keys` : 'missed'];
      if (f.beatBy) bits.push(`<span class="beat">you beat par by ${f.beatBy}</span>`);
      // the tip goes before the line, which may be long enough to be cut off
      if (tip) bits.push(`<span class="tip">coach: ${tipHtml(tip)}</span>`);
      if (f.line) bits.push(`${f.line}${jammed}: ${keys}`);
      if (rd.plan.timing === 'ghost') bits.push(solved ? `ghost at ${rd.ghostTyped}/${best.length}` : 'the ghost finished first');
      return bits.join(' · ');
    };
    this.recapEl.innerHTML = line(shown);
    // once the fight is over, the result card shows every line in full, whatever the rules hid during it
    this.recaps.push(line(full));
  }

  /** The defeat and Arena cards: the round that ended the fight, its answer in full (the fight is over). */
  private lastOne(): string {
    const rd = this.round;
    if (!rd) return '';
    const line = parseKeys(rd.ghostKeys);
    const label = `${line.length < rd.par ? 'best' : 'par line'}${rd.jammed(rd.ghostKeys) ? ', uses jammed keys' : ''}`;
    return `<p class="r-keys">The last one (${label}): ${keycaps(line.slice(0, 36), 'hint')}</p>`;
  }

  /**
   * The habit coach on a solved round ("jjjj: try 4j"), as the rules allow: shown now (after an over-par round,
   * or only for a big saving) or kept for the result card. Never after a restart, since the coach replays the
   * whole key log from the start, and never under a seal, whose keys a tip could suggest.
   */
  private coachTip(rd: Round): string | null {
    const when = this.b.coach;
    if (when === 'off' || rd.restarts > 0 || rd.plan.seal || rd.plan.ban || rd.plan.foreman) return null;
    const c = rd.plan.ch;
    let tip: Tip | null = null;
    try {
      tip = coach(rd.session.log, rd.parKeys, { text: c.text, cursor: c.cursor });
    } catch {
      return null;
    }
    if (!tip) return null;
    if (when === 'summary') {
      if (!this.bestTip || tip.saves > this.bestTip.saves) this.bestTip = tip;
      return null;
    }
    if (when === 'over-par' ? rd.keys <= rd.par : tip.saves < 2) return null;
    return tip.text;
  }

  private solved() {
    const rd = this.round!;
    const v = rd.verdict();
    const n = rd.keys;
    const phase = rd.plan.phase;
    this.endRound(true);
    if (rd.plan.timing === 'ghost') this.revealGhost(rd, true);
    this.state = 'hit';
    this.stateT = 0;
    this.lunge = 1;
    this.editor.pulse('ok');
    this.combo = v.crit ? this.combo + 1 : 0;
    if (v.crit) this.crits++;
    const timeFrac = rd.timed ? clamp(rd.timeLeft / rd.clockMax, 0, 1) : 0.5;
    // a round scores the HP it took (see scoreShare): a boon that stretches a fight does not multiply its score
    const share = phase ? 1 : scoreShare(v, this.cfg.mods, this.enemyHp, this.roundsMode);
    this.addScore(roundPoints(v.crit, timeFrac, this.combo, share));
    const dmg = phase ? 0 : solveDamage(v, this.cfg.mods, this.roundsMode);
    const regrow = v.regrow && !this.roundsMode;
    if (!phase) this.enemyHp = clamp(this.enemyHp - dmg, 0, this.enemyMax);
    const parLine = `${n} keys · par ${rd.par}`;
    const why = v.crit
      ? parLine
      : rd.assisted
        ? `${parLine} · assisted, so no critical`
        : regrow
          ? `${parLine} · past twice par, the bug regrows`
          : this.b.critClean && !rd.clean && n <= rd.par + this.b.critSlack
            ? `${parLine} · an undo, bell or reset spoils the critical`
            : `${parLine} · solve within par for a critical`;
    const big = phase ? (v.crit ? 'Flawless phase!' : 'Phase cleared!') : regrow ? 'Sloppy!' : v.crit ? (this.combo > 1 ? `${PERFECT} ×${this.combo}` : PERFECT) : 'Hit!';
    this.say(big, why);
    this.announce.classList.toggle('crit', v.crit);
    this.recap(rd, true, this.coachTip(rd));
    setTimeout(() => {
      audio.sfx(v.crit ? 'crit' : 'hit');
      if (!this.calm) {
        this.enemyFlash = 1;
        this.shake = v.crit ? 1 : 0.6;
      }
      if (!phase) this.float(dmg < 0 ? `+${-dmg}` : `-${dmg}`, v.crit ? 'crit' : dmg < 0 ? 'heal' : '', 'enemy');
      this.renderBars();
      this.burst(v.crit);
    }, 160);
  }

  private afterHit() {
    if (this.enemyHp <= 0) {
      this.die();
      return;
    }
    const rd = this.round;
    if (rd?.plan.phase && !this.encounter.exhausted) {
      this.state = 'phase';
      this.stateT = 0;
      this.root.classList.add('intro');
      audio.sfx('bossRoar');
      // a boss with words for its next phase says them under the phase's own title, and gives you time to read them
      const next = this.encounter.boss?.phases[rd.plan.phaseNo + 1]?.intro;
      this.hold = this.b.introSeconds + (next ? DIRE_SECONDS : 0);
      const count = `Phase ${rd.plan.phaseNo + 2} of ${rd.plan.phases}`;
      this.say(next ? `${count}: ${next.title}` : count, next?.line ?? 'New wounds tear open.');
      if (next) {
        this.announce.classList.add('dire');
        this.cry(0.8);
        if (!this.calm) {
          this.shake = 1;
          this.enemyFlash = 1;
        }
      }
      return;
    }
    this.deal();
  }

  private timeout(cause: 'clock' | 'ghost' | 'strike') {
    const rd = this.round!;
    this.endRound(false);
    if (rd.plan.timing === 'ghost') this.revealGhost(rd, false);
    rd.expire();
    this.state = 'hurt';
    this.stateT = 0;
    this.lunge = -1;
    this.combo = 0;
    const hit = hurtScale(timeoutDamage(this.b, this.boss, this.timeouts === 0), this.cfg.mods, this.owed);
    const dmg = hit.dmg;
    this.owed = hit.owed;
    this.timeouts++;
    audio.sfx('enemyAttack');
    this.cry(0.6);
    const big = cause === 'strike' ? 'Over budget!' : cause === 'ghost' ? 'The ghost was faster!' : 'Too slow!';
    // a gloss may leave the next one free too: then the card does not promise it hurts
    const next = hurtScale(timeoutDamage(this.b, this.boss, false), this.cfg.mods, this.owed).dmg;
    this.say(big, dmg === 0 ? `That one was free.${next > 0 ? ' The next one hurts.' : ''}` : '');
    this.announce.classList.remove('crit');
    setTimeout(() => this.hurtBy(dmg), 180);
  }

  private afterHurt() {
    if (this.hp <= 0) {
      this.outcome = 'lose';
      if (this.cfg.arena) this.endArena();
      else this.showResult();
      return;
    }
    const rd = this.round!;
    this.announce.classList.remove('show');
    if (!rd.plan.phase && this.b.timeoutNewChallenge) {
      this.recap(rd, false);
      this.deal();
      return;
    }
    const rung = rd.retry();
    this.recorded = false;
    // the same round again (a boss phase keeps its progress): its goal is shown again before it fades
    this.showGoal(null);
    this.ghostEl.classList.remove('over');
    const subject = rung ? rd.hintSubject() : null;
    if (subject) this.showRung(rung, subject);
    this.state = 'active';
    this.stateT = 0;
    this.renderClock();
    this.renderEditor();
    this.gate.goLive();
    this.flushQueue();
  }

  private die() {
    this.state = 'dying';
    this.stateT = 0;
    audio.sfx('enemyDie');
    const { w, h } = this.app.game;
    this.particles.burst(w * 0.66, this.enemyMid || h * 0.25, 90, [P.white, P.cyan, P.purple, P.lgray], { speed: h * 0.45, life: 1, grav: -h * 0.1, size: Math.max(3, h / 140), glow: !this.calm });
  }

  /* ---------- flow ---------- */

  update(dt: number) {
    this.time += dt;
    this.stateT += dt;
    this.shake = Math.max(0, this.shake - dt * 2.5);
    const raise = this.root.classList.contains('big') && this.state !== 'result' ? 1 : 0;
    this.lift += (raise - this.lift) * Math.min(1, dt * 6);
    this.heroFlash = Math.max(0, this.heroFlash - dt * 3);
    this.enemyFlash = Math.max(0, this.enemyFlash - dt * 3);
    this.particles.update(dt);
    if (this.noteTimer > 0) {
      this.noteTimer -= dt;
      if (this.noteTimer <= 0) this.noteEl.textContent = '';
    }

    switch (this.state) {
      case 'intro':
      case 'phase':
        if (this.stateT > this.hold) this.deal();
        break;
      case 'demo':
        this.stepDemo(dt);
        break;
      case 'active': {
        this.roundT += dt;
        this.fadeGoal();
        if (this.round!.tick(dt)) this.timeout(this.round!.plan.timing === 'ghost' ? 'ghost' : 'clock');
        else this.renderClock();
        break;
      }
      case 'hit':
        if (this.stateT > this.b.hitSeconds) this.afterHit();
        break;
      case 'hurt':
        if (this.stateT > HURT_SECONDS) this.afterHurt();
        break;
      case 'dying':
        if (this.stateT > DYING_SECONDS) {
          if (this.cfg.arena) this.nextWave();
          else {
            this.outcome = 'win';
            this.showResult();
          }
        }
        break;
      case 'card':
      case 'result':
        break;
    }
  }

  private nextWave() {
    this.wave++;
    this.addScore(200 + this.wave * 50);
    this.hp = Math.min(this.cfg.maxHp, this.hp + this.r.arena.healPerWave);
    const foe = arenaFoe(this.wave);
    this.setEnemy(foe.kind, foe.warden, foe.forgeLevel);
    this.renderBars();
    this.waveEl.textContent = `Wave ${this.wave + 1}`;
    if (this.r.arena.healPerWave > 0) audio.sfx('heal');
    this.say(`Wave ${this.wave + 1}: ${this.warden ? this.enemy.wardenName : this.enemy.name}`, this.enemy.taunt);
    this.root.classList.add('intro');
    this.state = 'intro';
    this.hold = this.b.introSeconds;
    this.stateT = 0;
    audio.music(this.music());
    this.cry();
  }

  private endArena() {
    this.outcome = 'lose';
    this.showResult();
  }

  private showResult() {
    this.state = 'result';
    this.stateT = 0;
    this.root.classList.add('done');
    const win = this.outcome === 'win';
    audio.music(null);
    audio.sfx(win ? 'victory' : 'defeat');
    let html: string;
    if (this.cfg.arena) {
      // bests are kept per mode: the one this run was played under
      const mode = this.r.difficulty;
      const best = loadArenaBest(mode);
      const isBest = recordArena(this.score, mode);
      const name = DIFFICULTY_INFO[mode].name;
      html = `<h2>Arena over</h2>
        <div class="r-stats"><div><b>${this.score}</b><span>score</span></div><div><b>${this.wave}</b><span>${this.wave === 1 ? 'bug' : 'bugs'} squashed</span></div><div><b>${this.crits}</b><span>${perfects(this.crits)}</span></div></div>
        <p>${isBest ? `A new personal best on ${name}!` : `Personal best on ${name}: ${best}`}</p>${this.lastOne()}`;
    } else if (win) {
      const heal = this.b.healOnWin;
      const rest = this.hp >= this.cfg.maxHp ? 'Not a scratch on you.' : heal > 0 ? `You catch your breath and recover ${hearts(heal)}.` : 'No rest at this difficulty: your wounds stay.';
      const won = this.kind === 'klik' ? 'The king is defeated!' : this.kind === 'overwriter' ? 'The Overwriter is unwritten!' : 'Bug squashed!';
      html = `<h2>${won}</h2>
        <div class="r-stats"><div><b>${this.crits}</b><span>${perfects(this.crits)}</span></div><div><b>${this.keys}</b><span>${this.keys === 1 ? 'key' : 'keys'}</span></div></div>
        <p>${rest}</p>`;
    } else {
      html = `<h2>Overwhelmed…</h2><p>The corruption was too quick this time. Every bug you face teaches you a faster way.</p>`;
      // the fight is over, so the round that ended it shows its answer in full, whatever the rules hid during it
      html += this.lastOne();
      if (this.cfg.lose) html += `<p class="r-wake">${esc(this.cfg.lose)}</p>`;
    }
    const recap = this.recaps.slice(-3).map((l) => `<div>${l}</div>`).join('');
    if (recap) html += `<div class="r-recap">${recap}</div>`;
    if (this.bestTip) html += `<div class="r-tip"><span class="lbl">coach</span>${tipHtml(this.bestTip.text)}</div>`;
    this.resultEl.innerHTML = `<div class="r-card ${win ? 'win' : 'lose'}">${html}<div class="card-foot"><kbd>⏎</kbd> continue</div></div>`;
    this.resultEl.classList.add('show');
  }

  private finish() {
    if (this.app.game.busy) return;
    this.cfg.onEnd({
      outcome: this.outcome,
      hp: this.hp,
      crits: this.crits,
      keys: this.keys,
      score: this.score,
      waves: this.wave,
      owed: this.owed,
      heal: this.outcome === 'win' ? this.b.healOnWin : 0,
    });
  }

  /* ---------- stage ---------- */

  /**
   * The fighters' ground line and sizes for this frame: fitStage over the plates' and the panel's boxes as laid
   * out now (CSS pixels scaled to the canvas), eased so a panel that grows or a note that appears never makes
   * the fighters jump.
   */
  private fitFighters(w: number, h: number, fighters: Fighter[]): StageFit {
    const prefer = h * (0.385 - 0.075 * this.lift);
    const sy = h / Math.max(1, window.innerHeight);
    const sx = w / Math.max(1, window.innerWidth);
    const box = (e: HTMLElement): Box => {
      const r = e.getBoundingClientRect();
      return { left: r.left * sx, right: r.right * sx, top: r.top * sy, bottom: r.bottom * sy };
    };
    const panel = this.panel.getBoundingClientRect();
    // not laid out yet (the scene is still being attached): the usual spot
    const panelTop = panel.height > 0 ? panel.top * sy : h;
    const target = fitStage(prefer, panelTop, [box(this.heroPlate), box(this.enemyPlate)], fighters, h * 0.012);
    const prev = this.stageFit;
    const a = prev ? clamp((this.time - this.stageAt) * 8, 0, 1) : 1;
    this.stageAt = this.time;
    const next: StageFit = prev ? { base: prev.base + (target.base - prev.base) * a, k: target.k.map((k, i) => (prev.k[i] ?? k) + (k - (prev.k[i] ?? k)) * a) } : target;
    this.stageFit = next;
    return next;
  }

  /** Bands of glitched sky, as if the backdrop were being overwritten line by line. */
  private drawStatic(ctx: CanvasRenderingContext2D, w: number, h: number, px: number) {
    const band = px * 3;
    const fade = clamp(1 - this.stateT / Math.max(0.5, this.hold), 0, 1);
    for (let y = 0; y < h * 0.55; y += band * 4) {
      const seed = Math.sin(y * 12.9898 + Math.floor(this.time * 12) * 78.233) * 43758.5453;
      const r = seed - Math.floor(seed);
      if (r > 0.45) continue;
      ctx.globalAlpha = (0.25 + r) * fade;
      ctx.fillStyle = r < 0.15 ? '#ff3c5a' : r < 0.3 ? '#e6e6ff' : '#2a1a40';
      ctx.fillRect(Math.round((r * 2 - 0.5) * w * 0.3), y, w, band);
    }
    ctx.globalAlpha = 1;
  }

  render(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const th = this.theme;
    ctx.imageSmoothingEnabled = false;
    const quake = this.calm ? 0 : this.shake;
    const sx = quake > 0 ? (Math.random() - 0.5) * quake * h * 0.03 : 0;
    const sy = quake > 0 ? (Math.random() - 0.5) * quake * h * 0.03 : 0;
    ctx.setTransform(1, 0, 0, 1, sx, sy);

    // sky: the Overwriter's darkens with every phase it loses
    const boss = this.enemy.music === 'boss';
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.5);
    const [top, low] = this.kind === 'overwriter' ? OVERWRITER_SKY[Math.min(OVERWRITER_SKY.length - 1, this.round?.plan.phaseNo ?? 0)] : boss ? ['#1a0f2a', '#6a1f3f'] : th.sky;
    sky.addColorStop(0, top);
    sky.addColorStop(1, low);
    ctx.fillStyle = sky;
    ctx.fillRect(-50, -50, w + 100, h + 100);
    const px = Math.max(2, Math.round(h / 240));
    if (boss || NIGHT_THEMES.has(th.id)) {
      for (const s of this.stars) {
        ctx.globalAlpha = 0.3 + 0.7 * Math.abs(Math.sin(this.time * (0.5 + s.s) + s.x * 20));
        ctx.fillStyle = '#fff';
        ctx.fillRect(Math.round(s.x * w), Math.round(s.y * h * 0.8), px, px);
      }
      ctx.globalAlpha = 1;
    }
    // the Overwriter's static: torn scanlines across the sky between its phases (never in calm mode)
    if (this.kind === 'overwriter' && !this.calm && (this.state === 'phase' || this.state === 'intro')) this.drawStatic(ctx, w, h, px);
    // where the fighters stand: their usual spot when it is free, else on the panel, shrunk clear of the plates
    const S = Math.max(3, Math.round(h / 150));
    const heroScale = S * 2;
    const eScale = S * (finalBoss(this.kind, this.warden) ? 3 : this.warden ? 2.8 : 2.5);
    const heroSp = sprite('heroSideA');
    const enemySp = sprite(this.kind);
    const hopMax = this.kind === 'wraith' ? S * 6 : S * (this.kind === 'golem' ? 1 : 2.5);
    const fit = this.fitFighters(w, h, [
      { x: w * 0.3, w: heroSp.width * heroScale, h: heroSp.height * heroScale, rise: S },
      { x: w * 0.66, w: enemySp.width * eScale, h: enemySp.height * eScale, rise: hopMax },
    ]);
    const baseY = fit.base;
    const kHero = fit.k[0];
    const kEnemy = fit.k[1];

    // parallax hills, drawn in chunky steps
    const horizon = baseY - h * 0.025;
    for (let layer = 0; layer < 2; layer++) {
      ctx.fillStyle = th.hills[layer];
      const step = px * 4;
      const speed = (layer + 1) * 6;
      for (let x = -step; x < w + step; x += step) {
        const wx = (x + this.time * speed * px) / (h * (0.5 - layer * 0.15));
        const y = horizon - h * (0.1 - layer * 0.06) - (Math.sin(wx * 2.1 + layer * 2) + Math.sin(wx * 4.7 + layer)) * h * (0.035 - layer * 0.012);
        ctx.fillRect(x, Math.round(y / px) * px, step + 1, h);
      }
    }
    // ground
    const ground = ctx.createLinearGradient(0, horizon, 0, h);
    ground.addColorStop(0, th.grass[2]);
    ground.addColorStop(0.08, th.grass[0]);
    ground.addColorStop(1, th.grass[1]);
    ctx.fillStyle = ground;
    ctx.fillRect(-50, horizon, w + 100, h);
    ctx.fillStyle = 'rgba(8,9,24,0.55)';
    ctx.fillRect(-50, baseY + h * 0.055, w + 100, h);

    // fighters
    const lungeT = this.state === 'hit' || this.state === 'hurt' ? Math.sin(clamp(this.stateT / 0.36, 0, 1) * Math.PI) : 0;
    const heroX = w * 0.3 + (this.lunge > 0 ? lungeT * w * 0.12 : 0) - (this.state === 'hurt' && this.stateT > 0.18 ? Math.sin(clamp((this.stateT - 0.18) / 0.3, 0, 1) * Math.PI) * w * 0.02 : 0);
    const enemyX = w * 0.66 - (this.lunge < 0 ? lungeT * w * 0.14 : 0);
    const bob = Math.round(Math.sin(this.time * 3) * 1.2) * S * kHero;

    const drawFighter = (name: string, cx: number, scale: number, flash: number, flashCol: string, lift: number, alpha = 1) => {
      const sp = sprite(name);
      const dw = sp.width * scale;
      const dh = sp.height * scale;
      ctx.fillStyle = 'rgba(8,9,24,0.35)';
      ctx.beginPath();
      ctx.ellipse(cx, baseY, dw * 0.38, dh * 0.07, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = alpha;
      ctx.drawImage(sp, Math.round(cx - dw / 2), Math.round(baseY - dh - lift), dw, dh);
      if (flash > 0 && !this.calm) {
        ctx.globalAlpha = flash * alpha;
        ctx.drawImage(sprite(name, { flat: flashCol }), Math.round(cx - dw / 2), Math.round(baseY - dh - lift), dw, dh);
      }
      ctx.globalAlpha = 1;
    };

    drawFighter('heroSideA', heroX, heroScale * kHero, this.heroFlash, P.red, bob > 0 ? S * kHero : 0);
    // the two final bosses (King Klik and The Archivist, the owl warden) loom largest; the fit keeps every
    // enemy whole on screen when a tall file raises the stage
    const eDrawn = eScale * kEnemy;
    const eH = enemySp.height * eDrawn;
    this.enemyMid = baseY - eH / 2;
    let eAlpha = 1;
    if (this.state === 'dying') eAlpha = clamp(1 - this.stateT / 0.7, 0, 1);
    if (this.state === 'result' && this.outcome === 'win') eAlpha = 0;
    if (this.state === 'intro') eAlpha = clamp(this.stateT / 0.4, 0, 1);
    const hop = (this.kind === 'wraith' ? (2 + Math.sin(this.time * 2.5)) * S * 2 : Math.abs(Math.sin(this.time * 3.5)) * S * (this.kind === 'golem' ? 1 : 2.5)) * kEnemy;
    if (eAlpha > 0) {
      // charging aura as the attack timer (or the ghost) runs down; a veiled ghost glows steadily
      const rd = this.round;
      if (this.state === 'active' && rd && rd.timed) {
        const ghost = rd.plan.timing === 'ghost';
        const danger = ghost ? (this.b.ghostDuring ? rd.ghostTyped / Math.max(1, keyLen(rd.ghostKeys)) : 0.3) : 1 - clamp(rd.timeLeft / rd.clockMax, 0, 1);
        const r = h * (0.08 + danger * 0.1) * kEnemy;
        const cy = baseY - h * 0.1 * kEnemy;
        const g = ctx.createRadialGradient(enemyX, cy, 0, enemyX, cy, r);
        g.addColorStop(0, `rgba(239,60,80,${0.15 + danger * 0.45})`);
        g.addColorStop(1, 'rgba(239,60,80,0)');
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = g;
        ctx.fillRect(enemyX - r, cy - r, r * 2, r * 2);
        ctx.globalCompositeOperation = 'source-over';
      }
      drawFighter(this.kind, enemyX, eDrawn, this.enemyFlash, '#ffffff', hop, eAlpha * (this.kind === 'wraith' ? 0.9 : 1));
    }

    // slash arc on a hit
    if (this.state === 'hit' && this.stateT > 0.12 && this.stateT < 0.42) {
      const t = (this.stateT - 0.12) / 0.3;
      ctx.strokeStyle = `rgba(255,255,255,${1 - t})`;
      ctx.lineWidth = S * 2 * (1 - t) + 1;
      ctx.beginPath();
      ctx.arc(enemyX, baseY - h * 0.09 * kEnemy, h * 0.09 * kEnemy * (0.6 + easeOut(t) * 0.6), -Math.PI * 0.9 + t, -Math.PI * 0.1 + t);
      ctx.stroke();
    }

    ctx.globalCompositeOperation = 'lighter';
    this.particles.draw(ctx, 0, 0, 1, true);
    ctx.globalCompositeOperation = 'source-over';
    this.particles.draw(ctx, 0, 0, 1, false);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
}
