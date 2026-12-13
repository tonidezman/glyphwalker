/**
 * The puzzle runner: a sequence of edit or reach puzzles with one attempt each. Keys count against par and
 * the clock runs from the moment the buffer appears. `:e!` resets the buffer but the keys keep counting, so
 * the first attempt is the only attempt. Used by the Daily Kata and the Gauntlet's puzzle nodes.
 */
import type { App } from '../../app';
import { audio } from '../../audio';
import { atCommandStart } from '../../battle/encounters';
import type { Scene } from '../../core/game';
import { el, esc } from '../../core/util';
import { recordRound } from '../../learn';
import { getSettings, rules } from '../../rules';
import { EditorView, staticLines } from '../../ui/editor';
import { EditSession } from '../../ui/session';
import { keycaps } from '../../ui/widgets';
import { parseKeys } from '../../vim';
import { Backdrop, type BackdropKind } from './backdrop';
import { refusal } from './deny';
import { fmtTime, isSolved, parOf, VERDICT_TEXT, verdictOf, type Puzzle, type PuzzleResult, type Verdict } from './puzzle';

export interface RunnerConfig {
  source: 'daily' | 'gauntlet';
  /** Shown above each puzzle, e.g. "Daily Kata #42". */
  heading: string;
  puzzles: readonly Puzzle[];
  /** One label per puzzle (warm-up, main, stretch). */
  labels?: readonly string[];
  /** The first puzzle to play (a kata resumed later the same day). */
  startAt?: number;
  /** A badge beside the title, e.g. the difficulty. */
  badge?: string;
  backdrop?: BackdropKind;
  /** Keys refused where they would start a command (a blot), and the name the refusal gives. */
  deny?: readonly string[];
  denyName?: string;
  /** Keys that cost nothing where they start a command (a gloss such as "the dot is free"). */
  freeKeys?: readonly string[];
  /**
   * Practice beside the record (a replay of puzzles whose solutions were already shown, the Daily's learner
   * trio): nothing is recorded, the skill ledger and the lifetime tally included.
   */
  practice?: boolean;
  /** A key budget: keys allowed over par before the puzzle is lost (a Gauntlet trial's policy). */
  over?: number;
  /** A rule the puzzles are played under, shown on the cards (a trial's policy). */
  rule?: { name: string; text: string };
  /** A puzzle's clock started: from here leaving it (or a reload) gives it up. */
  onBegin?(index: number, p: Puzzle): void;
  /** Each result as its puzzle ends, so a mode can keep it even if the player leaves later. */
  onResult?(index: number, r: PuzzleResult): void;
  /** The last puzzle ended; `results` are this visit's, in order. */
  onDone(results: PuzzleResult[]): void;
  /** The player left early (`:q!`, or `q` between puzzles); a puzzle already begun was given up first. */
  onQuit(results: PuzzleResult[]): void;
}

type View = 'ready' | 'play' | 'card';

/** Cards ignore keys this long, so typing ahead cannot dismiss them unread. */
const CARD_GUARD = 0.4;
const ARROWS = new Set(['<Left>', '<Right>', '<Up>', '<Down>']);
const SFX: Record<Verdict, 'medalAce' | 'medalGold' | 'medalBronze' | 'locked'> = {
  under: 'medalAce',
  par: 'medalGold',
  over: 'medalBronze',
  dnf: 'locked',
};

export class PuzzleRunner implements Scene {
  private root = el('div', 'golf kata');
  private backdrop: Backdrop;
  private view: View = 'ready';
  private viewT = 0;
  private i: number;
  private results: PuzzleResult[] = [];
  private session!: EditSession;
  private editor = new EditorView('buffer');
  private shownAt = 0;
  private shownSec = -1;
  /** Free keys typed in this puzzle (they are in the log but not in the count). */
  private free = 0;
  /** Which keys of the session's log were free, kept in step with it: a host command (`:hint`) leaves both. */
  private freeLog: boolean[] = [];
  /** A key held since before the puzzle began (the Enter that began it) repeats into it only after a fresh press. */
  private armed = false;
  private faded = false;
  private readonly deny: readonly string[];
  private readonly freeKeys: ReadonlySet<string>;

  constructor(
    private app: App,
    private cfg: RunnerConfig,
  ) {
    this.backdrop = new Backdrop(cfg.backdrop ?? 'dawn');
    this.i = Math.max(0, Math.min(cfg.startAt ?? 0, cfg.puzzles.length - 1));
    this.deny = cfg.deny ?? [];
    this.freeKeys = new Set(cfg.freeKeys ?? []);
  }

  enter() {
    this.app.game.ui.appendChild(this.root);
    audio.music('golf');
    this.root.classList.toggle('calm', getSettings().calm);
    this.ready();
  }

  exit() {
    this.root.remove();
  }

  private get puzzle(): Puzzle {
    return this.cfg.puzzles[this.i];
  }

  private label(i = this.i): string {
    return this.cfg.labels?.[i] ?? `puzzle ${i + 1}`;
  }

  private get counted(): number {
    return Math.max(0, this.session.keys - this.free);
  }

  private setView(v: View) {
    this.view = v;
    this.viewT = 0;
  }

  /* ---------- the ready card ---------- */

  private ready() {
    this.setView('ready');
    const p = this.puzzle;
    const n = this.cfg.puzzles.length;
    const what = p.kind === 'reach' ? 'Put the cursor on the marked cell.' : 'Turn the buffer into the target.';
    this.root.innerHTML = `
      <div class="r-card kata-ready">
        <div class="kicker">${esc(this.cfg.heading)}</div>
        <h2>${esc(cap(this.label()))}</h2>
        <div class="kr-meta"><span>${this.i + 1} of ${n}</span><span>par ${parOf(p)}</span>${this.cfg.badge ? `<span class="tee-badge">${esc(this.cfg.badge)}</span>` : ''}</div>
        <p>${what} ${this.cfg.practice ? 'This is practice: nothing is recorded.' : 'The clock starts when you press <kbd>⏎</kbd>, and only this attempt counts.'}</p>
        ${this.ruleNote()}${this.sealNote()}
        <div class="card-foot"><kbd>⏎</kbd> begin <span class="gap"></span> <kbd>q</kbd> not now</div>
      </div>`;
  }

  private get limit(): number | null {
    return this.cfg.over === undefined ? null : parOf(this.puzzle) + this.cfg.over;
  }

  private ruleNote(): string {
    const r = this.cfg.rule;
    return r ? `<div class="kr-rule"><span class="lbl">${esc(r.name)}</span>${esc(r.text)}</div>` : '';
  }

  private sealNote(): string {
    const notes: string[] = [];
    if (this.deny.length) notes.push(`<span class="lbl err">${esc(this.cfg.denyName ?? 'sealed')}</span>no ${keycaps([...this.deny])}`);
    if (this.freeKeys.size) notes.push(`<span class="lbl">free</span>${keycaps([...this.freeKeys])}`);
    return notes.length ? `<div class="kr-seals">${notes.join(' ')}</div>` : '';
  }

  /* ---------- playing ---------- */

  private begin() {
    const p = this.puzzle;
    this.session = new EditSession(p.text, p.cursor, p.kind === 'reach');
    this.free = 0;
    this.freeLog = [];
    this.armed = false;
    this.faded = false;
    this.shownAt = performance.now();
    this.shownSec = -1;
    this.setView('play');
    this.cfg.onBegin?.(this.i, p);
    const n = this.cfg.puzzles.length;
    const b = rules().battle;
    const reset = b.restart === 'sealed' ? '' : '<kbd>:e!</kbd> reset <span class="dim">(keys keep counting)</span> <span class="gap"></span> ';
    this.root.innerHTML = `
      <div class="golf-play kata-play${p.kind === 'reach' ? ' reach' : ''}">
        <div class="gp-head">
          <div class="hole-no">${esc(this.cfg.heading)} · ${esc(this.label())} <span>${this.i + 1} of ${n}</span></div>
          <h1>${esc(p.title)}</h1>
          <p>${esc(p.prompt)}</p>
          ${this.cfg.badge ? `<span class="tee-badge">${esc(this.cfg.badge)}</span>` : ''}${this.ruleNote()}${this.sealNote()}
        </div>
        <div class="gp-eds"></div>
        <div class="gp-stats">
          <div class="stat keys"><b>0</b><span>keys</span></div>
          <div class="stat"><b>${parOf(p)}</b><span>par</span></div>
          ${this.limit !== null ? `<div class="stat limit"><b>${this.limit}</b><span>limit</span></div>` : ''}
          <div class="stat time"><b>0:00</b><span>time</span></div>
          ${this.freeKeys.size ? '<div class="stat free"><b>0</b><span>free</span></div>' : ''}
          <div class="keylog"></div>
        </div>
        <div class="gp-hint"></div>
        <div class="gp-foot">${reset}<kbd>:skip</kbd> give up <span class="gap"></span> <kbd>:q</kbd> leave</div>
        <div class="gp-result"></div>
      </div>`;
    const eds = this.root.querySelector('.gp-eds')!;
    this.editor = new EditorView(p.kind === 'reach' ? 'buffer (read-only)' : 'buffer');
    eds.appendChild(this.editor.el);
    if (p.kind === 'edit') {
      eds.appendChild(el('div', 'editor goal', `<div class="ed-title"><span class="dots"><i></i><i></i><i></i></span><span class="name">target</span></div><div class="ed-body"></div>`));
    }
    audio.sfx('menuSelect');
    this.renderPlay();
  }

  private renderPlay() {
    const p = this.puzzle;
    const showDiff = rules().battle.showDiff;
    const v = this.session.vim;
    if (p.kind === 'reach') this.editor.render(v, { goal: p.goal });
    else {
      const need = this.editor.render(v, showDiff ? { target: p.target } : {});
      this.root.querySelector('.editor.goal .ed-body')!.innerHTML = staticLines(p.target ?? '', showDiff ? need : undefined, this.editor.window);
    }
    const keys = this.root.querySelector('.stat.keys b')!;
    const n = this.counted;
    keys.textContent = String(n);
    keys.className = n <= parOf(p) ? 'gold' : '';
    const free = this.root.querySelector('.stat.free b');
    if (free) free.textContent = String(this.free);
    this.root.querySelector('.keylog')!.innerHTML = keycaps(this.session.log.slice(-40));
  }

  private say(html: string) {
    const h = this.root.querySelector('.gp-hint');
    if (!h) return;
    h.innerHTML = html;
    h.classList.add('show');
  }

  /** Why a key is refused here, or null. */
  private whyRefused(tok: string): string | null {
    const v = this.session.vim;
    if (rules().battle.arrows === 'refused' && ARROWS.has(tok)) return 'Arrow keys are refused here. Use h j k l.';
    const name = this.cfg.denyName ?? 'Sealed';
    // what a fight's seal on the same keys refuses: the keys, their stand-ins (<Left> for h, gi for i), counts
    // after an operator, and command lines and macros that type them (:norm x for x)
    const why = refusal(this.deny, v, tok);
    if (why === 'key') return `${name}: ${this.deny.join(' ')} are refused here${this.deny.includes(tok) ? '' : ', and so is a key that does their job'}. Find another way.`;
    if (why === 'line') return `${name}: this command line would do what ${this.deny.join(' ')} do. Find another way.`;
    if (why === 'macro') return `${name}: that register would type ${this.deny.join(' ')} for you. Find another way.`;
    return null;
  }

  private playKey(tok: string) {
    const why = this.whyRefused(tok);
    if (why) {
      // a command line refused as it runs is handed back whole, its keys unpaid, as in a fight under the same seal
      if (refusal(this.deny, this.session.vim, tok) === 'line' && this.session.withdrawCmdline() > 0) {
        this.settleFree(false);
        this.renderPlay();
      }
      audio.sfx('bell');
      this.say(`<span class="lbl err">refused</span>${esc(why)}`);
      if (!getSettings().calm) this.editor.pulse('shake');
      return;
    }
    const free = this.freeKeys.has(tok) && atCommandStart(this.session.vim);
    const res = this.session.feed(tok);
    this.settleFree(free);
    // drawn before a host command runs, so the panes behind a result card show the final state
    this.renderPlay();
    if (res.ex !== null) this.command(res.ex);
    // the key that breaks a budget loses the puzzle, even if it would have solved it
    else if (this.limit !== null && this.counted > this.limit) this.finish(false, 'over budget');
    else if (isSolved(this.puzzle, this.session.vim)) this.finish(true);
  }

  /**
   * Note whether the key just fed was free. A host command such as `:hint` leaves the log with all its keys (the
   * session no longer counts them), and a free `:` that opened it goes with them, or it would come off twice.
   */
  private settleFree(free: boolean) {
    const n = this.session.log.length;
    if (n > this.freeLog.length) this.freeLog.push(free);
    else this.freeLog.length = n;
    this.free = this.freeLog.filter(Boolean).length;
  }

  private command(ex: string) {
    const cmd = ex.trim();
    if (cmd === 'e!' || cmd === 'e') {
      if (rules().battle.restart === 'sealed') {
        audio.sfx('locked');
        this.say('<span class="lbl err">sealed</span><kbd>:e!</kbd> is sealed at this difficulty. Undo is still allowed.');
        return;
      }
      this.session.restart(true);
      audio.sfx('menuBack');
      this.renderPlay();
      this.say('<span class="lbl">reset</span>The buffer is back as it was. Your keys keep counting.');
    } else if (cmd === 'skip' || cmd === 'giveup' || cmd === 'pass') this.finish(false);
    else if (['q!', 'qa!', 'quit!', 'cq'].includes(cmd)) this.quit();
    else if (['q', 'qa', 'quit', 'wq', 'x', 'close'].includes(cmd)) {
      this.say('<span class="lbl err">E37</span>No write since last change. <kbd>:q!</kbd> gives this one up and leaves; <kbd>:skip</kbd> gives it up and goes on.');
    } else if (cmd === 'hint' || cmd === 'h' || cmd === 'help') {
      this.say('<span class="lbl err">no hints</span>A kata is played from memory. The par solution is shown when you finish.');
    } else this.say(`<span class="lbl err">E492</span>Not an editor command: ${esc(cmd)}`);
  }

  private result(solved: boolean): PuzzleResult {
    const p = this.puzzle;
    return {
      id: p.id,
      solved,
      keys: this.counted,
      par: parOf(p),
      ms: Math.round(performance.now() - this.shownAt),
      log: [...this.session.log],
    };
  }

  /** The puzzle is over: solved, or given up (`why` names a loss that was not a choice, e.g. a broken budget). */
  private finish(solved: boolean, why?: string) {
    const p = this.puzzle;
    const r = this.result(solved);
    this.keep(r);
    const verdict = verdictOf(r);
    audio.sfx(solved ? 'golfDone' : 'menuBack');
    setTimeout(() => audio.sfx(SFX[verdict]), 300);
    if (solved && !getSettings().calm) this.editor.pulse('ok');
    this.setView('card');
    const last = this.i === this.cfg.puzzles.length - 1;
    const best = p.best && parseKeys(p.best).length < r.par ? `<div class="r-keys"><span class="lbl">shortest known</span>${keycaps(parseKeys(p.best), 'hint')}</div>` : '';
    const over = verdict === 'over' ? ` <small>+${r.keys - r.par}</small>` : '';
    const res = this.root.querySelector('.gp-result')!;
    res.innerHTML = `
      <div class="r-card kata-card ${verdict}">
        <div class="kicker">${esc(this.label())} · ${this.i + 1} of ${this.cfg.puzzles.length}</div>
        <h2>${why ? esc(cap(why)) : VERDICT_TEXT[verdict]}${over}</h2>
        <div class="r-stats">
          <div><b>${solved ? r.keys : '–'}</b><span>keys</span></div>
          <div><b>${r.par}</b><span>par</span></div>
          <div><b>${fmtTime(r.ms)}</b><span>time</span></div>
          ${this.free ? `<div><b>${this.free}</b><span>free</span></div>` : ''}
        </div>
        ${r.log.length ? `<div class="r-keys"><span class="lbl">you typed</span>${keycaps(r.log.slice(-48))}</div>` : ''}
        <div class="r-keys"><span class="lbl">par</span>${keycaps(parseKeys(p.solution), 'hint')}</div>
        ${best}
        <div class="card-foot"><kbd>⏎</kbd> ${last ? 'finish' : 'next'}${last ? '' : ' <span class="gap"></span> <kbd>q</kbd> stop here'}</div>
      </div>`;
    res.classList.add('show');
  }

  private keep(r: PuzzleResult) {
    const p = this.puzzle;
    this.results.push(r);
    // practice is not recorded: a replay of shown solutions would count every needed skill as failed (assisted)
    if (!this.cfg.practice) {
      recordRound({
        source: this.cfg.source,
        keys: r.log,
        solution: p.solution,
        ...(p.best ? { best: p.best } : {}),
        ...(p.skills ? { skills: p.skills } : {}),
        solved: r.solved,
        assisted: false,
        ms: r.ms,
        id: p.id,
      });
    }
    this.cfg.onResult?.(this.i, r);
  }

  /** `:q!` mid-puzzle: the puzzle is given up, then the runner hands back. */
  private quit() {
    if (this.app.game.busy) return;
    this.keep(this.result(false));
    audio.sfx('menuBack');
    this.cfg.onQuit(this.results);
  }

  private next() {
    if (this.app.game.busy) return;
    if (this.i >= this.cfg.puzzles.length - 1) {
      audio.sfx('menuSelect');
      this.cfg.onDone(this.results);
      return;
    }
    this.i++;
    audio.sfx('menuSelect');
    this.ready();
  }

  /* ---------- Scene ---------- */

  key(tok: string, repeat = false) {
    if (this.view === 'play') {
      if (!repeat) this.armed = true;
      else if (!this.armed) return;
      return this.playKey(tok);
    }
    if (repeat || this.viewT < CARD_GUARD) return;
    const go = tok === '<CR>' || tok === ' ';
    const leave = tok === 'q' || tok === '<Esc>';
    if (this.view === 'ready') {
      if (go) this.begin();
      else if (leave && !this.app.game.busy) {
        audio.sfx('menuBack');
        this.cfg.onQuit(this.results);
      }
    } else if (go || tok === 'n' || (leave && this.i === this.cfg.puzzles.length - 1)) this.next();
    else if (leave && !this.app.game.busy) {
      // between puzzles: the next one has not begun, so leaving costs nothing
      audio.sfx('menuBack');
      this.cfg.onQuit(this.results);
    }
  }

  update(dt: number) {
    this.backdrop.update(dt);
    this.viewT += dt;
    if (this.view !== 'play') return;
    const ms = performance.now() - this.shownAt;
    const sec = Math.floor(ms / 1000);
    if (sec !== this.shownSec) {
      this.shownSec = sec;
      const t = this.root.querySelector('.stat.time b');
      if (t) t.textContent = fmtTime(ms);
    }
    const fade = rules().battle.goalFadeSeconds;
    if (!this.faded && fade !== null && this.puzzle.kind === 'edit' && ms / 1000 >= fade) {
      this.faded = true;
      this.root.querySelector('.editor.goal')?.classList.add('faded');
    }
  }

  render(ctx: CanvasRenderingContext2D, w: number, h: number) {
    this.backdrop.draw(ctx, w, h, getSettings().calm);
  }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
