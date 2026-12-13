import { esc } from '../core/util';
import type { GolfRules } from '../rules';
import { keycaps, tipHtml } from '../ui/widgets';
import { parseKeys } from '../vim';
import type { Hole } from './holes';
import { MEDAL_LABEL, meetsClear, type Medal, type MedalLine } from './medals';

export interface CardData {
  hole: Hole;
  line: MedalLine;
  golf: GolfRules;
  /** Keystrokes plus any bell strokes. */
  strokes: number;
  bells: number;
  medal: Medal;
  /** The full solution was shown during this visit: the medal is hollow and nothing is recorded. */
  assisted: boolean;
  best: number | undefined;
  improved: boolean;
  log: string[];
  canRetry: boolean;
  single: boolean;
  /** The course this solve opened, if any. */
  opened: string | null;
  /** The new daily streak, when this was today's daily hole. */
  streak: number | null;
  /** The habit coach's tip on the keys typed ("jjjj: try 4j"), when there is one and the tee allows it. */
  coach?: string | null;
  /** The best on this tee before this run, for you vs your best vs par. */
  prev?: number;
  /** The keys of that best run (its ghost), when they were kept. */
  ghost?: string[] | null;
  /** Club Rules: the rule this run was played under. */
  rule?: string | null;
}

/** Keys a card's key row shows at most (as the puzzle runner's card does): a long attempt keeps its end. */
export const CARD_KEYS = 48;

/** A key row's keycaps: the last CARD_KEYS keys, after an ellipsis when there were more. */
const lastKeys = (keys: string[]) => (keys.length > CARD_KEYS ? `<span class="more">…</span>${keycaps(keys.slice(-CARD_KEYS))}` : keycaps(keys));

/** The medal lines in words, e.g. "gold ≤ 7 · silver ≤ 9". */
export function linesText(l: MedalLine): string {
  return `${l.ace !== null ? `ace ≤ ${l.ace} · ` : ''}gold ≤ ${l.par} · silver ≤ ${l.silver}`;
}

function verdict(d: CardData): string {
  const { line, strokes } = d;
  const par = `<div class="r-keys"><span class="lbl">par solution</span>${keycaps(parseKeys(d.hole.solution), 'hint')}</div>`;
  if (d.assisted) return `<p>You saw the solution, so this one does not count. Come back later and play it from memory.</p>`;
  if (line.ace !== null && strokes < line.ace) return `<p>Shorter than the best route we know of. That one deserves a screenshot.</p>`;
  if (d.medal === 'ace') return `<p>An ace: you matched the sneakiest known route.</p>${par}`;
  if (strokes < line.par) return `<p>Under par: shorter than the course's own solution.</p>${par}`;
  if (d.medal === 'gold') return line.ace !== null ? `<p>Par. There is an ace in ${line.ace}, if you dare.</p>${par}` : par;
  const how = d.golf.hints === 'none' ? (meetsClear(d.medal, d.golf.clearWith, line) ? '' : stuck(d)) : ' Peek with <kbd>:hint</kbd> during the hole.';
  return `<p>There is a way in <b>${line.par}</b>.${d.canRetry ? ' Press <kbd>r</kbd> to try again.' : ''}${how}</p>`;
}

/** A tee without hints that asks for more than this medal: what clears the hole, and where help is kept. */
function stuck(d: CardData): string {
  const c = d.golf.clearWith;
  const need = c === 'any' ? 'Any solve' : c === 'ace' ? (d.line.ace === null ? 'Gold' : 'An ace') : MEDAL_LABEL[c];
  const tee = esc(d.golf.tee);
  return ` ${need} clears a hole on the ${tee} tee; if you are stuck, the Club tee (Medium) has <kbd>:hint</kbd>, and your ${tee} bests stay here.`;
}

/** You, your best before this run, and par, as bars on one scale. */
export function versusHtml(strokes: number, prev: number | undefined, par: number, improved = false): string {
  const max = Math.max(strokes, prev ?? 0, par, 1);
  const bar = (cls: string, label: string, n: number | undefined, tag = '') =>
    `<div class="vs ${cls}"><span>${label}</span><div class="track"><i style="width:${n === undefined ? 0 : Math.max(4, Math.round((n / max) * 100))}%"></i></div><b>${n ?? '–'}</b>${tag}</div>`;
  return `<div class="r-vs">${bar('you', 'you', strokes, improved ? '<em>new best</em>' : '')}${bar('best', 'your best', prev)}${bar('par', 'par', par)}</div>`;
}

export function cardHtml(d: CardData): string {
  const cls = d.assisted ? 'assisted' : d.medal;
  const bells = d.bells ? `<div class="r-bells">${d.bells} of them bell strokes</div>` : '';
  const extra = [
    d.opened ? `<div class="r-open"><span class="lbl">course open</span>${esc(d.opened)}</div>` : '',
    d.streak !== null ? `<div class="r-open"><span class="lbl">daily</span>streak ${d.streak}</div>` : '',
  ].join('');
  const next = d.single ? 'back to the world' : 'next hole';
  // the old best run is worth showing when this one did not replace it
  const ghost = d.ghost && d.ghost.length && !d.improved ? `<div class="r-keys ghost"><span class="lbl">your best run</span>${lastKeys(d.ghost)}</div>` : '';
  return `
    <div class="r-card golf-done ${cls}">
      <div class="big-medal ${d.medal}${d.assisted ? ' assisted' : ''}"><i></i></div>
      <h2>${d.assisted ? 'Solved with help' : MEDAL_LABEL[d.medal]}</h2>
      <div class="r-tee">${esc(d.golf.tee)} tee${d.rule ? ` · ${esc(d.rule)}` : ''}</div>
      <div class="r-body">
        ${versusHtml(d.strokes, d.prev, d.line.par, d.improved)}${bells}
        <div class="r-lines">${linesText(d.line)}</div>
        ${extra}
        <div class="r-keys"><span class="lbl">you typed</span>${lastKeys(d.log)}</div>
        ${ghost}
        ${d.coach && !d.assisted ? `<div class="r-tip"><span class="lbl">coach</span>${tipHtml(d.coach)}</div>` : ''}
        ${verdict(d)}
      </div>
      <div class="card-foot">${d.canRetry ? '<kbd>r</kbd> retry <span class="gap"></span> ' : ''}<kbd>⏎</kbd> ${next} <span class="gap"></span> <kbd>q</kbd> ${d.single ? 'leave' : 'hole list'}<span class="r-scrollkeys"> <span class="gap"></span> <kbd>j</kbd><kbd>k</kbd> scroll</span></div>
    </div>`;
}
