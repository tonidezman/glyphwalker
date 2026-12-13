/**
 * A puzzle is one edit or reach challenge as the Daily Kata and the Gauntlet's puzzle nodes play it:
 * a battle challenge or a golf hole, normalised. Pure (no DOM), so the tests replay every solution.
 */
import type { Challenge } from '../../battle/challenges';
import type { Hole } from '../../golf/holes';
import { parseKeys, Vim, type Pos } from '../../vim';
import { refusal } from './deny';

export interface Puzzle {
  /** Stable id (the challenge's or the hole's), for records. */
  id: string;
  kind: 'edit' | 'reach';
  title: string;
  /** What to do, in a sentence. */
  prompt: string;
  text: string;
  cursor: Pos;
  /** edit: the text to produce */
  target?: string;
  /** reach: the cell to put the cursor on */
  goal?: Pos;
  /** The par solution in Vim key notation; par is its length. */
  solution: string;
  /** A strictly shorter known solution, when there is one. */
  best?: string;
  skills?: readonly string[];
  /** Where it came from: a forged challenge, a hand-written bank item, a golf hole or a generated reach. */
  source: 'forge' | 'bank' | 'golf' | 'reach';
}

export interface PuzzleResult {
  id: string;
  solved: boolean;
  /** Keys that count (free keys and host commands such as `:skip` excluded). */
  keys: number;
  par: number;
  /** Milliseconds from the buffer appearing to the solve (or to giving up). */
  ms: number;
  /** Every key typed, for the card. */
  log: string[];
}

export type Verdict = 'under' | 'par' | 'over' | 'dnf';

export function fromChallenge(ch: Challenge, title: string): Puzzle {
  // forged ids are `forge:…` or versioned `forge@2:…`
  const source: Puzzle['source'] = ch.kind === 'reach' ? 'reach' : /^forge[:@]/.test(ch.id ?? '') ? 'forge' : 'bank';
  return {
    id: ch.id ?? `${ch.kind}:${ch.text.length}:${ch.solution}`,
    kind: ch.kind,
    title,
    prompt: ch.kind === 'reach' ? 'Put the cursor on the marked cell.' : ch.prompt,
    text: ch.text,
    cursor: { ...ch.cursor },
    ...(ch.target !== undefined ? { target: ch.target } : {}),
    ...(ch.goal ? { goal: { ...ch.goal } } : {}),
    solution: ch.solution,
    ...(ch.best ? { best: ch.best } : {}),
    ...(ch.skills ? { skills: [...ch.skills] } : {}),
    source,
  };
}

export function fromHole(h: Hole): Puzzle {
  return {
    id: `golf:${h.id}`,
    kind: 'edit',
    title: h.name,
    prompt: h.blurb,
    text: h.start,
    cursor: { ...(h.cursor ?? { row: 0, col: 0 }) },
    target: h.target,
    solution: h.solution,
    ...(h.best ? { best: h.best } : {}),
    source: 'golf',
  };
}

export const parOf = (p: Puzzle): number => parseKeys(p.solution).length;

/** A fresh engine on the puzzle's start (reach puzzles are read-only, as in battle). */
export const startVim = (p: Puzzle): Vim => new Vim({ text: p.text, cursor: p.cursor, readonly: p.kind === 'reach' });

/** Has the player done what the puzzle asks? Only in Normal mode: a half-typed insert is not a solve. */
export function isSolved(p: Puzzle, v: Vim): boolean {
  if (v.mode !== 'normal' || v.pending !== '') return false;
  if (p.kind === 'reach') return !!p.goal && v.cursor.row === p.goal.row && v.cursor.col === p.goal.col;
  return v.getText() === p.target;
}

/** Do these keys, typed from the start without a bell, solve the puzzle? (Tests replay every solution.) */
export function solves(p: Puzzle, keys: string): boolean {
  const v = startVim(p);
  for (const k of parseKeys(keys)) if (v.feed(k).bell) return false;
  return isSolved(p, v);
}

/**
 * Would typing `keys` press one of `deny` where it starts a command, or a key or command line that does the same
 * (where the runner refuses it under a blot or a trial's policy; see deny.ts)?
 */
export function pressesDenied(p: { text: string; cursor: Pos; kind: 'edit' | 'reach' }, keys: string | readonly string[], deny: readonly string[]): boolean {
  if (!deny.length) return false;
  const v = new Vim({ text: p.text, cursor: p.cursor, readonly: p.kind === 'reach' });
  for (const k of typeof keys === 'string' ? parseKeys(keys) : keys) {
    if (refusal(deny, v, k)) return true;
    v.feed(k);
  }
  return false;
}

export function verdictOf(r: Pick<PuzzleResult, 'solved' | 'keys' | 'par'>): Verdict {
  if (!r.solved) return 'dnf';
  return r.keys < r.par ? 'under' : r.keys === r.par ? 'par' : 'over';
}

export const VERDICT_TEXT: Record<Verdict, string> = { under: 'Under par!', par: 'Par', over: 'Over par', dnf: 'Given up' };

/** 72_400 ms -> "1:12"; an hour or more -> "1:02:03". */
export function fmtTime(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const pad = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}
