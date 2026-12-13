import { recordRound } from '../learn';
import { coachTip } from '../learn/coach';
import type { App } from '../app';
import { audio } from '../audio';
import type { Scene } from '../core/game';
import { loadSave } from '../core/save';
import { el, esc } from '../core/util';
import { P } from '../gfx/spriteData';
import { getSettings, rules } from '../rules';
import { EditorView, staticLines } from '../ui/editor';
import { EditSession } from '../ui/session';
import { keycaps } from '../ui/widgets';
import { keyLabel, parseKeys } from '../vim';
import { recordBest, teeBests } from './bests';
import { cardHtml, linesText } from './card';
import { ruleHole, type RuleCard } from './club';
import { dailyHole, dayOf, liveStreak, loadDaily, recordDaily } from './daily';
import { CLEAR_WORDS, dojoHtml, dojoRows, parLabel, type DojoRow } from './dojo';
import { loadGhost, saveGhost } from './ghost';
import { COURSES, courseIndexOf, holeById, type Hole } from './holes';
import { medalFor, medalLine, type Medal, type MedalLine } from './medals';
import { KeyGuard, playUnder } from './policy';
import { courseOpen, holeCleared, nextHole, playableHoles, playableRuleHoles, ruleRowCleared, ruleRowOpen, type Reached } from './progress';

export interface GolfConfig {
  /** Start directly on this hole. */
  holeId?: string;
  /** Came from a shrine: leave straight back to the world instead of the hole list. */
  single?: boolean;
  onExit(): void;
}

/** The adventure's lands set foot in (`been:` flags): each of the Undertext's courses opens once its region is reached. */
function reachedLands(): Reached {
  try {
    return new Set((loadSave()?.flags ?? []).flatMap((f) => (f.startsWith('been:') ? [f.slice(5)] : [])));
  } catch {
    return new Set();
  }
}

const SFX: Record<Medal, 'medalAce' | 'medalGold' | 'medalSilver' | 'medalBronze'> = {
  ace: 'medalAce',
  gold: 'medalGold',
  silver: 'medalSilver',
  bronze: 'medalBronze',
};

/** The medal card ignores keys this long after a solve, so a habitual second Esc or a key typed ahead cannot dismiss it unread. */
const CARD_GUARD = 0.4;

/** How many holes a row of the Dojo's left column holds. */
const rowSize = (r: DojoRow) => (r.kind === 'daily' ? 1 : r.kind === 'course' ? COURSES[r.index].holes.length : r.card.rows.length);

/** Vim golf: reach the target text in as few keystrokes as possible, course by course, and under Club Rules. */
export class GolfScene implements Scene {
  private root = el('div', 'golf');
  private view: 'list' | 'play' | 'done' = 'list';
  private readonly rows = dojoRows();
  /** Selected row of the Dojo (see dojoRows: the Daily hole, the courses, the Club Rules cards). */
  private row = 1;
  private holeIx = 0;
  private hole!: Hole;
  private line!: MedalLine;
  /** Playing today's Daily hole from the Daily row. */
  private daily = false;
  /** Playing a Club Rules row: its card, and the guard that enforces the rule. */
  private card: RuleCard | null = null;
  private guard: KeyGuard | null = null;
  /** The keys of your best run on this hole and tee, raced on the hole screen once it exists. */
  private ghost: string[] | null = null;
  private session!: EditSession;
  private editor = new EditorView('buffer');
  private hints = 0;
  /** The full solution was shown this visit: solves still count as practice, but not as a medal or a best. */
  private assisted = false;
  /** Attempts used this visit (the first play is attempt 1). */
  private tries = 1;
  /** Bells charged as strokes on tees where a bell is a stroke (refused keys included). */
  private bells = 0;
  private bests = teeBests();
  private note = '';
  private pendingG = false;
  /** A key held since before the attempt began (the Enter that opened the hole) repeats into it only after a fresh press. */
  private armed = false;
  private time = 0;
  /** When the medal card went up (scene time, seconds). */
  private doneAt = 0;
  private stars: { x: number; y: number; s: number }[] = [];
  private lastMedal: Medal | null = null;
  /** The adventure's progress does not change while golf is on screen: read once. */
  private readonly reached = reachedLands();

  constructor(private app: App, private cfg: GolfConfig) {
    for (let i = 0; i < 90; i++) this.stars.push({ x: Math.random(), y: Math.random() * 0.7, s: Math.random() });
    const clear = rules().golf.clearWith;
    if (cfg.holeId && courseIndexOf(cfg.holeId) >= 0) this.select(holeById(cfg.holeId));
    else {
      // start on the furthest open course, at its first hole not yet cleared
      const course = COURSES.reduce((last, _, i) => (courseOpen(i, this.bests, clear, this.reached) ? i : last), 0);
      this.row = course + 1;
      this.holeIx = Math.max(0, COURSES[course].holes.findIndex((h) => !holeCleared(h, this.bests, clear)));
    }
  }

  enter() {
    this.app.game.ui.appendChild(this.root);
    audio.music('golf');
    if (this.cfg.holeId && courseIndexOf(this.cfg.holeId) >= 0) this.play(holeById(this.cfg.holeId));
    else this.renderList();
  }

  exit() {
    this.root.remove();
  }

  private select(h: Hole) {
    const c = courseIndexOf(h.id);
    this.row = c + 1;
    this.holeIx = COURSES[c].holes.indexOf(h);
  }

  /* ---------- hole list ---------- */

  private today() {
    const day = dayOf(new Date());
    const state = loadDaily();
    return { day, hole: dailyHole(day), streak: liveStreak(state, day), longest: state.longest, doneToday: state.last === day };
  }

  private renderList() {
    this.view = 'list';
    this.bests = teeBests();
    this.root.innerHTML = dojoHtml({
      row: this.row,
      hole: this.holeIx,
      bests: this.bests,
      golf: rules().golf,
      reached: this.reached,
      daily: this.today(),
      note: this.note,
    });
    // a long list (or big text) outgrows the window: keep the chosen row and hole in view
    this.root.querySelector('.dc.sel')?.scrollIntoView({ block: 'nearest' });
    this.root.querySelector('.gl-card.sel')?.scrollIntoView({ block: 'nearest' });
    // and say so where it is cut off: a cue at the edge with more past it (its scrollbar is hidden)
    const list = this.root.querySelector<HTMLElement>('.dojo-courses');
    const box = list?.parentElement;
    if (list && box) {
      const cue = () => {
        // past the list's own padding, not just its last pixels
        const pad = parseFloat(getComputedStyle(list).paddingBottom) || 0;
        box.classList.toggle('more-up', list.scrollTop > pad + 1);
        box.classList.toggle('more-down', list.scrollTop + list.clientHeight < list.scrollHeight - pad - 1);
      };
      cue();
      list.addEventListener('scroll', cue, { passive: true });
    }
  }

  private listKey(tok: string) {
    const last = this.rows.length - 1;
    let { row, holeIx } = this;
    const g = this.pendingG;
    this.pendingG = false;
    if (tok === 'j' || tok === '<Down>') row = Math.min(last, row + 1);
    else if (tok === 'k' || tok === '<Up>') row = Math.max(0, row - 1);
    else if (tok === 'l' || tok === '<Right>') holeIx++;
    else if (tok === 'h' || tok === '<Left>') holeIx--;
    else if (/^[1-9]$/.test(tok)) holeIx = Number(tok) - 1;
    else if (tok === 'G') row = last;
    else if (tok === 'g') {
      if (g) row = 0;
      else this.pendingG = true;
    } else if (tok === '<CR>' || tok === ' ') return this.playSelected();
    else if (tok === 'q' || tok === '<Esc>') return this.leave();
    holeIx = Math.max(0, Math.min(rowSize(this.rows[row]) - 1, holeIx));
    if (row === this.row && holeIx === this.holeIx && !this.note) return;
    if (row !== this.row || holeIx !== this.holeIx) audio.sfx('menuMove');
    this.row = row;
    this.holeIx = holeIx;
    this.note = '';
    this.renderList();
  }

  private locked(html: string) {
    audio.sfx('locked');
    this.note = `<span class="lbl err">locked</span>${html}`;
    this.renderList();
  }

  private playSelected() {
    const r = this.rows[this.row];
    const clear = rules().golf.clearWith;
    if (r.kind === 'daily') {
      audio.sfx('menuSelect');
      this.daily = true;
      this.play(this.today().hole);
      return;
    }
    this.daily = false;
    if (r.kind === 'course') {
      if (!courseOpen(r.index, this.bests, clear, this.reached)) {
        const region = COURSES[r.index].region;
        return this.locked(`Clear every hole of ${esc(COURSES[r.index - 1].name)} with ${CLEAR_WORDS[clear]} first${region ? `, or reach ${esc(region.name)} in the adventure` : ''}.`);
      }
      audio.sfx('menuSelect');
      this.play(COURSES[r.index].holes[this.holeIx]);
      return;
    }
    const rule = r.card.rows[this.holeIx];
    if (!ruleRowOpen(rule, this.bests, clear)) {
      const h = holeById(rule.hole);
      return this.locked(`Clear ${esc(h.name)} in ${esc(COURSES[courseIndexOf(h.id)].name)} with ${CLEAR_WORDS[clear]} first.`);
    }
    audio.sfx('menuSelect');
    this.play(ruleHole(r.card, rule), r.card);
  }

  /* ---------- playing a hole ---------- */

  /** A new visit to a hole (or a rule row): fresh attempts and hints. */
  private play(h: Hole, card: RuleCard | null = null) {
    this.hole = h;
    this.card = card;
    this.line = medalLine(h);
    this.hints = 0;
    this.assisted = false;
    this.tries = 1;
    this.note = '';
    if (card) {
      this.row = this.rows.findIndex((r) => r.kind === 'card' && r.card === card);
      this.holeIx = card.rows.findIndex((r) => ruleHole(card, r).id === h.id);
    } else if (!this.daily) this.select(h);
    this.start();
  }

  /** Lay out the hole for an attempt. */
  private start() {
    const g = rules().golf;
    const h = this.hole;
    const card = this.card;
    this.session = new EditSession(h.start, h.cursor ?? { row: 0, col: 0 });
    this.guard = card ? new KeyGuard(card.policy, { text: h.start, cursor: h.cursor }) : null;
    this.ghost = loadGhost(g.tee, h.id);
    this.bells = 0;
    this.armed = false;
    this.view = 'play';
    let where: string;
    if (this.daily) where = 'Daily hole';
    else if (card) where = `Club Rules · ${esc(card.name)} · ${this.holeIx + 1} <span>of ${card.rows.length}</span>`;
    else {
      const c = COURSES[courseIndexOf(h.id)];
      // a shrine is one hole of its course, met out of the course's order: its number there would only mislead
      where = this.cfg.single ? `Shrine · ${esc(c.name)} course` : `${esc(c.name)} · hole ${c.holes.indexOf(h) + 1} <span>of ${c.holes.length}</span>`;
    }
    const tries = g.attempts === null ? '' : `<div class="stat"><b>${this.tries}/${g.attempts}</b><span>attempt</span></div>`;
    this.root.innerHTML = `
      <div class="golf-play">
        <div class="gp-head">
          <div class="hole-no">${where}</div>
          <h1>${esc(h.name)}</h1>
          <p>${esc(h.blurb)}</p>
          <span class="tee-badge">${esc(g.tee)} tee</span>${card ? ` <span class="rule-badge">${esc(card.rule)}</span>` : ''}
        </div>
        <div class="gp-eds"></div>
        <div class="gp-stats">
          <div class="stat keys"><b>0</b><span>strokes</span></div>
          <div class="stat"><b>${parLabel(h, this.bests, g)}</b><span>par</span></div>
          <div class="stat"><b>${this.bests[h.id] ?? '–'}</b><span>your best</span></div>
          ${tries}
          <div class="keylog"></div>
        </div>
        ${g.showPar ? `<div class="gp-lines">${linesText(this.line)}</div>` : ''}
        ${this.ghost ? '<div class="gp-ghost"></div>' : ''}
        <div class="gp-hint"></div>
        <div class="gp-foot">${this.footKeys()}</div>
        <div class="gp-result"></div>
      </div>`;
    const eds = this.root.querySelector('.gp-eds')!;
    this.editor = new EditorView('buffer');
    const goal = el('div', 'editor goal', `<div class="ed-title"><span class="dots"><i></i><i></i><i></i></span><span class="name">target</span></div><div class="ed-body"></div>`);
    eds.append(this.editor.el, goal);
    this.renderPlay();
  }

  private footKeys(): string {
    const g = rules().golf;
    const keys = [
      this.canRetry() ? '<kbd>:e!</kbd> restart' : '',
      g.hints === 'none' ? '' : '<kbd>:hint</kbd>',
      this.cfg.single ? '' : '<kbd>:n</kbd> next',
      '<kbd>:q</kbd> leave',
    ];
    return keys.filter(Boolean).join(' <span class="gap"></span> ');
  }

  private get strokes() {
    return this.session.keys + this.bells;
  }

  private renderPlay() {
    const need = this.editor.render(this.session.vim, { target: this.hole.target });
    this.root.querySelector('.editor.goal .ed-body')!.innerHTML = staticLines(this.hole.target, need, this.editor.window);
    const n = this.strokes;
    const b = this.root.querySelector('.stat.keys b')!;
    b.textContent = String(n);
    // the colour gives par away, so it only shows on tees that show par
    b.className = rules().golf.showPar ? medalFor(n, this.line) : '';
    this.root.querySelector('.keylog')!.innerHTML = keycaps(this.session.log.slice(-40));
    this.renderGhost();
  }

  /** The best run's keys, lit up to where this attempt has got: ahead of the ghost, level, or behind it. */
  private renderGhost() {
    const strip = this.root.querySelector('.gp-ghost');
    if (!strip || !this.ghost) return;
    const at = this.session.log.length;
    const keys = this.ghost.map((k, i) => `<kbd class="${i < at ? 'past' : i === at ? 'now' : ''}">${esc(keyLabel(k))}</kbd>`);
    const pace = at > this.ghost.length ? `<em class="behind">+${at - this.ghost.length}</em>` : '';
    strip.innerHTML = `<span class="lbl">your best · ${this.ghost.length}</span><span class="gk">${keys.join('')}</span>${pace}`;
  }

  private say(html: string) {
    const hintEl = this.root.querySelector('.gp-hint')!;
    hintEl.innerHTML = html;
    hintEl.classList.add('show');
  }

  private attemptsText() {
    const { attempts, tee } = rules().golf;
    return `${attempts === 1 ? 'One attempt' : `${attempts} attempts`} per visit on the ${esc(tee)} tee.`;
  }

  private canRetry() {
    const { attempts } = rules().golf;
    return attempts === null || this.tries < attempts;
  }

  /** `:e!` or `r` on the card: another attempt in this visit, if the tee allows one. */
  private retry(): boolean {
    if (!this.canRetry()) {
      audio.sfx('locked');
      return false;
    }
    this.tries++;
    audio.sfx('menuBack');
    this.start();
    return true;
  }

  private hint() {
    const g = rules().golf;
    if (g.hints === 'none') {
      this.say(`<span class="lbl err">no hints</span>The ${esc(g.tee)} tee plays without hints.`);
      audio.sfx('locked');
      return;
    }
    this.hints++;
    if (this.hints === 1 || g.hints === 'nudge') {
      const more = g.hints === 'ladder' ? ' <span class="dim">(:hint again for a solution)</span>' : this.hints > 1 ? ' <span class="dim">(that is all the help this tee gives)</span>' : '';
      this.say(`<span class="lbl">hint</span>${esc(this.hole.hint)}${more}`);
    } else {
      this.assisted = true;
      this.say(`<span class="lbl">a par solution</span>${keycaps(parseKeys(this.hole.solution), 'hint')} <span class="dim">(this visit no longer counts for a medal)</span>`);
    }
    audio.sfx('menuSelect');
  }

  private command(ex: string) {
    if (ex === 'e!' || ex === 'e' || ex === 'r' || ex === 'restart') {
      if (!this.retry()) this.say(`<span class="lbl err">no restarts</span>${this.attemptsText()} <kbd>:q</kbd> and come back to try again.`);
    } else if (ex === 'hint' || ex === 'h' || ex === 'help') this.hint();
    else if (ex === 'n' || ex === 'next') this.step(1);
    else if (ex === 'N' || ex === 'prev') this.step(-1);
    else if (['q', 'q!', 'x', 'wq', 'qa'].includes(ex)) this.leave();
    else this.say(`<span class="lbl err">E492</span>Not an editor command: ${esc(ex)}`);
  }

  /** `:n` / `:N` and the card's next: walk the open holes of the course list, or the open rows of the card. */
  private step(dir: 1 | -1) {
    if (this.cfg.single) return this.leave();
    if (this.daily) return this.toList();
    const clear = rules().golf.clearWith;
    const bests = teeBests();
    const card = this.card;
    const list = card ? playableRuleHoles(card, bests, clear) : playableHoles(bests, clear, this.reached);
    const cleared = (h: Hole) => {
      if (!card) return holeCleared(h, bests, clear);
      const row = card.rows.find((r) => ruleHole(card, r).id === h.id);
      return !!row && ruleRowCleared(card, row, bests, clear);
    };
    const next = nextHole(list, this.hole.id, dir, cleared);
    if (!next) return this.toList();
    this.play(next, card);
  }

  private toList() {
    this.daily = false;
    this.renderList();
  }

  private leave() {
    audio.sfx('menuBack');
    if (this.cfg.single || this.view === 'list') {
      if (!this.app.game.busy) this.cfg.onExit();
    } else this.toList();
  }

  /**
   * A key the card's rule refuses: the bell, the reason, and on tees where a bell is a stroke, a stroke (not for a
   * held key's repeat: its press has paid).
   */
  private refuse(why: string, repeat = false) {
    audio.sfx('bell');
    if (rules().golf.bellIsStroke && !repeat) this.bells++;
    this.say(`<span class="lbl err">${esc(this.card?.rule ?? 'refused')}</span>${esc(why)}`);
    this.renderPlay();
  }

  private complete() {
    const g = rules().golf;
    const n = this.strokes;
    const medal = medalFor(n, this.line);
    const assisted = this.assisted;
    const id = this.hole.id;
    const prev = this.bests[id];
    const openBefore = COURSES.map((_, i) => courseOpen(i, this.bests, g.clearWith, this.reached));
    // plain holes also keep the table the title, the ending and the world's shrines still read in step
    const { best, improved } = assisted ? { best: prev, improved: false } : recordBest(g.tee, id, n, !this.card);
    const ghost = this.ghost;
    if (!assisted && (improved || (n === best && !ghost))) saveGhost(g.tee, id, this.session.log);
    recordRound({ source: 'golf', keys: this.session.log, solution: this.hole.solution, best: this.hole.best, solved: true, assisted, id });
    this.bests = teeBests();
    const opened = COURSES.find((_, i) => !openBefore[i] && courseOpen(i, this.bests, g.clearWith, this.reached)) ?? null;
    const today = this.today();
    const streak = !assisted && !this.card && id === today.hole.id ? recordDaily(today.day).streak : null;
    this.lastMedal = medal;
    this.view = 'done';
    this.doneAt = this.time;
    audio.sfx('golfDone');
    if (!assisted) setTimeout(() => audio.sfx(SFX[medal]), 350);
    if (opened) setTimeout(() => audio.sfx('gate'), 1100);
    // new achievements (the stores now hold this hole's best, medal and streak), after the medal's fanfare
    this.app.noteAchievements(1300);
    const res = this.root.querySelector('.gp-result')!;
    // an attempt starts with a fresh session, so the log replays from the hole's start; a tee without hints only
    // gets a tip once the card shows the par solution anyway (gold or better)
    const coached = !assisted && (g.hints !== 'none' || medal === 'gold' || medal === 'ace');
    let coach: string | null = null;
    const start = { text: this.hole.start, cursor: this.hole.cursor ?? { row: 0, col: 0 } };
    // on a Club Rules card, a tip must be playable under the card's rule ("try ." is no tip where the dot is refused)
    const card = this.card;
    const obeys = card ? (keys: readonly string[]) => playUnder(card.policy, start, keys).refused === null : undefined;
    try {
      coach = coached ? coachTip(this.session.log, this.hole.solution, { ...start, ...(obeys ? { obeys } : {}) }) : null;
    } catch {
      coach = null;
    }
    res.innerHTML = cardHtml({
      hole: this.hole,
      line: this.line,
      golf: g,
      strokes: n,
      bells: this.bells,
      medal,
      assisted,
      best,
      improved,
      log: this.session.log,
      canRetry: this.canRetry(),
      single: !!this.cfg.single,
      opened: opened?.name ?? null,
      streak,
      coach,
      prev,
      ghost,
      rule: this.card?.rule ?? null,
    });
    res.classList.add('show');
    // big text on a small window: the card's middle scrolls with j and k, and its legend then says so
    const body = res.querySelector('.r-body');
    res.querySelector('.golf-done')?.classList.toggle('scrolls', !!body && body.scrollHeight > body.clientHeight + 1);
  }

  key(tok: string, repeat = false) {
    if (this.view === 'list') return this.listKey(tok);
    if (this.view === 'done') {
      if (tok === 'j' || tok === '<Down>' || tok === 'k' || tok === '<Up>') {
        const body = this.root.querySelector('.golf-done .r-body');
        if (body) body.scrollTop += (tok === 'j' || tok === '<Down>' ? 1 : -1) * Math.max(40, body.clientHeight * 0.4);
        return;
      }
      if (repeat || this.time - this.doneAt < CARD_GUARD) return;
      if (tok === 'r') this.retry();
      else if (tok === '<CR>' || tok === ' ' || tok === 'n') this.step(1);
      else if (tok === 'q' || tok === '<Esc>') this.leave();
      return;
    }
    if (!repeat) this.armed = true;
    else if (!this.armed) return;
    const why = this.guard?.check(tok) ?? null;
    if (why !== null) {
      // a held key that is refused repeats no more: one press costs one bell at most (a stroke on the Iron tee)
      if (repeat) this.armed = false;
      return this.refuse(why, repeat);
    }
    const res = this.session.feed(tok);
    this.guard?.push(tok);
    if (res.bell && res.ex === null) {
      // likewise a held key that rings: its repeats stop, and only the press itself pays the bell's stroke
      if (repeat) this.armed = false;
      else if (rules().golf.bellIsStroke) this.bells++;
    }
    if (res.ex !== null) {
      this.command(res.ex);
      if (this.view !== 'play') return;
    }
    this.renderPlay();
    const v = this.session.vim;
    if (v.mode === 'normal' && v.getText() === this.hole.target) this.complete();
  }

  update(dt: number) {
    this.time += dt;
  }

  render(ctx: CanvasRenderingContext2D, w: number, h: number) {
    // a quiet night course
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0d1026');
    g.addColorStop(0.6, '#1b2a4e');
    g.addColorStop(1, '#234a5a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const px = Math.max(2, Math.round(h / 300));
    const calm = getSettings().calm;
    for (const s of this.stars) {
      ctx.globalAlpha = calm ? 0.35 + 0.5 * s.s : 0.25 + 0.75 * Math.abs(Math.sin(this.time * (0.3 + s.s * 0.8) + s.x * 30));
      ctx.fillStyle = s.s > 0.85 ? P.cyan : '#ffffff';
      ctx.fillRect(Math.round(s.x * w), Math.round(s.y * h), px, px);
    }
    ctx.globalAlpha = 1;
    // moon
    ctx.fillStyle = '#f4f0d8';
    const mr = h * 0.038;
    ctx.beginPath();
    ctx.arc(w * 0.9, h * 0.075, mr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f1430';
    ctx.beginPath();
    ctx.arc(w * 0.9 + mr * 0.45, h * 0.075 - mr * 0.2, mr * 0.85, 0, Math.PI * 2);
    ctx.fill();
    // rolling fairways
    const layers = ['#16324a', '#143c42', '#12463c'];
    layers.forEach((col, i) => {
      ctx.fillStyle = col;
      const step = px * 4;
      for (let x = 0; x < w + step; x += step) {
        const wx = x / h + i * 3.1 + this.time * 0.004 * (i + 1);
        const y = h * (0.8 + i * 0.065) - (Math.sin(wx * 2.3) + Math.sin(wx * 5.1 + i)) * h * 0.025;
        ctx.fillRect(x, Math.round(y / px) * px, step + 1, h);
      }
    });
    // the pin
    const fx = Math.round(w * 0.9);
    const fy = Math.round(h * 0.9);
    ctx.fillStyle = '#e8e8e8';
    ctx.fillRect(fx, fy - px * 22, px, px * 22);
    ctx.fillStyle = P.red;
    const wave = calm ? 0 : Math.round(Math.sin(this.time * 3) * 1);
    ctx.fillRect(fx + px, fy - px * 22, px * 7, px * 2);
    ctx.fillRect(fx + px, fy - px * 20, px * 5 + wave * px, px * 2);
    ctx.fillRect(fx + px, fy - px * 18, px * 3, px);
    if (this.lastMedal && this.view === 'done') {
      ctx.fillStyle = 'rgba(8,9,24,0.35)';
      ctx.fillRect(0, 0, w, h);
    }
  }
}
