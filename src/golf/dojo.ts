import { esc } from '../core/util';
import type { GolfRules } from '../rules';
import { RULE_CARDS, ruleHole, type RuleCard } from './club';
import { COURSES, HOLES, type Hole } from './holes';
import type { Medal } from './medals';
import { medalLine } from './medals';
import { clearedCount, courseOpen, holeCleared, holeMedal, ruleRowCleared, ruleRowMedal, ruleRowOpen, type Bests, type Reached } from './progress';

/** The Dojo's left column, top to bottom: the Daily hole, the courses, then the Club Rules cards. */
export type DojoRow = { kind: 'daily' } | { kind: 'course'; index: number } | { kind: 'card'; card: RuleCard };

export function dojoRows(): DojoRow[] {
  return [{ kind: 'daily' }, ...COURSES.map((_, index) => ({ kind: 'course' as const, index })), ...RULE_CARDS.map((card) => ({ kind: 'card' as const, card }))];
}

/** Everything the hole list needs to draw itself. `row` indexes dojoRows(); `bests` are the current tee's. */
export interface DojoState {
  row: number;
  hole: number;
  bests: Bests;
  golf: GolfRules;
  /** The adventure's lands set foot in: each of the Undertext's courses opens once its own is (see courseOpen). */
  reached?: Reached;
  daily: { hole: Hole; streak: number; longest: number; doneToday: boolean };
  note: string;
}

export const CLEAR_WORDS: Record<GolfRules['clearWith'], string> = {
  any: 'any medal',
  silver: 'silver or better',
  gold: 'gold or better',
  ace: 'an ace (gold where a hole has none)',
};

const medalDot = (m: Medal | null) => `<span class="medal ${m ?? 'none'}"></span>`;

/** Par is a secret on tees that hide it, until the hole has been finished once. */
export function parLabel(h: Hole, bests: Bests, golf: GolfRules): string {
  return golf.showPar || bests[h.id] !== undefined ? String(medalLine(h).par) : '?';
}

function holeCard(h: Hole, i: number, s: DojoState, sel: boolean): string {
  const m = holeMedal(h, s.bests);
  const cleared = holeCleared(h, s.bests, s.golf.clearWith);
  return `<div class="gl-card${sel ? ' sel' : ''}${cleared ? ' cleared' : ''}">
    <div class="num">${i + 1}</div>
    <div class="info"><div class="t">${esc(h.name)}</div><div class="d">${esc(h.blurb)}</div></div>
    <div class="score">${medalDot(m)}<span>${s.bests[h.id] ?? '–'} / ${parLabel(h, s.bests, s.golf)}</span></div>
  </div>`;
}

function coursePane(index: number, s: DojoState): string {
  const c = COURSES[index];
  const open = courseOpen(index, s.bests, s.golf.clearWith, s.reached);
  const or = c.region ? `, or reach <b>${esc(c.region.name)}</b> in the adventure,` : '';
  const lock = open
    ? ''
    : `<div class="dp-lock"><span class="lbl">locked</span>Clear every hole of <b>${esc(COURSES[index - 1].name)}</b> with ${CLEAR_WORDS[s.golf.clearWith]}${or} to open it.</div>`;
  return `<div class="dp-head"><h2>${esc(c.name)}</h2><p>${esc(c.theme)}</p></div>
    <div class="gl-grid${open ? '' : ' locked'}">${c.holes.map((h, i) => holeCard(h, i, s, i === s.hole)).join('')}</div>${lock}`;
}

function cardPane(card: RuleCard, s: DojoState): string {
  const rows = card.rows.map((row, i) => {
    const h = ruleHole(card, row);
    const open = ruleRowOpen(row, s.bests, s.golf.clearWith);
    const m = ruleRowMedal(card, row, s.bests);
    const cleared = ruleRowCleared(card, row, s.bests, s.golf.clearWith);
    const from = COURSES.find((c) => c.holes.some((x) => x.id === row.hole))!;
    return `<div class="gl-card rule${i === s.hole ? ' sel' : ''}${cleared ? ' cleared' : ''}${open ? '' : ' locked'}">
      <div class="num">${i + 1}</div>
      <div class="info"><div class="t">${esc(h.name)}</div><div class="d">${open ? esc(from.name) : `clear it in ${esc(from.name)} first`}</div></div>
      <div class="score">${medalDot(m)}<span>${s.bests[h.id] ?? '–'} / ${parLabel(h, s.bests, s.golf)}</span></div>
    </div>`;
  });
  const medals = card.rows.map((r) => ruleRowMedal(card, r, s.bests));
  const tally = (['ace', 'gold', 'silver', 'bronze'] as const).map((m) => `${medalDot(m)}${medals.filter((x) => x === m).length}`).join('');
  return `<div class="dp-head rules"><h2>${esc(card.name)} <span class="rule-badge">${esc(card.rule)}</span></h2><p>${esc(card.theme)}</p><div class="card-tally">${tally}</div></div>
    <div class="gl-grid rules">${rows.join('')}</div>
    <div class="dp-rules-note">Old holes, new rule: the keys it bans ring the bell and do nothing. A row opens once its hole is cleared.</div>`;
}

function dailyPane(s: DojoState): string {
  const d = s.daily;
  const from = COURSES.find((c) => c.holes.includes(d.hole))!;
  return `<div class="dp-head"><h2>Daily hole</h2><p>The same hole for everyone today, from any course, locked or not.</p></div>
    <div class="daily-card sel">
      <div class="from">${esc(from.name)}</div>
      <div class="t">${esc(d.hole.name)}</div>
      <div class="d">${esc(d.hole.blurb)}</div>
      <div class="score">${medalDot(holeMedal(d.hole, s.bests))}<span>${s.bests[d.hole.id] ?? '–'} / ${parLabel(d.hole, s.bests, s.golf)}</span></div>
    </div>
    <div class="streak"><b>${d.streak}</b><span>day streak</span><b>${d.longest}</b><span>longest</span></div>
    <p class="daily-msg">${d.doneToday ? 'Done for today. A new hole tees off tomorrow.' : 'Finish it today to keep the streak going.'}</p>`;
}

function listItem(r: DojoRow, i: number, s: DojoState): string {
  const sel = i === s.row ? ' sel' : '';
  if (r.kind === 'daily') {
    return `<li class="dc daily${sel}${s.daily.doneToday ? ' done' : ''}">
      <span class="dc-num">☀</span>
      <span class="dc-txt"><b>Daily hole</b><small>${s.daily.streak ? `streak ${s.daily.streak}` : esc(s.daily.hole.name)}</small></span>
      <span class="dc-mark"></span>
    </li>`;
  }
  if (r.kind === 'course') {
    const c = COURSES[r.index];
    const open = courseOpen(r.index, s.bests, s.golf.clearWith, s.reached);
    const n = clearedCount(c, s.bests, s.golf.clearWith);
    const state = !open ? ' locked' : n === c.holes.length ? ' done' : '';
    return `<li class="dc slim${sel}${state}">
      <span class="dc-num">${r.index + 1}</span>
      <span class="dc-txt"><b>${esc(c.name)}</b></span>
      <span class="dc-count">${open ? `${n}/${c.holes.length}` : '–'}</span>
      <span class="dc-mark"></span>
    </li>`;
  }
  const { card } = r;
  const n = card.rows.filter((row) => ruleRowCleared(card, row, s.bests, s.golf.clearWith)).length;
  const any = card.rows.some((row) => ruleRowOpen(row, s.bests, s.golf.clearWith));
  const state = !any ? ' locked' : n === card.rows.length ? ' done' : '';
  return `<li class="dc slim rule${sel}${state}">
    <span class="dc-num">♣</span>
    <span class="dc-txt"><b>${esc(card.name)}</b></span>
    <span class="dc-count">${any ? `${n}/${card.rows.length}` : '–'}</span>
    <span class="dc-mark"></span>
  </li>`;
}

export function dojoHtml(s: DojoState): string {
  const rows = dojoRows();
  const medals = HOLES.map((h) => holeMedal(h, s.bests));
  const count = (m: Medal) => medals.filter((x) => x === m).length;
  const items = rows.map((r, i) => (r.kind === 'card' && rows[i - 1].kind !== 'card' ? '<li class="dc-sep">Club Rules</li>' : '') + listItem(r, i, s)).join('');
  const at = rows[s.row];
  const pane = at.kind === 'daily' ? dailyPane(s) : at.kind === 'course' ? coursePane(at.index, s) : cardPane(at.card, s);
  return `
    <div class="golf-list dojo">
      <div class="gl-head">
        <div><h1>Golf Dojo</h1><p>Turn each buffer into its target in as few keystrokes as you can.</p></div>
        <div class="tally"><span class="tee-badge">${esc(s.golf.tee)} tee</span>${(['ace', 'gold', 'silver', 'bronze'] as const).map((m) => `${medalDot(m)}${count(m)}`).join('')}</div>
      </div>
      <div class="dojo-body">
        <div class="dojo-list"><ol class="dojo-courses">${items}</ol><div class="dl-cue up">▲</div><div class="dl-cue down">▼ more</div></div>
        <div class="dojo-pane">${pane}</div>
      </div>
      <div class="gl-note${s.note ? ' show' : ''}">${s.note}</div>
      <div class="gl-foot"><kbd>j</kbd><kbd>k</kbd> course <span class="gap"></span> <kbd>h</kbd><kbd>l</kbd> hole <span class="gap"></span> <kbd>⏎</kbd> play <span class="gap"></span> <kbd>q</kbd> back</div>
    </div>`;
}
