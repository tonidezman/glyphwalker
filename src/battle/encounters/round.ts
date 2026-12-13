/**
 * One round of a battle, without any DOM: the buffer, the clock (or the ghost), the refusals
 * (arrows, seals, key spam, the crab's tally, the owl's heist, the automaton's Foreman), bells, the hydra's heads,
 * the key budgets of echoes, macro trials and Act III's crafts, a boss file's wounds and the hint ladder.
 * The scene feeds it keys and time and animates the events it returns.
 */
import type { BattleRules } from '../../rules';
import { EditSession } from '../../ui/session';
import type { Vim } from '../../vim';
import { shortestKeys } from '../challenges';
import { firstOpen, isClosed, nearestPoint, openCount, woundStart, woundTotal } from './boss';
import { REACH_KEYS } from './encounter';
import { ASSIST_RUNG, hintContent, nextHint, timeoutRung, type HintContent, type HintStep } from './hints';
import { Foreman, FOREMAN_MESSAGE } from './act3/foreman';
import { bestKeys, clockSeconds, judge, keyLen, parKeys, readingGrace, strikeBudget, type Pace, type Verdict } from './judge';
import { Heist, HEIST_MESSAGE } from './heist';
import { avoids } from './keyshape';
import { atCommandStart, exAbbrev, inCommandMode, pressesSealed, runsLine, runsRefused, sameKey, sealMessage, sealRefuses, type KeyRule } from './seals';
import { Tally, tallyMessage } from './tally';
import type { RoundPlan } from './types';

export type RoundEvent =
  /** A failed command, or a refused key when `msg` says why. */
  | { t: 'bell'; msg: string | null }
  /** An ex command for the scene (`:hint`, `:e!`, `:q` ...). */
  | { t: 'ex'; cmd: string }
  /** Hydra: a fixed line grew back. */
  | { t: 'head'; row: number }
  /**
   * Boss file: the open wounds changed (delta < 0: some closed). `scored` counts wounds (or weak points) closed
   * for the first time this phase: one undone and closed again, by undo, redo or `:e!`, scores nothing more.
   */
  | { t: 'wounds'; open: number; delta: number; scored: number }
  /** Over the key budget (Hardcore's, an echo's, a macro trial's or a craft's): the bug strikes at once. */
  | { t: 'strike' }
  /** The buffer matches but Insert mode is still on. */
  | { t: 'escape' }
  | { t: 'solved' };

export type HintOutcome = { ok: false; msg: string } | { ok: true; step: HintStep; content: HintContent };

const ARROWS = new Set(['<Left>', '<Right>', '<Up>', '<Down>']);
/** A free key pressed more times than this in a row counts (BattleMods.freeKeys). */
const FREE_RUN = 2;
/** A par line that needs a jammed key: its clock is this much longer, and criticals allow this many keys more. */
const JAMMED_CLOCK = 1.25;
const JAMMED_SLACK = 2;

/**
 * Echoes and heists teach the dot and the registers: a `:` line that would do all of their work at once (`:s`, `:g`,
 * `:v`, `:normal`), typed or played from a macro, is refused there, as the Foreman refuses typing by hand.
 */
const EX_TOOLS: KeyRule = {
  refusesKey: () => false,
  refusesEx: (c) => exAbbrev(c.name, 'substitute', 1) || exAbbrev(c.name, 'global', 1) || exAbbrev(c.name, 'vglobal', 1) || exAbbrev(c.name, 'normal', 4),
};
const EX_TOOLS_MESSAGE: Partial<Record<RoundPlan['type'], string>> = {
  echo: 'The crickets drown out the command line: fix it once, then repeat it with the dot.',
  heist: 'The owl files every :s away: yank into a register and put from it.',
};
/** The single step a key takes, for the no-key-spam rule: h j k l, and the keys that take the same step (Space is l). */
const stepOf = (tok: string): string | undefined => {
  const k = sameKey(tok);
  return k === 'h' || k === 'j' || k === 'k' || k === 'l' ? k : undefined;
};

export class Round {
  /** The solution criticals are judged against, and its length. */
  readonly parKeys: string;
  readonly par: number;
  /** What a ghost rival types, and the "best" shown after the round. */
  readonly ghostKeys: string;
  /** The teaching solution's length: Hard's regrow and Hardcore's strike budget leave room for it. */
  readonly taught: number;
  /** The par line needs a key the round jams (a Gauntlet blot over a boss file): more clock, more slack. */
  readonly parJammed: boolean;
  readonly clockMax: number;
  /** Seconds a ghost rival takes per key: it finishes its line exactly as the clock runs out. */
  readonly ghostPerKey: number;
  /** Reading time before the clock runs: the mode's grace, and more for a long file where the rules give it. */
  readonly graceMax: number;
  /** Keys before a hydra's first head grows back, or before an echo or a macro trial strikes. */
  readonly budget: number | null;
  /** Seconds from the first key until now (or until the round was solved). */
  elapsed = 0;
  /** A key has been typed this round. */
  started = false;
  session: EditSession;
  timeLeft: number;
  graceLeft: number;
  /** The clock waits for the first key. */
  waiting: boolean;
  /** The clock ran out (or the bug struck); no keys until `retry()`. */
  expired = false;
  done = false;
  bells = 0;
  restarts = 0;
  assisted: boolean;
  /** Highest hint rung shown this round. */
  hintShown = 0;
  heads = 0;
  /** Boss file: wounds (or weak points) still open in this phase. */
  open: number;
  readonly struck = new Set<number>();
  /** Boss file: the wounds of this phase that have been closed at least once (each scores only once). */
  private readonly healed = new Set<number>();
  private nextHead: number | null;
  private strikeAt: number | null;
  /** An echo's or a macro trial's budget: past it the bug strikes once. */
  private limitAt: number | null;
  private repeatKey = '';
  private repeatRun = 0;
  private readonly tally: Tally | null;
  private readonly heist: Heist | null;
  private readonly foreman: Foreman | null;
  /** Keys that do not count toward par, and how many of them were typed. */
  private readonly free: ReadonlySet<string>;
  private freeTyped = 0;
  /** The free key typed last and how many times in a row: a third press in a row counts (mashing is not free). */
  private lastFree = '';
  private freeRun = 0;
  /** Keys the round jams: its seal's and the fight's ban. */
  private readonly sealed: readonly string[];
  /** The `:` command line now open was opened by a free key (a host command's refund then covers that key). */
  private cmdFree = false;

  constructor(
    readonly plan: RoundPlan,
    readonly rules: BattleRules,
    readonly pace: Pace,
  ) {
    const sealed = [...(plan.seal?.keys ?? []), ...(plan.ban?.keys ?? [])];
    this.sealed = sealed;
    this.parKeys = parKeys(plan.ch, rules, sealed);
    this.par = keyLen(this.parKeys);
    this.ghostKeys = bestKeys(plan.ch, sealed);
    this.taught = keyLen(plan.ch.solution);
    this.parJammed = this.jammed(this.parKeys);
    // a ghost race is timed like any round, by the line criticals are judged against: where that is the teaching
    // line (Easy, Medium) a shorter best line makes the ghost type slower, never the clock shorter
    const len = Math.max(this.par, keyLen(this.ghostKeys));
    this.clockMax = plan.timing === 'untimed' ? Infinity : clockSeconds(pace, len) * (this.parJammed ? JAMMED_CLOCK : 1);
    this.ghostPerKey = (this.clockMax - pace.base) / Math.max(1, keyLen(this.ghostKeys));
    this.budget = plan.hydra ? 2 * this.par : (plan.budget ?? null);
    this.limitAt = plan.hydra ? null : (plan.budget ?? null);
    this.tally = plan.tally ? new Tally() : null;
    this.heist = plan.heist ? new Heist() : null;
    this.foreman = plan.foreman ? new Foreman() : null;
    this.free = new Set(plan.free ?? []);
    this.session = this.newSession();
    this.timeLeft = this.clockMax;
    const rows = Math.max(plan.ch.text.split('\n').length, plan.ch.target?.split('\n').length ?? 0);
    this.graceMax = readingGrace(rules, rows);
    this.graceLeft = this.graceMax;
    this.waiting = rules.clockOnFirstKey;
    this.assisted = plan.shown;
    this.open = plan.phase ? woundTotal(plan.phase) : 0;
    this.nextHead = plan.hydra ? this.budget : null;
    this.strikeAt = this.strikeBudget();
  }

  /** Does `keys`, typed into this round's buffer, need a key the round jams (its seal or the fight's ban)? */
  jammed(keys: string): boolean {
    const c = this.plan.ch;
    return this.sealed.length > 0 && (!avoids(keys, this.sealed) || pressesSealed(c, keys, this.sealed));
  }

  /** Hardcore's strike budget, from the longer of par and the teaching line (null: no budget). */
  private strikeBudget(): number | null {
    return strikeBudget(Math.max(this.par, this.taught), this.rules);
  }

  private newSession() {
    const c = this.plan.ch;
    // a reflexive Esc in Normal mode does nothing in Vim, and costs nothing against par or a budget
    return new EditSession(c.text, c.cursor, c.kind === 'reach', { freeEsc: true });
  }

  get vim(): Vim {
    return this.session.vim;
  }

  /** Keys that count: everything typed except free keys (BattleMods.freeKeys) and free host commands. */
  get keys(): number {
    return this.session.keys - this.freeTyped;
  }

  /** `keys` without a `:` command line still open: it is settled when it runs (a host command is free). */
  get settledKeys(): number {
    const open = this.session.cmdKeys;
    return this.keys - (open > 0 && this.cmdFree ? open - 1 : open);
  }

  get clean(): boolean {
    return this.bells === 0 && this.restarts === 0 && this.session.undos === 0;
  }

  get timed(): boolean {
    return this.plan.timing !== 'untimed';
  }

  /** The clock is ticking (not reading time, not waiting for the first key). */
  get running(): boolean {
    return this.timed && !this.done && !this.expired && this.graceLeft <= 0 && !this.waiting;
  }

  /** Keys the ghost rival has typed so far. */
  get ghostTyped(): number {
    if (this.plan.timing !== 'ghost') return 0;
    const t = this.clockMax - this.timeLeft - this.pace.base;
    return Math.max(0, Math.min(keyLen(this.ghostKeys), Math.floor(t / this.ghostPerKey + 1e-9)));
  }

  /** Advance the clock. True when it has just run out. */
  tick(dt: number): boolean {
    if (this.started && !this.done && !this.expired) this.elapsed += dt;
    if (!this.timed || this.done || this.expired) return false;
    if (this.graceLeft > 0) {
      this.graceLeft -= dt;
      return false;
    }
    if (this.waiting) return false;
    this.timeLeft -= dt;
    if (this.timeLeft > 0) return false;
    this.timeLeft = 0;
    this.expired = true;
    return true;
  }

  key(tok: string): RoundEvent[] {
    if (this.done || this.expired) return [];
    this.waiting = false;
    this.started = true;
    const ev: RoundEvent[] = [];
    const why = this.refusal(tok);
    if (why) {
      // a `:` line refused as it runs (an echo's `:s`, a heist's `:put`, a seal's `:undo`) is handed back whole: it
      // closes, as a failing command line does in Vim, and the keys typed on it cost nothing (the bell still rings,
      // as for any refused key, and the message says what the round wants instead)
      if (runsLine(this.vim, tok)) this.withdrawLine();
      this.ring(ev, why);
      return ev;
    }
    this.trackRepeat(tok);
    const free = this.isFree(tok);
    if (free) this.freeTyped++;
    // a macro that changes the buffer and then stops at an error (`100@q` running off the end) is how Vim
    // macros end, not a failed command
    const macro = this.vim.mode === 'normal' && /^\d*@$/.test(this.vim.pending);
    const before = this.vim.mode;
    const tallied = this.tallyKey(tok);
    const res = this.session.feed(tok);
    // the session hands a host command back whole, the `:` that opened it included: that key is not free twice
    if (this.session.refunded > 0 && this.cmdFree) this.freeTyped--;
    if (this.vim.mode !== 'cmdline') this.cmdFree = false;
    else if (before !== 'cmdline') this.cmdFree = free;
    this.tally?.after(this.vim, tallied);
    this.heist?.after(this.vim, tok);
    if (res.bell && !(macro && res.changed)) this.ring(ev, null);
    if (res.ex !== null) ev.push({ t: 'ex', cmd: res.ex });
    this.afterKey(ev, before === 'cmdline' && this.vim.mode !== 'cmdline' && tok !== '<Esc>' && tok !== '<C-c>');
    return ev;
  }

  /** Close the `:` line now open without running it; none of its keys count, a free key that opened it included. */
  private withdrawLine() {
    this.session.withdrawCmdline();
    if (this.cmdFree) this.freeTyped--;
    this.cmdFree = false;
    // the rules that follow keys see the line close, as they would see a Ctrl-C typed there
    this.tally?.after(this.vim, '<C-c>');
    this.heist?.after(this.vim, '<C-c>');
  }

  private refusal(tok: string): string | null {
    const r = this.rules;
    if (r.arrows === 'refused' && ARROWS.has(tok)) return 'Arrow keys are refused here. Use h j k l.';
    if (this.plan.seal && sealRefuses(this.plan.seal, this.vim, tok)) return sealMessage(this.plan.seal);
    if (this.plan.ban && sealRefuses(this.plan.ban, this.vim, tok)) return sealMessage(this.plan.ban);
    if (this.heist?.refuses(this.vim, tok)) return HEIST_MESSAGE;
    if (this.foreman?.refuses(this.vim, tok)) return FOREMAN_MESSAGE;
    const exTools = EX_TOOLS_MESSAGE[this.plan.type];
    if (exTools && runsRefused(() => EX_TOOLS, this.vim, tok)) return exTools;
    const tallied = this.tally?.refuses(this.vim, this.tallyKey(tok));
    if (tallied) return tallyMessage(tallied);
    const step = stepOf(tok);
    if (r.repeatLimit > 0 && step && this.bare() && step === this.repeatKey && this.repeatRun >= r.repeatLimit) {
      return `No key spam: ${step} ${r.repeatLimit + 1} times in a row is refused. Use a count or a bigger motion.`;
    }
    return null;
  }

  /**
   * Is `tok` free (BattleMods.freeKeys)? Only where it starts a command, only as the job it is freed for (Visual
   * `u` and `U` change case, they do not undo), and not a third time in a row: `ww` is free, the third `w` counts.
   */
  private isFree(tok: string): boolean {
    const v = this.vim;
    const eligible = this.free.has(tok) && atCommandStart(v) && !((tok === 'u' || tok === 'U') && v.mode !== 'normal');
    this.freeRun = eligible && tok === this.lastFree ? this.freeRun + 1 : eligible ? 1 : 0;
    this.lastFree = eligible ? tok : '';
    return eligible && this.freeRun <= FREE_RUN;
  }

  /** The Tally Crab counts a key that does another's job as that key (`l`, Space, `l` is the same step thrice). */
  private tallyKey(tok: string): string {
    return atCommandStart(this.vim) ? sameKey(tok) : tok;
  }

  /** At the start of a command, with nothing pending (not even a count). */
  private bare(): boolean {
    return inCommandMode(this.vim) && this.vim.pending === '';
  }

  private trackRepeat(tok: string) {
    const step = stepOf(tok);
    if (step && this.bare()) {
      this.repeatRun = step === this.repeatKey ? this.repeatRun + 1 : 1;
      this.repeatKey = step;
    } else {
      this.repeatKey = '';
      this.repeatRun = 0;
    }
  }

  private ring(ev: RoundEvent[], msg: string | null) {
    this.bells++;
    if (this.timed) this.timeLeft -= this.rules.bellClock;
    ev.push({ t: 'bell', msg });
  }

  /** `ran`: this key ran a command line (it is judged against the budget now, as if each of its keys had been). */
  private afterKey(ev: RoundEvent[], ran = false) {
    const v = this.vim;
    const settled = v.mode === 'normal' && v.pending === '';
    const p = this.plan.phase;
    if (p && settled) {
      let open = this.open;
      let scored = 0;
      if (p.kind === 'edit') {
        open = 0;
        p.wounds.forEach((w, k) => {
          if (!isClosed(v.lines, w)) open++;
          else if (!this.healed.has(k)) {
            this.healed.add(k);
            scored++;
          }
        });
      } else {
        const i = p.points.findIndex((q, k) => !this.struck.has(k) && q.row === v.cursor.row && q.col === v.cursor.col);
        if (i >= 0) {
          this.struck.add(i);
          scored++;
        }
        open = p.points.length - this.struck.size;
      }
      if (open !== this.open || scored > 0) ev.push({ t: 'wounds', open, delta: open - this.open, scored });
      this.open = open;
    }
    // a command line's keys are judged when it runs, as each Normal-mode key is when typed: one that went past the
    // budget before its Enter strikes even if it solves the round, so a budget cannot be dodged by cramming the fix
    // into one long ex line (the Enter itself may be the one key over, as the last key of a Normal-mode fix may)
    if (ran && this.overBudget(1)) {
      this.strike(ev);
      return;
    }
    if (this.isSolved()) {
      this.done = true;
      ev.push({ t: 'solved' });
      return;
    }
    // a head may grow mid-insert (it never touches the cursor's row), but not mid-command or mid-selection
    if (this.plan.hydra && this.nextHead !== null && this.keys > this.nextHead && (settled || v.mode === 'insert')) {
      this.nextHead += this.par;
      const row = this.growHead();
      if (row !== null) ev.push({ t: 'head', row });
    }
    // a command line is judged when it runs: `:hint` turns out free, `:s/…` does not
    if (v.mode !== 'cmdline' && this.overBudget(0)) this.strike(ev);
    if (this.plan.ch.kind === 'edit' && v.mode !== 'normal' && v.getText() === this.plan.ch.target) ev.push({ t: 'escape' });
  }

  /** More than `slack` keys past Hardcore's strike budget or the round's own (an echo's, a trial's, a craft's). */
  private overBudget(slack: number): boolean {
    return (this.strikeAt !== null && this.keys - slack > this.strikeAt) || (this.limitAt !== null && this.keys - slack > this.limitAt);
  }

  /** The bug strikes: Hardcore's budget starts again from here, a round's own budget is spent. */
  private strike(ev: RoundEvent[]) {
    if (this.strikeAt !== null && this.keys > this.strikeAt) this.strikeAt = this.keys + (this.strikeBudget() ?? 0);
    else this.limitAt = null;
    ev.push({ t: 'strike' });
  }

  /** The hydra re-corrupts the fixed line farthest from the cursor. */
  private growHead(): number | null {
    const h = this.plan.hydra!;
    const lines = this.vim.lines;
    const target = h.target.split('\n');
    if (lines.length !== target.length) return null;
    const cur = this.vim.cursor.row;
    let pick: number | null = null;
    for (let r = 0; r < lines.length; r++) {
      if (r === cur || lines[r] !== target[r]) continue;
      if (pick === null || Math.abs(r - cur) > Math.abs(pick - cur)) pick = r;
    }
    if (pick === null) return null;
    // behind the player's back: registers, marks, the dot and the undo history are kept
    this.vim.setLine(pick, h.text.split('\n')[pick]);
    this.heads++;
    return pick;
  }

  isSolved(): boolean {
    const p = this.plan.phase;
    if (p?.kind === 'reach') return this.struck.size === p.points.length;
    const v = this.vim;
    if (v.mode !== 'normal') return false;
    const c = this.plan.ch;
    return c.kind === 'edit' ? v.getText() === c.target : v.cursor.row === c.goal!.row && v.cursor.col === c.goal!.col;
  }

  verdict(): Verdict {
    // a par line the round's own seal or ban makes untypable is judged with a little more room
    const r = this.parJammed ? { ...this.rules, critSlack: this.rules.critSlack + JAMMED_SLACK } : this.rules;
    return judge({ keys: this.keys, par: this.par, taught: this.taught, assisted: this.assisted, clean: this.clean }, r);
  }

  /**
   * A free host command (`:hint`) ran before any key that counts: where the clock waits for the first key (Easy),
   * it waits again, and full, since only the command line's own keys started it and they cost nothing.
   */
  rearmWait() {
    if (!this.rules.clockOnFirstKey || this.settledKeys > 0 || this.done || this.expired) return;
    this.waiting = true;
    this.timeLeft = this.clockMax;
  }

  /** `:e!` by the rules: a free reset, a reset that keeps the keys spent, or refused (the message says so). */
  restart(): string | null {
    const policy = this.rules.restart;
    if (policy === 'sealed') return ':e! is sealed at this difficulty. Undo is still allowed.';
    this.session.restart(policy === 'keep-count');
    this.cmdFree = false;
    this.restarts++;
    this.repeatKey = '';
    this.repeatRun = 0;
    this.lastFree = '';
    this.freeRun = 0;
    this.tally?.reset();
    if (policy === 'free') {
      // a fresh start: the heads grown back went with the buffer they grew in
      this.heads = 0;
      this.nextHead = this.plan.hydra ? this.budget : null;
      this.strikeAt = this.strikeBudget();
      this.limitAt = this.plan.hydra ? null : (this.plan.budget ?? null);
      this.freeTyped = 0;
    }
    if (this.plan.phase?.kind === 'edit') this.open = openCount(this.vim.lines, this.plan.phase);
    return null;
  }

  /** The bug struck: no more keys until `retry()`. */
  expire() {
    this.expired = true;
  }

  /**
   * After a timeout, the same round again: a fresh buffer and count (a boss file keeps its progress and
   * only refills the clock). Returns the hint rung the rules reveal (0: none).
   */
  retry(): number {
    if (!this.plan.phase) {
      this.session = this.newSession();
      this.heads = 0;
      this.nextHead = this.plan.hydra ? this.budget : null;
      this.bells = 0;
      this.restarts = 0;
      this.strikeAt = this.strikeBudget();
      this.limitAt = this.plan.hydra ? null : (this.plan.budget ?? null);
      this.freeTyped = 0;
      this.cmdFree = false;
    }
    this.tally?.reset();
    this.timeLeft = this.clockMax;
    this.graceLeft = this.graceMax;
    this.waiting = this.rules.clockOnFirstKey;
    this.expired = false;
    this.repeatKey = '';
    this.repeatRun = 0;
    this.lastFree = '';
    this.freeRun = 0;
    const rung = timeoutRung(this.rules);
    this.hintShown = Math.max(this.hintShown, rung);
    if (rung >= ASSIST_RUNG) this.assisted = true;
    return rung;
  }

  /** Climb the hint ladder. The caller charges `step.cost` half-hearts. */
  hint(hp: number): HintOutcome {
    const step = nextHint(this.hintShown, this.rules);
    if (!step) return { ok: false, msg: 'Hints are sealed at this difficulty.' };
    if (!step.repeat && step.cost > 0 && hp <= step.cost) return { ok: false, msg: 'Too hurt to pay for another hint.' };
    const content = this.hintSubject();
    if (!content) return { ok: false, msg: 'Nothing left to hint at.' };
    if (!step.repeat) this.hintShown = step.rung;
    if (step.rung >= ASSIST_RUNG) this.assisted = true;
    return { ok: true, step, content };
  }

  /** What a hint is about now: the round's solution, or the next wound of a boss file. */
  hintSubject(): HintContent | null {
    const p = this.plan.phase;
    if (p?.kind === 'edit') {
      const w = firstOpen(this.vim.lines, p);
      if (!w) return null;
      return hintContent(w.wound.fix, { text: p.text, cursor: woundStart(p, w.wound), readonly: false, target: p.target }, `${w.wound.name}, line ${w.row + 1}, from its first column`);
    }
    if (p?.kind === 'reach') {
      const i = nearestPoint(p.points, this.struck, this.vim.cursor);
      if (i === null) return null;
      const from = this.vim.cursor;
      const keys = shortestKeys(p.text, from, p.points[i], REACH_KEYS, 9) ?? p.solution;
      return hintContent(keys, { text: p.text, cursor: from, readonly: true, goals: [p.points[i]] }, `the weak point on line ${p.points[i].row + 1}`);
    }
    // the line criticals are judged against: the teaching solution, or on Hard the best known one
    const c = this.plan.ch;
    return hintContent(this.parKeys, { text: c.text, cursor: c.cursor, readonly: c.kind === 'reach', target: c.target, goals: c.goal ? [c.goal] : undefined });
  }
}
