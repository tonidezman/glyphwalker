/**
 * The Daily Kata hub: today's three katas, the streak, the last fourteen days, the week against par and the
 * share line; `m` opens the month's calendar.
 */
import type { App } from '../../app';
import { audio } from '../../audio';
import type { Scene } from '../../core/game';
import { el, esc } from '../../core/util';
import { DIFFICULTY_INFO, getSettings, rules } from '../../rules';
import { Toasts } from '../../ui/widgets';
import { dailyPool } from '../pools';
import { Backdrop } from '../shared/backdrop';
import { NOT_YANKED, YANKED, yankText } from '../shared/clipboard';
import { DAY_MS, longDate, monthOf, weekdayShort } from '../shared/day';
import { fmtTime, parOf, type Puzzle, type PuzzleResult } from '../shared/puzzle';
import { PuzzleRunner } from '../shared/runner';
import { loadLedger } from '../../learn/ledger';
import { dailyKata, FIRST_DAY, kataNeeds, kataNumber, learnerTrio, loadKata, poolVersionOn, SLOTS, utcDay, type DailyKata } from './kata';
import {
  clearBegun,
  counts,
  loadBegun,
  loadBook,
  markBegun,
  monthGrid,
  nextSlot,
  saveBook,
  settleBegun,
  shareLine,
  streakOn,
  strip,
  weekLine,
  weekSummary,
  withResult,
  type Begun,
  type DailyBook,
  type KataResult,
  type MonthCell,
  type StripCell,
  type WeekSummary,
} from './record';

/** A first attempt as the book keeps it, with the difficulty it was played on (the share line names it). */
const toKata = (r: PuzzleResult): KataResult => ({ keys: r.keys, par: r.par, ms: r.ms, solved: r.solved, mode: rules().difficulty });

/** The day's kata from its pool, or null while that pool has not been fetched yet (see openDaily). */
function kataOn(day: number): DailyKata | null {
  const pool = dailyPool(poolVersionOn(day));
  return pool ? dailyKata(day, pool) : null;
}

type View = 'hub' | 'month';

/** The legend's scroll keys, shown only while the middle of the hub outgrows it (see markScrolls). */
const SCROLL_KEYS = '<span class="kh-scrollkeys"><span class="gap"></span> <kbd>j</kbd><kbd>k</kbd> scroll </span>';

export class DailyScene implements Scene {
  private root = el('div', 'kata-hub-wrap');
  private toasts = new Toasts();
  private backdrop = new Backdrop('dawn');
  private day = utcDay(new Date());
  private kata: DailyKata | null = kataOn(this.day);
  private book: DailyBook;
  /** A kata left mid-way that this visit counted as given up. */
  private settled: Begun | null;
  private countdownAt = -1;
  private view: View = 'hub';
  /** Skills today's katas need that the player has never used (the ledger's stage 0), marked on the cards. */
  private unmet = new Set<string>();
  /** Three puzzles from today's pool that need only skills the player has met: practice for a learner (`p`). */
  private trio: Puzzle[] | null = null;
  private month = monthOf(this.day);
  /** A day's pool is being fetched. */
  private fetching = false;

  /** `fresh`: the kata was just finished, so the result card makes an entrance. */
  constructor(
    private app: App,
    private opts: { fresh?: boolean } = {},
  ) {
    const { book, settled } = settleBegun(loadBook(), loadBegun());
    if (settled) {
      saveBook(book);
      clearBegun();
    }
    this.book = book;
    this.settled = settled;
  }

  enter() {
    this.app.game.ui.appendChild(this.root);
    this.app.game.ui.appendChild(this.toasts.el);
    audio.music('hamlet');
    if (!this.kata) this.fetch(this.day);
    this.draw();
    if (this.opts.fresh && counts(this.book.days[this.day])) setTimeout(() => audio.sfx('medalGold'), 250);
  }

  exit() {
    this.root.remove();
    this.toasts.el.remove();
  }

  private get today() {
    return this.book.days[this.day];
  }

  /** Fetch a day's pool, then show that day (the midnight rollover, or a new pool version's first day). */
  private fetch(day: number) {
    if (this.fetching) return;
    this.fetching = true;
    loadKata(day).then(
      (k) => {
        this.fetching = false;
        this.day = day;
        this.kata = k;
        this.book = loadBook();
        this.opts = {};
        this.draw();
      },
      // a chunk that failed to load stays failed: no retry every frame, and the hub still leaves with q
      () => audio.sfx('locked'),
    );
  }

  private draw() {
    if (this.view === 'month') return this.drawMonth();
    if (!this.kata) {
      this.root.innerHTML = `<div class="kata-hub"><p class="kh-blurb">Fetching the day's katas…</p></div>`;
      return;
    }
    const kata = this.kata;
    const rec = this.today;
    const done = nextSlot(rec) === -1;
    const streak = streakOn(this.book, this.day);
    const mode = DIFFICULTY_INFO[rules().difficulty].name;
    const begun = !!rec && rec.some((r) => r !== null);
    const action = done ? 'practise again (not recorded)' : begun ? 'continue' : 'begin';
    // keys a kata needs that the player has never used: marked on the cards, and said once here
    const led = loadLedger();
    this.unmet = new Set(kata.puzzles.flatMap((p) => kataNeeds(p).flatMap((n) => n.ids)).filter((id) => (led.skills[id]?.stage ?? 0) < 1));
    const pool = dailyPool(kata.pool);
    this.trio = this.unmet.size && pool ? learnerTrio(this.day, pool, (id) => (led.skills[id]?.stage ?? 0) >= 1) : null;
    const offer = this.trio ? ' Or warm up first with <kbd>p</kbd>: three katas from today\'s pool that use only keys you know (practice, not recorded).' : ' Practice has drills for them.';
    const fresh = !done && this.unmet.size ? `<p class="kh-new">An orange key is one you have not used yet.${offer}</p>` : '';
    const left = this.settled ? `<div class="kh-left"><span class="lbl err">left</span>Kata ${this.settled.slot + 1} of #${kataNumber(this.settled.day)} was left mid-way when the page closed, so it counts as given up.</div>` : '';
    this.root.innerHTML = `
      <div class="kata-hub${done && this.opts.fresh ? ' fresh' : ''}">
        <div class="kh-head">
          <div>
            <div class="kicker">Daily Kata</div>
            <h1>#${kata.no} <small>${esc(longDate(this.day))}</small></h1>
          </div>
          <div class="kh-side"><span class="tee-badge">${esc(mode)}</span><span class="kh-next"></span></div>
        </div>
        <div class="kh-main">
          <p class="kh-blurb">Three katas, the same for everyone today. Only your first attempt counts. Played on ${esc(mode)}, your free-play difficulty (Options).</p>
          ${fresh}
          ${left}
          <div class="kh-trio">${kata.puzzles.map((p, i) => this.card(kata, p, i, rec?.[i] ?? null, !done && i === nextSlot(rec))).join('')}</div>
          <div class="kh-row">
            <div class="streak kh-streak"><b>${streak}</b><span>day streak</span><b>${Math.max(this.book.best, streak)}</b><span>longest</span></div>
            <div class="kh-strip">${strip(this.book, this.day).map(cellHtml).join('')}</div>
          </div>
          ${weekHtml(weekSummary(this.book, this.day), kata.pool)}
          ${done ? this.shareHtml(kata, streak) : ''}
        </div>
        <div class="gl-foot"><kbd>⏎</kbd> ${action} ${this.trio ? '<span class="gap"></span> <kbd>p</kbd> learner trio ' : ''}${done ? '<span class="gap"></span> <kbd>y</kbd> yank ' : ''}<span class="gap"></span> <kbd>m</kbd> month ${SCROLL_KEYS}<span class="gap"></span> <kbd>q</kbd> back</div>
      </div>`;
    this.countdownAt = -1;
    this.tickCountdown();
    this.markScrolls();
  }

  /** Big text on a small window outgrows the hub: its middle scrolls with j and k, and the legend then says so. */
  private markScrolls() {
    const main = this.root.querySelector('.kh-main');
    this.root.querySelector('.kata-hub')?.classList.toggle('scrolls', !!main && main.scrollHeight > main.clientHeight + 1);
  }

  private scroll(dir: 1 | -1) {
    const main = this.root.querySelector('.kh-main');
    if (main) main.scrollTop += dir * Math.max(40, main.clientHeight * 0.4);
  }

  private card(kata: DailyKata, p: Puzzle, i: number, r: KataResult | null, up: boolean): string {
    const what = p.source === 'golf' ? 'golf hole' : p.source === 'reach' ? 'reach' : `forged · level ${kata.levels[i] ?? '?'}`;
    let body: string;
    if (!r) body = `<div class="kc-big">${parOf(p)}</div><div class="kc-sub">par${up ? ' · up next' : ''}</div>`;
    else if (!r.solved) body = `<div class="kc-big dnf">×</div><div class="kc-sub">given up · ${fmtTime(r.ms)}</div>`;
    else {
      const cls = r.keys < r.par ? 'under' : r.keys === r.par ? 'par' : 'over';
      body = `<div class="kc-big ${cls}">${r.keys}<small>/${r.par}</small></div><div class="kc-sub">keys · ${fmtTime(r.ms)}</div>`;
    }
    const needs = kataNeeds(p)
      .map((n) => `<kbd class="${n.ids.some((id) => this.unmet.has(id)) ? 'new' : ''}">${esc(n.keys)}</kbd>`)
      .join('');
    return `<div class="kh-card${r ? ' played' : ''}${up ? ' up' : ''}">
      <div class="kc-slot">${SLOTS[i]}</div>
      <div class="kc-what">${esc(what)}</div>
      ${r ? `<div class="kc-title">${esc(p.title)}</div>` : '<div class="kc-title hidden">?</div>'}
      ${body}
      ${needs ? `<div class="kc-needs"><span>needs</span>${needs}</div>` : ''}
    </div>`;
  }

  private shareHtml(kata: DailyKata, streak: number): string {
    return `<div class="kh-share">
      <div class="kh-share-head"><span class="lbl">share</span><kbd>y</kbd> yanks the line to your clipboard. It gives nothing away.</div>
      <div class="share-line">${esc(this.shareText(kata, streak))}</div>
    </div>`;
  }

  private shareText(kata: DailyKata, streak: number): string {
    return shareLine(kata.no, this.today, streak, kata.pool);
  }

  /** `y` once the day is played: the share line goes to the clipboard, as yy would put it in a register. */
  private yank() {
    const kata = this.kata;
    if (!kata || nextSlot(this.today) !== -1) return;
    const line = this.shareText(kata, streakOn(this.book, this.day));
    void yankText(line).then((ok) => {
      audio.sfx(ok ? 'menuSelect' : 'locked');
      this.toasts.show(ok ? YANKED : NOT_YANKED);
    });
  }

  /* ---------- the month ---------- */

  private drawMonth() {
    const m = monthGrid(this.book, this.month.year, this.month.month, this.day);
    const head = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => `<div class="km-wd">${d}</div>`).join('');
    const cells = m.weeks.flat().map(monthCellHtml).join('');
    const first = monthOf(FIRST_DAY);
    const atFirst = this.month.year === first.year && this.month.month === first.month;
    const now = monthOf(this.day);
    const atNow = this.month.year === now.year && this.month.month === now.month;
    this.root.innerHTML = `
      <div class="kata-hub kata-month">
        <div class="kh-head">
          <div>
            <div class="kicker">Daily Kata · calendar</div>
            <h1>${esc(m.title)}</h1>
          </div>
          <div class="kh-side"><span class="km-nav${atFirst ? ' off' : ''}"><kbd>h</kbd> earlier</span><span class="km-nav${atNow ? ' off' : ''}"><kbd>l</kbd> later</span></div>
        </div>
        <div class="kh-main">
          <div class="km-grid">${head}${cells}</div>
          <div class="km-stats"><span><b>${m.played}</b> days played</span><span><b>${m.perfect}</b> all at par</span><span><b>${m.solved}</b> katas solved</span></div>
          <div class="km-key"><span class="ks-cell perfect"><i></i></span>all at par <span class="ks-cell done"><i></i></span>played <span class="ks-cell partial"><i></i></span>part played <span class="ks-cell failed"><i></i></span>none solved <span class="ks-cell missed"><i></i></span>missed</div>
        </div>
        <div class="gl-foot"><kbd>h</kbd><kbd>l</kbd> month <span class="gap"></span> <kbd>m</kbd> back to today ${SCROLL_KEYS}<span class="gap"></span> <kbd>q</kbd> close</div>
      </div>`;
    this.markScrolls();
  }

  /** Move the calendar a month, never before the first kata or past this month. */
  private shiftMonth(dir: -1 | 1) {
    const d = new Date(Date.UTC(this.month.year, this.month.month + dir, 1));
    const next = { year: d.getUTCFullYear(), month: d.getUTCMonth() };
    const key = (x: { year: number; month: number }) => x.year * 12 + x.month;
    if (key(next) < key(monthOf(FIRST_DAY)) || key(next) > key(monthOf(this.day))) {
      audio.sfx('locked');
      return;
    }
    this.month = next;
    audio.sfx('menuMove');
    this.draw();
  }

  /** "next kata in 5h 12m", refreshed once a minute. */
  private tickCountdown() {
    const left = (this.day + 1) * DAY_MS - Date.now();
    const min = Math.max(0, Math.ceil(left / 60_000));
    if (min === this.countdownAt) return;
    this.countdownAt = min;
    const span = this.root.querySelector('.kh-next');
    if (span) span.textContent = `next kata in ${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m`;
  }

  private play() {
    const kata = this.kata;
    if (!kata) return;
    const rec = this.today;
    const slot = nextSlot(rec);
    const practice = slot === -1;
    const day = this.day;
    const back = (fresh: boolean) => this.app.game.go(new DailyScene(this.app, { fresh }), 'fade');
    this.app.game.go(
      new PuzzleRunner(this.app, {
        source: 'daily',
        heading: `Daily Kata #${kata.no}${practice ? ' · practice' : ''}`,
        puzzles: kata.puzzles,
        labels: SLOTS,
        startAt: practice ? 0 : slot,
        badge: DIFFICULTY_INFO[rules().difficulty].name,
        backdrop: 'dawn',
        practice,
        ...(practice
          ? {}
          : {
              onBegin: (i: number, p: Puzzle) => markBegun({ day, slot: i, par: parOf(p) }),
              onResult: (i: number, r: PuzzleResult) => {
                saveBook(withResult(loadBook(), day, i, toKata(r)));
                clearBegun();
                // new achievements (a streak, a perfect day), after the result card's verdict sound
                this.app.noteAchievements(1000);
              },
            }),
        onDone: () => back(!practice),
        onQuit: () => back(false),
      }),
      'iris',
    );
  }

  /** A learner's trio: today's pool, only keys already met, played as practice (nothing recorded to the Daily). */
  private playTrio() {
    const kata = this.kata;
    const trio = this.trio;
    if (!kata || !trio) return;
    const back = () => this.app.game.go(new DailyScene(this.app), 'fade');
    this.app.game.go(
      new PuzzleRunner(this.app, {
        source: 'daily',
        heading: `Daily Kata #${kata.no} · learner trio (practice)`,
        puzzles: trio,
        labels: SLOTS,
        badge: DIFFICULTY_INFO[rules().difficulty].name,
        backdrop: 'dawn',
        practice: true,
        onDone: back,
        onQuit: back,
      }),
      'iris',
    );
  }

  key(tok: string, repeat = false) {
    if (this.app.game.busy) return;
    if (tok === 'j' || tok === '<Down>' || tok === 'k' || tok === '<Up>') return this.scroll(tok === 'j' || tok === '<Down>' ? 1 : -1);
    if (this.view === 'month') {
      if (tok === 'h' || tok === '[' || tok === '<Left>') this.shiftMonth(-1);
      else if (tok === 'l' || tok === ']' || tok === '<Right>') this.shiftMonth(1);
      else if (!repeat && (tok === 'm' || tok === 'q' || tok === '<Esc>')) {
        audio.sfx('menuBack');
        this.view = 'hub';
        this.draw();
      }
      return;
    }
    if (repeat) return;
    if (tok === '<CR>' || tok === ' ' || tok === 'l') {
      audio.sfx('menuSelect');
      this.play();
    } else if (tok === 'p' && this.trio) {
      audio.sfx('menuSelect');
      this.playTrio();
    } else if (tok === 'y') {
      this.yank();
    } else if (tok === 'm') {
      audio.sfx('menuSelect');
      this.view = 'month';
      this.month = monthOf(this.day);
      this.draw();
    } else if (tok === 'q' || tok === '<Esc>' || tok === 'h') {
      audio.sfx('menuBack');
      this.app.title();
    }
  }

  update(dt: number) {
    this.backdrop.update(dt);
    const now = utcDay(new Date());
    // midnight UTC passed while the hub was open: a new kata is set
    if (now !== this.day) this.fetch(now);
    else this.tickCountdown();
  }

  render(ctx: CanvasRenderingContext2D, w: number, h: number) {
    this.backdrop.draw(ctx, w, h, getSettings().calm);
  }
}

function cellHtml(c: StripCell): string {
  const d = new Date(c.day * DAY_MS);
  return `<div class="ks-cell ${c.state}${c.today ? ' today' : ''}"><i></i><span>${d.getUTCDate()}</span></div>`;
}

function monthCellHtml(c: MonthCell | null): string {
  if (!c) return '<div class="km-cell pad"></div>';
  const marks = c.marks && c.state !== 'future' ? `<span class="km-marks">${esc(c.marks)}</span>` : '';
  return `<div class="km-cell ${c.state}${c.today ? ' today' : ''}"><span class="km-date">${c.date}</span>${marks}</div>`;
}

/** The week against par: seven days, the keys over the solved katas, and the best day. */
function weekHtml(w: WeekSummary, pool: number): string {
  const days = w.days
    .map((d) => `<div class="kw-day ${d.state}"><span>${weekdayShort(d.day).slice(0, 2)}</span><b>${d.state === 'future' || d.state === 'void' ? '' : esc(d.marks)}</b></div>`)
    .join('');
  const over = w.keys - w.par;
  const keys = w.solved ? `<div><b class="${over <= 0 ? 'gold' : ''}">${w.keys}<small>/${w.par}</small></b><span>keys against par</span></div>` : '<div><b>–</b><span>keys against par</span></div>';
  const best = w.best ? `<div><b>${weekdayShort(w.best.day)}</b><span>best day${w.best.over ? ` · ${w.best.over > 0 ? '+' : ''}${w.best.over}` : ' · at par'}</span></div>` : '<div><b>–</b><span>best day</span></div>';
  const line = w.daysPlayed ? `<div class="share-line kw-line">${esc(weekLine(w, pool))}</div>` : '';
  return `<div class="kh-week">
      <div class="kw-head"><span class="lbl">this week</span>${w.daysPlayed} of 7 days played</div>
      <div class="kw-body">
        <div class="kw-days">${days}</div>
        <div class="kw-stats"><div><b>${w.solved}<small>/${w.played}</small></b><span>solved</span></div>${keys}${best}</div>
      </div>
      ${line}
    </div>`;
}
