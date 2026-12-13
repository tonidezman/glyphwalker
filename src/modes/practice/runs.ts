/**
 * The ways Practice plays rounds: a Drill of one skill, a timed Review of what is due, a Speed kata of five
 * reps against the clock, and the expert Placement trial. The scene plays each round; a run picks what
 * comes next, judges each finished round and writes the summary.
 */
import { esc } from '../../core/util';
import { judgeKata, KATA_REPS, repClean, repTarget, secondsText, settleKata, type KataOutcome, type Rep } from '../../learn/kata';
import type { Change } from '../../learn/ledger';
import { beltResults, FAMILY_NAMES, finishPlacement, nextProbe, PLACEMENT_SECONDS, tryLimit, tryPassed, type Attempt, type Probe } from '../../learn/placement';
import { BELTS, beltOf, skillById } from '../../learn/skills';
import { drillable } from './deck';

/** A Review lasts this long; the rounds in it are untimed. */
export const REVIEW_SECONDS = 240;

export type Kind = 'drill' | 'review' | 'kata' | 'placement';

/** A finished round, as the scene measured it. */
export interface Outcome {
  skill: string;
  solved: boolean;
  assisted: boolean;
  keys: number;
  par: number;
  /** Milliseconds from the round appearing to its end. */
  ms: number;
  /** The drilled skill was in the keys; the round was clean with it. */
  used: boolean;
  clean: boolean;
  points: number;
}

/** The round on screen, for the kicker. */
export interface Live {
  round: number;
  /** Milliseconds since the round appeared. */
  elapsed: number;
  par: number;
  finished: boolean;
}

export interface Summary {
  label: string;
  title: string;
  stats: [value: string, label: string][];
  /** Extra HTML under the stats. */
  body: string;
  /** Stage changes the run itself made (beyond its rounds'). */
  changes: Change[];
  /** What r does on the summary. */
  again: string;
}

/** "3:12 left", "time's up: finish this one". */
export function clockLine(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return s > 0 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} left` : "time's up: finish this one";
}

export abstract class Run {
  abstract readonly kind: Kind;
  readonly played: Outcome[] = [];
  /** Seconds left on the clock that ends the run (null: no clock). It runs only while a round is unsolved. */
  clock: number | null = null;
  /** Where the next challenge should come from first (undefined: the deck alternates). */
  readonly prefer: 'forge' | 'drill' | undefined = undefined;
  /** The kicker shows a running time while a round is up. */
  readonly live: boolean = false;
  /** :n counts as a miss even before a key is typed (a kata or a placement can't be cherry-picked). */
  readonly strict: boolean = false;

  /** The next skill to deal, or null when the run is over. */
  abstract next(seed: number): string | null;
  abstract kicker(r: Live): string;

  /** Fold a finished round in; returns HTML lines for its result. */
  settle(o: Outcome): string[] {
    this.played.push(o);
    return [];
  }

  abstract summary(): Summary;

  points(): number {
    return this.played.reduce((n, p) => n + p.points, 0);
  }

  protected stats(): [string, string][] {
    return [
      [String(this.played.length), 'rounds'],
      [String(this.played.filter((p) => p.clean).length), 'clean'],
      [String(this.points()), 'points'],
    ];
  }
}

export class DrillRun extends Run {
  readonly kind = 'drill';
  constructor(readonly skill: string) {
    super();
  }
  next(): string | null {
    return this.skill;
  }
  kicker(r: Live): string {
    return `Drill · ${beltOf(skillById(this.skill)!.belt).name} belt · round ${r.round}`;
  }
  summary(): Summary {
    return { label: 'Drill', title: `${esc(skillById(this.skill)!.name)} drilled`, stats: this.stats(), body: '', changes: [], again: 'drill again' };
  }
}

/** What a timed session is called: a review of what is due, a revisit of met skills, or a preview of new ones. */
const SESSION_NAME: Record<ReviewRun['mode'], string> = { review: 'Review', revisit: 'Revisit', preview: 'Preview' };

export class ReviewRun extends Run {
  readonly kind = 'review';
  private turn = 0;
  constructor(
    readonly plan: readonly string[],
    /** Nothing due makes it a revisit of met skills, nothing met a preview (see reviewSession). */
    readonly mode: 'review' | 'revisit' | 'preview' = 'review',
  ) {
    super();
    this.clock = REVIEW_SECONDS;
  }
  next(): string | null {
    if ((this.clock ?? 0) <= 0 || !this.plan.length) return null;
    return this.plan[this.turn++ % this.plan.length];
  }
  kicker(r: Live): string {
    const s = this.clock ?? 0;
    return `${SESSION_NAME[this.mode]} · <b class="${s > 0 && s <= 30 ? 'low' : ''}">${clockLine(s)}</b> · round ${r.round}`;
  }
  summary(): Summary {
    const name = SESSION_NAME[this.mode];
    return { label: name, title: `${name} complete`, stats: this.stats(), body: '', changes: [], again: `${name.toLowerCase()} again` };
  }
}

/** Five timed reps of one transferred skill: beat the target over all five to make it automatic. */
export class KataRun extends Run {
  readonly kind = 'kata';
  readonly live = true;
  readonly strict = true;
  private result: KataOutcome | null = null;
  constructor(readonly skill: string) {
    super();
  }
  private reps(): Rep[] {
    return this.played.map((p) => ({ par: p.par, keys: p.keys, ms: p.ms, solved: p.solved, assisted: p.assisted }));
  }
  next(): string | null {
    return this.played.length < KATA_REPS ? this.skill : null;
  }
  kicker(r: Live): string {
    const target = repTarget(r.par);
    const over = r.elapsed > target;
    return `Speed kata · rep ${Math.min(r.round, KATA_REPS)} of ${KATA_REPS} · <b class="${over ? 'low' : ''}">${secondsText(r.elapsed)}</b> / ${secondsText(target)}`;
  }
  settle(o: Outcome): string[] {
    super.settle(o);
    const rep = this.reps()[this.played.length - 1];
    const v = judgeKata(this.reps());
    const pace = `rep ${this.played.length}: <b>${secondsText(o.ms)}</b> against ${secondsText(repTarget(o.par))}`;
    const total = `total ${secondsText(v.ms)} of ${secondsText(v.target)}`;
    const note = !repClean(rep) ? ' <span class="dim">(not clean: this kata can no longer pass)</span>' : '';
    return [`<div class="pr-line"><span class="lbl">kata</span>${pace} · ${total}${note}</div>`];
  }
  summary(): Summary {
    this.result ??= settleKata(this.skill, this.reps(), Date.now());
    const { verdict: v, promoted, best, improved } = this.result;
    const name = esc(skillById(this.skill)!.name);
    const title = v.passed ? `${name}: kata passed` : v.reps < KATA_REPS ? `${name}: kata stopped` : `${name}: kata missed`;
    const lines = [
      v.passed
        ? `<p>All ${KATA_REPS} reps clean, ${secondsText(v.target - v.ms)} under the target.${improved ? ' A new best!' : ''}</p>`
        : `<p class="dim">Five clean reps (no help, within par) in ${secondsText(v.target)} or less pass a kata.</p>`,
    ];
    if (promoted) lines.push('<p>It is <b>automatic</b> now.</p>');
    return {
      label: 'Speed kata',
      title,
      stats: [
        [secondsText(v.ms), 'time'],
        [secondsText(v.target), 'target'],
        [`${v.clean}/${KATA_REPS}`, 'clean reps'],
        [best ? secondsText(best) : '-', 'best'],
      ],
      body: lines.join(''),
      changes: promoted ? [promoted] : [],
      again: 'kata again',
    };
  }
}

const VERDICT_LINE = { passed: 'placed', partial: 'in part', failed: 'not yet', untested: 'untried' } as const;

/** The expert placement trial (src/learn/placement.ts): belts in order, about ten minutes. */
export class PlacementRun extends Run {
  readonly kind = 'placement';
  readonly prefer = 'forge';
  readonly live = true;
  readonly strict = true;
  readonly attempts: Attempt[] = [];
  private probe: Probe | null = null;
  /** Skills the finished trial raised (set once, when the summary is first drawn). */
  private raised: Change[] | null = null;
  constructor() {
    super();
    this.clock = PLACEMENT_SECONDS;
  }
  next(seed: number): string | null {
    if ((this.clock ?? 0) <= 0) return null;
    this.probe = nextProbe(this.attempts, drillable, seed);
    return this.probe?.skill ?? null;
  }
  kicker(r: Live): string {
    const belt = this.probe ? beltOf(this.probe.belt).name : '';
    const limit = tryLimit(r.par);
    const s = this.clock ?? 0;
    return `Placement · ${belt} belt · <b class="${s > 0 && s <= 60 ? 'low' : ''}">${clockLine(s)}</b> · <b class="${r.elapsed > limit ? 'low' : ''}">${secondsText(r.elapsed)}</b> / ${secondsText(limit)}`;
  }
  settle(o: Outcome): string[] {
    super.settle(o);
    const p = this.probe;
    if (!p) return [];
    const passed = tryPassed(o);
    this.attempts.push({ ...p, passed });
    const why = passed ? '' : !o.solved ? ' (unsolved)' : o.assisted ? ' (with help)' : o.keys > o.par ? ' (over par)' : ' (over time)';
    return [`<div class="pr-line"><span class="lbl${passed ? '' : ' err'}">${passed ? 'passed' : 'missed'}</span>${beltOf(p.belt).name} belt, ${esc(FAMILY_NAMES[p.family] ?? p.family)}${why}</div>`];
  }
  summary(): Summary {
    this.raised ??= this.attempts.length ? finishPlacement(this.attempts, Date.now()).changes : [];
    const results = beltResults(this.attempts);
    const rows = results
      .map((r) => {
        const b = BELTS[r.belt - 1];
        const fams = r.verdict === 'partial' || r.verdict === 'failed' ? r.passed.map((f) => FAMILY_NAMES[f] ?? f).join(', ') : '';
        return `<li class="pl-${r.verdict}" style="--belt:${b.color}"><span class="sw"></span><b>${b.name}</b><span class="v">${VERDICT_LINE[r.verdict]}</span><small>${esc(fams)}</small></li>`;
      })
      .join('');
    const raised = this.raised.length;
    const done = this.attempts.length && nextProbe(this.attempts, drillable, 0) === null;
    return {
      label: 'Placement',
      title: this.attempts.length ? (done ? 'Placement complete' : 'Placement ended') : 'Placement stopped',
      stats: [
        [String(this.attempts.length), 'challenges'],
        [String(this.attempts.filter((a) => a.passed).length), 'passed'],
        [String(raised), 'skills raised'],
      ],
      body: `<ul class="pr-placed">${rows}</ul><p class="dim">Placed skills count as practised. Nothing is ever lowered.</p>`,
      changes: this.raised,
      again: 'try again',
    };
  }
}
