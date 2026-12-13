/**
 * Practice: the skill tree, and runs of rounds from it: Drills of one chosen skill, a four-minute Review of
 * what is due, a Speed kata (five timed reps of a transferred skill) and the expert Placement trial. The
 * scene plays the rounds; what comes next and how a round is judged belong to the run (runs.ts).
 */
import { announceAchievements, checkAchievements } from '../../achievements';
import type { App } from '../../app';
import { audio } from '../../audio';
import type { Scene } from '../../core/game';
import { el, esc } from '../../core/util';
import { recordRound } from '../../learn';
import { coachTip } from '../../learn/coach';
import { primedVim } from '../../learn/drills';
import { KATA_STAGE, loadKatas } from '../../learn/kata';
import { isClean, loadLedger, type Change } from '../../learn/ledger';
import { skillsOf } from '../../learn/parse';
import { dueFrom } from '../../learn/schedule';
import { beltOf, skillById, SKILLS } from '../../learn/skills';
import { getSettings, rules } from '../../rules';
import { EditorView, staticLines } from '../../ui/editor';
import { EditSession } from '../../ui/session';
import { keycaps, tipHtml } from '../../ui/widgets';
import { parseKeys } from '../../vim';
import { placementIntroHtml, summaryHtml } from './cards';
import { drillable, itemFor, reviewSession, type Item } from './deck';
import { DrillRun, KataRun, PlacementRun, REVIEW_SECONDS, ReviewRun, type Outcome, type Run } from './runs';
import { keysHtml, shortKeysHtml, stageTag, treeHtml } from './tree';

// shared with the battle and golf cards; re-exported for the Practice tests
export { REVIEW_SECONDS, tipHtml };

const GAP = '<span class="gap"></span>';
const GLYPHS = 'hjklwbe0$fFtT;,%{}ciwdapq@"/n*.xuGgv';
/** How often a live kicker (a kata's or a placement's running time) is redrawn, in seconds. */
const LIVE_EVERY = 0.1;
/**
 * A round's result and a run's summary ignore keys this long after they appear, as the puzzle runner's cards do,
 * so a habitual second Esc or a key typed ahead cannot skip them unread.
 */
const CARD_GUARD = 0.4;

export class PracticeScene implements Scene {
  private root = el('div', 'practice');
  private view: 'tree' | 'intro' | 'round' | 'summary' = 'tree';
  /** Selected skill in the tree (index into SKILLS). */
  private sel: number;
  private note = '';
  private pendingG = false;

  private run: Run | null = null;
  private seed: number;
  private changes: Change[] = [];

  private item: Item | null = null;
  private session: EditSession | null = null;
  private editor = new EditorView('buffer');
  private hints = 0;
  private restarts = 0;
  private assisted = false;
  /** When the round appeared, when its first key was typed, and how long it took once over (ms). */
  private shownAt = 0;
  private startedAt: number | null = null;
  private endedMs = 0;
  private finished = false;
  private sinceLive = 0;
  /** A key held since before the round was dealt (the Enter that dealt it) repeats into it only after a fresh press. */
  private armed = false;
  /** When the round's result or the run's summary went up (scene time, seconds). */
  private shownT = 0;

  private time = 0;
  private glyphs: { x: number; y: number; s: number; ch: string }[] = [];

  constructor(private app: App) {
    const led = loadLedger();
    const due = dueFrom(led, Date.now(), 1)[0];
    const fresh = SKILLS.findIndex((s) => (led.skills[s.id]?.stage ?? 0) === 0);
    this.sel = Math.max(0, due ? SKILLS.findIndex((s) => s.id === due) : fresh);
    this.seed = Math.floor(Date.now() / 1000) % 100_000;
    for (let i = 0; i < 70; i++) this.glyphs.push({ x: Math.random(), y: Math.random(), s: Math.random(), ch: GLYPHS[Math.floor(Math.random() * GLYPHS.length)] });
  }

  enter() {
    this.app.game.ui.appendChild(this.root);
    audio.music('forest');
    this.renderTree();
  }

  exit() {
    this.root.remove();
  }

  /* ---------- the tree ---------- */

  private renderTree() {
    this.view = 'tree';
    const ledger = loadLedger();
    const now = Date.now();
    this.root.innerHTML = treeHtml({ sel: this.sel, ledger, now, due: new Set(dueFrom(ledger, now, 999)), drillable, note: this.note, katas: loadKatas() });
    // big text scrolls the tree's body: its belt and its card in view where they fit, and the chosen skill always
    for (const sel of ['.pr-belt.sel', '.pr-card', '.pr-skill.sel']) this.root.querySelector(sel)?.scrollIntoView({ block: 'nearest' });
  }

  private treeKey(tok: string) {
    const g = this.pendingG;
    this.pendingG = false;
    const belt = SKILLS[this.sel].belt;
    const firstOf = (b: number) => SKILLS.findIndex((s) => s.belt === b);
    let sel = this.sel;
    if (tok === 'j' || tok === '<Down>') sel = Math.min(SKILLS.length - 1, sel + 1);
    else if (tok === 'k' || tok === '<Up>') sel = Math.max(0, sel - 1);
    else if (tok === 'l' || tok === '<Right>' || tok === '}') sel = firstOf(Math.min(9, belt + 1));
    else if (tok === 'h' || tok === '<Left>' || tok === '{') sel = firstOf(Math.max(1, belt - 1));
    else if (tok === 'G') sel = SKILLS.length - 1;
    else if (tok === 'g') {
      if (!g) {
        this.pendingG = true;
        return;
      }
      sel = 0;
    } else if (tok === '<CR>' || tok === ' ' || tok === 'd') return this.startDrill(SKILLS[sel].id);
    else if (tok === 'r') return this.startReview();
    else if (tok === 's') return this.startKata(SKILLS[sel].id);
    else if (tok === 'p') return this.showPlacement();
    else if (tok === 'q' || tok === '<Esc>') return this.leave();
    else return;
    if (sel !== this.sel) audio.sfx('menuMove');
    this.sel = sel;
    this.note = '';
    this.renderTree();
  }

  private refuse(html: string) {
    audio.sfx('locked');
    this.note = html;
    this.renderTree();
  }

  private startDrill(id: string) {
    if (!drillable(id)) return this.refuse(`<span class="lbl err">no drills</span>${esc(skillById(id)!.name)} has no drills yet: it comes up in battles and golf.`);
    this.begin(new DrillRun(id));
  }

  private startReview() {
    const s = reviewSession();
    if (!s.skills.length) return this.refuse('<span class="lbl">all caught up</span>Nothing is due. Drill a skill, or come back later.');
    this.begin(new ReviewRun(s.skills, s.mode));
    // say what kind of session this is, so a quiet day never looks like a review of something unseen
    if (s.mode === 'revisit') this.say('<span class="lbl">nothing due</span>This session revisits skills you have already met, weakest first.');
    else if (s.mode === 'preview') this.say('<span class="lbl">preview</span>Nothing is due yet: a first look at the skills that come next.');
  }

  private startKata(id: string) {
    const k = skillById(id)!;
    if ((loadLedger().skills[id]?.stage ?? 0) < KATA_STAGE)
      return this.refuse(`<span class="lbl">speed kata</span>${esc(k.name)} gets a speed kata once it is ${stageTag(KATA_STAGE)}: used cleanly, unprompted, in two modes.`);
    if (!drillable(id)) return this.refuse(`<span class="lbl err">no drills</span>${esc(k.name)} has nothing to drill a kata with yet.`);
    this.begin(new KataRun(id));
  }

  private showPlacement() {
    audio.sfx('menuSelect');
    this.view = 'intro';
    this.root.innerHTML = placementIntroHtml();
  }

  private begin(run: Run) {
    audio.sfx('menuSelect');
    this.run = run;
    this.changes = [];
    this.note = '';
    this.deal();
  }

  /* ---------- rounds ---------- */

  /** The next round, or the summary once the run is over. */
  private deal() {
    const run = this.run!;
    for (let tries = 0; tries < 12; tries++) {
      const skill = run.next(++this.seed);
      if (skill === null) return this.summary();
      const item = itemFor(skill, this.seed, run.prefer);
      if (item) return this.play(item);
    }
    this.note = '<span class="lbl err">no drills</span>Nothing could be dealt for that just now.';
    if (run.played.length) this.summary();
    else this.renderTree();
  }

  /** A fresh buffer for the item, primed with the keys its recipe types first. */
  private newSession(item: Item): EditSession {
    const c = item.challenge;
    const s = new EditSession(c.text, c.cursor, c.kind === 'reach');
    if (item.prime) s.vim = primedVim(item.prime, c.kind === 'reach');
    return s;
  }

  private play(item: Item) {
    const c = item.challenge;
    const k = skillById(item.skill)!;
    this.item = item;
    this.session = this.newSession(item);
    this.hints = 0;
    this.restarts = 0;
    this.assisted = false;
    this.startedAt = null;
    this.shownAt = performance.now();
    this.finished = false;
    this.armed = false;
    this.view = 'round';
    const stage = loadLedger().skills[k.id]?.stage ?? 0;
    const best = c.best ? parseKeys(c.best).length : null;
    const showKeys = this.run!.kind === 'drill' || this.run!.kind === 'kata';
    this.root.innerHTML = `
      <div class="pr-play${c.kind === 'reach' ? ' reach' : ''}" style="--belt:${beltOf(k.belt).color}">
        <div class="pr-head">
          <div class="pr-kicker"></div>
          <h1>${this.run!.kind === 'placement' ? 'Placement' : `${esc(k.name)} ${stageTag(stage)}`}</h1>
          <p>${esc(c.prompt)}</p>
          ${showKeys ? `<div class="pr-keys">${k.keys.map(keysHtml).join('')}</div>` : ''}
        </div>
        <div class="pr-eds"></div>
        <div class="pr-stats">
          <div class="stat keys"><b>0</b><span>keys</span></div>
          <div class="stat"><b>${parseKeys(c.solution).length}</b><span>par</span></div>
          ${best ? `<div class="stat"><b>${best}</b><span>best</span></div>` : ''}
          <div class="stat pts"><b>${this.run!.points()}</b><span>points</span></div>
          <div class="keylog"></div>
        </div>
        <div class="pr-msg"></div>
        <div class="pr-foot"></div>
      </div>`;
    this.editor = new EditorView(c.kind === 'reach' ? 'reach the mark' : 'buffer');
    const eds = this.root.querySelector('.pr-eds')!;
    eds.append(this.editor.el);
    if (c.kind === 'edit')
      eds.append(el('div', 'editor goal', `<div class="ed-title"><span class="dots"><i></i><i></i><i></i></span><span class="name">target</span></div><div class="ed-body"></div>`));
    this.renderKicker();
    this.renderFoot();
    this.renderRound();
  }

  private renderKicker() {
    const kicker = this.root.querySelector('.pr-kicker');
    if (!kicker || !this.item || !this.run) return;
    kicker.innerHTML = this.run.kicker({
      round: this.run.played.length + (this.finished ? 0 : 1),
      elapsed: this.finished ? this.endedMs : performance.now() - this.shownAt,
      par: parseKeys(this.item.challenge.solution).length,
      finished: this.finished,
    });
  }

  private renderFoot() {
    const foot = this.root.querySelector('.pr-foot');
    if (!foot) return;
    foot.innerHTML = this.finished
      ? `<kbd>⏎</kbd> next ${GAP} <kbd>q</kbd> finish`
      : `<kbd>:hint</kbd> ${GAP} <kbd>:e!</kbd> restart ${GAP} <kbd>:skip</kbd> ${this.run?.strict ? 'give up' : 'next round'} ${GAP} <kbd>:q</kbd> finish`;
  }

  private renderRound() {
    const c = this.item!.challenge;
    const s = this.session!;
    if (c.kind === 'edit') {
      const need = this.editor.render(s.vim, { target: c.target });
      const goal = this.root.querySelector('.editor.goal .ed-body');
      if (goal) goal.innerHTML = staticLines(c.target!, need, this.editor.window);
    } else this.editor.render(s.vim, { goal: c.goal });
    const keys = this.root.querySelector('.stat.keys b')!;
    keys.textContent = String(s.keys);
    keys.className = s.keys > parseKeys(c.solution).length ? 'over' : '';
    this.root.querySelector('.keylog')!.innerHTML = keycaps(s.log.slice(-40));
  }

  private say(html: string) {
    const msg = this.root.querySelector('.pr-msg');
    if (!msg) return;
    msg.innerHTML = html;
    msg.classList.add('show');
  }

  private roundKey(tok: string) {
    if (this.finished) {
      if (tok === '<CR>' || tok === ' ' || tok === 'n') return this.deal();
      // only q ends the run: Esc is what a solve so often ends with, and a run once ended cannot go on
      if (tok === 'q') return this.summary();
      return;
    }
    const s = this.session!;
    this.startedAt ??= performance.now();
    const res = s.feed(tok);
    if (res.ex !== null) {
      this.command(res.ex);
      if (this.view !== 'round' || this.finished) return;
    }
    this.renderRound();
    if (this.solved()) this.finish(true);
  }

  private solved(): boolean {
    const c = this.item!.challenge;
    const v = this.session!.vim;
    if (v.mode !== 'normal' || v.pending) return false;
    return c.kind === 'edit' ? v.getText() === c.target : v.cursor.row === c.goal!.row && v.cursor.col === c.goal!.col;
  }

  private command(ex: string) {
    if (ex === 'hint' || ex === 'h' || ex === 'help') this.hint();
    else if (ex === 'e!' || ex === 'e' || ex === 'r' || ex === 'restart') {
      const s = this.session!;
      s.restart(true);
      if (this.item!.prime) s.vim = primedVim(this.item!.prime, this.item!.challenge.kind === 'reach');
      this.restarts++;
      audio.sfx('menuBack');
      this.say('<span class="lbl">restart</span>The buffer is back as it was; the keys you spent still count.');
      this.renderRound();
    } else if (ex === 'n' || ex === 'next' || ex === 'skip') this.skip();
    else if (['q', 'q!', 'x', 'wq', 'qa'].includes(ex)) this.quit();
    else this.say(`<span class="lbl err">E492</span>Not an editor command: ${esc(ex)}`);
  }

  /** A Review or a placement names the skill and hides its keys until a first hint; the next hint shows a solution. */
  private hint() {
    this.hints++;
    const item = this.item!;
    const k = skillById(item.skill)!;
    const named = this.run!.kind === 'review' || this.run!.kind === 'placement';
    if (this.hints === 1 && named) {
      this.say(`<span class="lbl">hint</span>${esc(k.name)}: ${k.keys.map(keysHtml).join(' ')} <span class="dim">(:hint again for a solution)</span>`);
    } else {
      this.assisted = true;
      this.say(`<span class="lbl">a par solution</span>${keycaps(parseKeys(item.challenge.solution), 'hint')} <span class="dim">(this round no longer counts as clean)</span>`);
    }
    audio.sfx('menuSelect');
  }

  private skip() {
    if (this.session!.log.length || this.run!.strict) return this.finish(false);
    // nothing typed yet: deal another without counting a round
    audio.sfx('menuBack');
    this.deal();
  }

  /** :q mid-round: a round with keys in it goes on the record, but a quit never counts against a run. */
  private quit() {
    if (!this.finished && this.session!.log.length) this.settle(false, false);
    this.summary();
  }

  /** Record the round in the ledger and, unless `forRun` is false, in the run. Returns its result. */
  private settle(solved: boolean, forRun = true): { outcome: Outcome; changes: Change[]; lines: string[] } {
    const item = this.item!;
    const c = item.challenge;
    const s = this.session!;
    const now = performance.now();
    this.finished = true;
    this.endedMs = now - this.shownAt;
    const keys = [...s.log];
    const before = loadLedger();
    const record = { source: 'practice' as const, keys, solution: c.solution, best: c.best, skills: [item.skill], solved, assisted: this.assisted };
    recordRound({ ...record, ms: this.startedAt === null ? undefined : Math.round(now - this.startedAt), id: c.id });
    const after = loadLedger();
    const changes = [...new Set([item.skill, ...skillsOf(keys)])]
      .map((id) => ({ id, from: before.skills[id]?.stage ?? 0, to: after.skills[id]?.stage ?? 0 }))
      .filter((x) => x.from !== x.to);
    this.changes.push(...changes);
    const used = skillsOf(keys).includes(item.skill);
    const outcome: Outcome = {
      skill: item.skill,
      solved,
      assisted: this.assisted,
      keys: s.keys,
      par: parseKeys(c.solution).length,
      ms: Math.round(this.endedMs),
      used,
      clean: isClean(record) && used,
      points: this.pointsFor(solved, used, s.keys, c.solution, c.best),
    };
    const lines = forRun ? this.run!.settle(outcome) : [];
    return { outcome, changes, lines };
  }

  /** 3 at or under the critical par (the best known one where the rules judge by it), 2 at par, 1 for a solve. */
  private pointsFor(solved: boolean, used: boolean, keys: number, solution: string, best?: string): number {
    if (!solved || this.assisted) return 0;
    if (!used) return 1;
    const par = parseKeys(solution).length;
    const crit = rules().battle.critPar === 'best' && best ? parseKeys(best).length : par;
    return keys <= crit ? 3 : keys <= par ? 2 : 1;
  }

  private finish(solved: boolean) {
    const item = this.item!;
    const c = item.challenge;
    const k = skillById(item.skill)!;
    const { outcome, changes, lines: extra } = this.settle(solved);
    this.shownT = this.time;
    const { points, used, clean } = outcome;
    const n = this.session!.keys;
    const par = parseKeys(c.solution).length;
    const title = !solved ? (this.run!.strict ? 'Given up' : 'Skipped') : this.assisted ? 'Solved with help' : !used ? 'Solved another way' : clean ? 'Clean' : 'Solved';
    const lines: string[] = [`<div class="pr-result ${solved ? (clean ? 'clean' : 'ok') : 'skip'}"><b>${title}</b><span>${n} key${n === 1 ? '' : 's'} · par ${par}</span><em>+${points}</em></div>`];
    if (!solved) lines.push(`<div class="pr-line"><span class="lbl">a par solution</span>${keycaps(parseKeys(c.solution), 'hint')}</div>`);
    else if (!used) lines.push(`<div class="pr-line dim">Now try it with ${esc(k.name)}: ${shortKeysHtml(k.keys, ' ')}</div>`);
    // the coach replays the whole log from the start, which a restart or a primed history would make meaningless
    const tip = solved && !this.assisted && !this.restarts && !item.prime ? coachTip(this.session!.log, c.solution, { text: c.text, cursor: c.cursor }) : null;
    if (tip) lines.push(`<div class="pr-line"><span class="lbl">coach</span>${tipHtml(tip)}</div>`);
    lines.push(...extra);
    for (const ch of changes) lines.push(`<div class="pr-line">${esc(skillById(ch.id)!.name)} ${stageTag(ch.from)} → ${stageTag(ch.to)}</div>`);
    this.say(lines.join(''));
    this.root.querySelector('.pr-msg')!.classList.add('done');
    if (!solved) audio.sfx('menuBack');
    else audio.sfx(clean ? 'medalGold' : 'golfDone');
    if (changes.some((ch) => ch.to > ch.from)) setTimeout(() => audio.sfx('rune'), 400);
    this.renderRound();
    this.renderKicker();
    this.renderFoot();
    const pts = this.root.querySelector('.stat.pts b');
    if (pts) pts.textContent = String(this.run!.points());
  }

  /* ---------- the summary ---------- */

  private summary() {
    const run = this.run;
    if (!run || (!run.played.length && run.kind !== 'placement')) return this.toTree();
    this.view = 'summary';
    this.shownT = this.time;
    const s = run.summary();
    this.root.innerHTML = summaryHtml(s, [...this.changes, ...s.changes]);
    audio.sfx('golfDone');
    // a run can earn achievements (a belt, a kata, a placement): announce them once the summary is up
    const earned = checkAchievements();
    if (earned.length) setTimeout(() => announceAchievements(this.app.game.ui, earned), 700);
  }

  private summaryKey(tok: string) {
    const run = this.run!;
    if (tok === '<CR>' || tok === ' ') this.toTree();
    else if (tok === 'r') {
      if (run instanceof ReviewRun) this.startReview();
      else if (run instanceof KataRun) this.startKata(run.skill);
      else if (run instanceof DrillRun) this.startDrill(run.skill);
      else this.showPlacement();
    } else if (tok === 'q' || tok === '<Esc>') this.leave();
  }

  private introKey(tok: string) {
    if (tok === '<CR>' || tok === ' ') this.begin(new PlacementRun());
    else if (tok === 'q' || tok === '<Esc>') this.toTree();
  }

  private toTree() {
    audio.sfx('menuBack');
    this.renderTree();
  }

  private leave() {
    audio.sfx('menuBack');
    if (!this.app.game.busy) this.app.title();
  }

  /* ---------- scene ---------- */

  key(tok: string, repeat = false) {
    const fresh = this.time - this.shownT < CARD_GUARD;
    if (this.view === 'tree') {
      if (!repeat || ['j', 'k', '<Down>', '<Up>'].includes(tok)) this.treeKey(tok);
    } else if (this.view === 'summary') {
      if (!repeat && !fresh) this.summaryKey(tok);
    } else if (this.view === 'intro') {
      if (!repeat) this.introKey(tok);
    } else if (this.finished) {
      if (!repeat && !fresh) this.roundKey(tok);
    } else {
      if (!repeat) this.armed = true;
      else if (!this.armed) return;
      this.roundKey(tok);
    }
  }

  update(dt: number) {
    this.time += dt;
    const run = this.run;
    if (this.view !== 'round' || this.finished || !run) return;
    let redraw = false;
    if (run.clock !== null && run.clock > 0) {
      const shown = Math.ceil(run.clock);
      run.clock = Math.max(0, run.clock - dt);
      redraw = Math.ceil(run.clock) !== shown;
    }
    if (run.live && (this.sinceLive += dt) >= LIVE_EVERY) {
      this.sinceLive = 0;
      redraw = true;
    }
    if (redraw) this.renderKicker();
  }

  render(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0e1026');
    g.addColorStop(1, '#1f1a3c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // faint keys drifting up, still when calm
    const drift = getSettings().calm ? 0 : this.time * 0.012;
    ctx.font = `${Math.round(h / 36)}px "JetBrains Mono", monospace`;
    ctx.fillStyle = '#73eff7';
    for (const gl of this.glyphs) {
      const y = (((gl.y - drift * (0.4 + gl.s)) % 1) + 1) % 1;
      ctx.globalAlpha = 0.05 + gl.s * 0.07;
      ctx.fillText(gl.ch, gl.x * w, y * h);
    }
    ctx.globalAlpha = 1;
  }
}
