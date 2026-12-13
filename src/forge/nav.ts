/**
 * Natural navigation: the motions a competent user types to reach a place where a repair works.
 * Uniform-cost search over cursor states, by key count first and awkwardness second (aim with w or f
 * rather than walk with l, keep counts small). Every candidate is replayed through the engine, so a route
 * is only accepted when the whole solution, typed in one go from the start, produces the target.
 */
import { parseKeys, Vim, type Pos } from '../vim';
import type { Repair } from './ops';
import { typed } from './text';

export interface Vocab {
  /** Motions without a count. */
  motions: readonly string[];
  /** Motions that may also take a count from 2 to maxCount. */
  counted: readonly string[];
  maxCount: number;
  /** f t F T aimed at the repair site, optionally repeated with ; */
  find: boolean;
}

const BASIC = ['h', 'j', 'k', 'l', 'w', 'b', 'e', '0', '$'];
const MORE = ['W', 'B', 'E', 'ge', '^', 'gg', 'G'];
const HOPS = ['h', 'j', 'k', 'l', 'w', 'b', 'e'];

/**
 * Navigation by forge level: 1 the basics, 2 adds WORDs and line/file edges, 3 and up add f t F T ;
 * `row` stays on one line: the last few keys after a search or a jump has already found the line.
 */
export const VOCAB = {
  basic: { motions: BASIC, counted: HOPS, maxCount: 3, find: false },
  lines: { motions: [...BASIC, ...MORE], counted: [...HOPS, 'W', 'B', 'E'], maxCount: 5, find: false },
  full: { motions: [...BASIC, ...MORE], counted: [...HOPS, 'W', 'B', 'E'], maxCount: 5, find: true },
  row: { motions: ['h', 'l', 'w', 'b', 'e', 'W', 'B', 'E', 'ge', '0', '^', '$'], counted: ['h', 'l', 'w', 'b', 'e', 'W', 'B', 'E'], maxCount: 3, find: true },
} satisfies Record<string, Vocab>;

export const vocabFor = (level: number): Vocab => (level <= 1 ? VOCAB.basic : level === 2 ? VOCAB.lines : VOCAB.full);

/** One key always outweighs any amount of awkwardness. */
const UNIT = 64;
const AWKWARD: Record<string, number> = { h: 3, l: 3, W: 1, B: 1, E: 1, ge: 2, '^': 1, t: 1, F: 1, T: 2 };
const MAX_NAV_KEYS = 8;
/** Cells per row from which a chained repair's first step is tried (see leg()). */
const CHAIN_TRIES = 3;
/** Motions that never leave the line. */
const SIDEWAYS = new Set(['h', 'l', '0', '^', '$']);

export const repairKeys = (r: Repair): string => r.pre + typed(r.text ?? '') + (r.post ?? '');

/** Normal-mode command tokens of a repair (typed text excluded), for seals. */
export const repairCommands = (r: Repair): string[] => (r.commands ? [...r.commands] : [...parseKeys(r.pre), ...parseKeys(r.post ?? '')]);

/** Keys after which the next token is an argument (a find target, a register or mark name), not a command. */
const TAKES_ARG = /[ftFTrqm@"'`]$/;

/**
 * The Normal-mode command tokens of a whole solution, found by replaying it: text typed in Insert mode or on
 * the command line, and the arguments of f t F T r q @ " m ' `, are left out. Null when the keys ring the bell.
 */
export function commandsOf(text: string, cursor: Pos, keys: string): string[] | null {
  const v = new Vim({ text, cursor });
  const out: string[] = [];
  for (const k of parseKeys(keys)) {
    const typing = v.mode === 'insert' || v.mode === 'cmdline';
    const pending = v.pending;
    if (!typing && !(pending && TAKES_ARG.test(pending))) out.push(k);
    if (v.feed(k).bell) return null;
  }
  return out;
}

/** An operator as the engine names it (`d`, `gU`, `zf`, with a forced `v` or `V`): a motion may follow it. */
const OPERATOR_NAME = /^(?:[dcy<>=!]|g[~uU?qw@]|zf)[vV]?/;

/**
 * The motions a solution types, in order of first use, read off the engine's own command names: `t/D` types
 * `t`, `d$` and `$x` type `$`, `jdgg` types `j` and `gg`. A text object (`di{`), a doubled operator (`dd`),
 * text typed in Insert mode or on a command line, a register or mark name, and whatever a macro or the dot
 * replays are not motions typed. Null when the keys ring the bell.
 */
export function motionsOf(text: string, cursor: Pos, keys: string): string[] | null {
  const out = new Set<string>();
  const v = new Vim({
    text,
    cursor,
    onCommand: (e) => {
      if (e.kind === 'motion') out.add(e.name);
      else if (e.kind === 'operator') {
        const op = OPERATOR_NAME.exec(e.name)?.[0];
        const motion = op && e.name.slice(op.length);
        // dd, g~~, gUU: the doubled operator; diw, ca(: a text object
        if (motion && motion !== op[op.length - 1] && !/^[ia]./.test(motion)) out.add(motion);
      }
    },
  });
  for (const k of parseKeys(keys)) if (v.feed(k).bell) return null;
  return [...out];
}

/** The level (ForgeRequest.level) that teaches an Ex command, by the name the engine reports for it. */
const EX_LEVEL: Readonly<Record<string, number>> = { ':normal': 15, ':g': 14, ':v': 14, ':m': 12, ':t': 12, ':d': 12 };

/**
 * The level that teaches the latest tool a solution types (see ForgeRequest.level), read off the engine's own
 * command names: 15 `:normal`, 14 `:g` `:v`, 12 the `:m` `:t` `:d` line commands, 11 Visual mode, 10 a named
 * register, 9 a macro. Older tools all count as 1: the level of a navigation route is a matter for its vocabulary.
 * Null when the keys ring the bell.
 */
export function toolLevel(text: string, cursor: Pos, keys: string): number | null {
  let top = 1;
  const v = new Vim({
    text,
    cursor,
    onCommand: (e) => {
      const lv = EX_LEVEL[e.name] ?? (e.kind === 'visual' ? 11 : e.register !== null ? 10 : e.kind === 'macro' ? 9 : 1);
      top = Math.max(top, lv);
    },
  });
  for (const k of parseKeys(keys)) if (v.feed(k).bell) return null;
  return top;
}

/** Command tokens of a motion: the target character of f/t is an argument, not a command. */
export const motionCommands = (m: string): string[] => {
  const t = parseKeys(m);
  const f = t.findIndex((k) => 'ftFT'.includes(k));
  return f < 0 ? t : [...t.slice(0, f + 1), ...t.slice(f + 2)];
};

/** Skill tags of a route: base motions, plus 'count' when one was counted. */
export function motionSkills(route: readonly string[]): string[] {
  const out = new Set<string>();
  for (const m of route) {
    const base = m.replace(/^[1-9]\d*/, '');
    if (base !== m) out.add('count');
    const toks = parseKeys(base);
    if ('ftFT'.includes(toks[0])) {
      // f{char} then any ; repeats (the char itself may be a ;)
      out.add(toks[0]);
      if (toks.length > 2) out.add(';');
    } else out.add(base);
  }
  return [...out];
}

export interface Step {
  route: string[];
  repair: Repair;
}

export interface Solution {
  keys: string;
  length: number;
  steps: Step[];
}

export interface NavOptions {
  vocab: Vocab;
  deny?: readonly string[];
}

interface State {
  pos: Pos;
  want: number;
  route: string[];
  toks: string[];
  keys: number;
  cost: number;
  seq: number;
}

interface Found {
  keys: string;
  toks: string[];
  steps: Step[];
  cost: number;
}

/** Motion results per buffer text and cell, shared by every search over the same challenge. */
export class MoveCache {
  private byText = new Map<string, Map<string, Pos | null>>();
  private v = new Vim({ text: '' });
  move(text: string, from: Pos, motion: string): Pos | null {
    let map = this.byText.get(text);
    if (!map) this.byText.set(text, (map = new Map()));
    const key = `${from.row},${from.col},${motion}`;
    let hit = map.get(key);
    if (hit === undefined) {
      this.v.reset(text, from);
      hit = parseKeys(motion).every((k) => !this.v.feed(k).bell) && this.v.mode === 'normal' ? this.v.cursor : null;
      map.set(key, hit);
    }
    return hit;
  }
}

export class Navigator {
  private v: Vim;

  constructor(
    private readonly text: string,
    private readonly start: Pos,
    private readonly target: string,
    private readonly cache = new MoveCache(),
  ) {
    this.v = new Vim({ text, cursor: start });
  }

  /** The cheapest route-plus-repair that reaches the target, or null within the navigation cap. */
  solve(repairs: readonly Repair[], o: NavOptions): Solution | null {
    return this.solveWith(repairs, [], o)[0];
  }

  /**
   * One search for two answers: the cheapest solution using `teach` repairs, and the cheapest using any
   * repair (`teach` or `extra`). Cheaper than two searches when both use the same vocabulary.
   */
  solveWith(teach: readonly Repair[], extra: readonly Repair[], o: NavOptions): [Solution | null, Solution | null] {
    const [a, b] = this.leg([], this.text, this.start, [...teach.map((r) => ({ r, g: 0 })), ...extra.map((r) => ({ r, g: 1 }))], o, new Map());
    const out = (f: Found | null) => f && { keys: f.keys, length: f.toks.length, steps: f.steps };
    return [out(a), out(b)];
  }

  /**
   * solveWith for the rest of a solution: `prefix` (keys typed from the challenge start, such as a search)
   * has already brought the cursor near the fault. Returned keys exclude the prefix.
   */
  solveAfter(prefix: string, teach: readonly Repair[], extra: readonly Repair[], o: NavOptions): [Solution | null, Solution | null] {
    const toks = parseKeys(prefix);
    const v = this.play(toks);
    if (!v || v.mode !== 'normal') return [null, null];
    const [a, b] = this.leg(toks, v.getText(), v.cursor, [...teach.map((r) => ({ r, g: 0 })), ...extra.map((r) => ({ r, g: 1 }))], o, new Map());
    const out = (f: Found | null) => f && { keys: f.keys, length: f.toks.length, steps: f.steps };
    return [out(a), out(b)];
  }

  /** Replays keys from the challenge start; null on any bell. */
  private play(toks: readonly string[]): Vim | null {
    this.v.reset(this.text, this.start);
    for (const t of toks) if (this.v.feed(t).bell) return null;
    return this.v;
  }

  /** Do these keys, from the challenge start, reach the target in Normal mode? */
  private lands(toks: readonly string[]): boolean {
    const v = this.play(toks);
    return !!v && v.mode === 'normal' && v.getText() === this.target;
  }

  /** A small id per repair object, for memo keys. */
  private ids = new Map<Repair, number>();
  private idOf(r: Repair): number {
    let id = this.ids.get(r);
    if (id === undefined) this.ids.set(r, (id = this.ids.size));
    return id;
  }

  /**
   * Uniform-cost search for one leg. Group 0 repairs teach; best[1] also admits group 1 (shortcuts).
   * `legs` shares chained steps' later legs across the whole search: a later leg depends only on the step,
   * the text and where the step leaves the cursor, and a reused leg is replayed before it counts.
   */
  private leg(prefix: readonly string[], text: string, from: Pos, repairs: readonly { r: Repair; g: number }[], o: NavOptions, legs: Map<string, Found | null>): [Found | null, Found | null] {
    const deny = o.deny ?? [];
    const blocked = (cmds: string[]) => cmds.some((t) => deny.includes(t));
    const live = repairs.filter(({ r }) => !blocked(repairCommands(r)) && (!r.then || !blocked(repairCommands(r.then))));
    const best: [Found | null, Found | null] = [null, null];
    if (!live.length) return best;
    // A chain costs at least the keys of all its steps: a tight bound keeps yank-put-put searches small.
    const own = (r: Repair): number => parseKeys(repairKeys(r)).length * UNIT + (r.then ? own(r.then) : 0);
    const minAll = Math.min(...live.map(({ r }) => own(r)));
    const minTeach = Math.min(...live.filter(({ g }) => g === 0).map(({ r }) => own(r)));
    // Stop once nothing cheaper can turn up for either answer.
    const hopeless = (cost: number) => cost + minTeach >= (best[0]?.cost ?? Infinity) && cost + minAll >= (best[1]?.cost ?? Infinity);
    const offer = (f: Found, g: number) => {
      if (g === 0 && (!best[0] || f.cost < best[0].cost)) best[0] = f;
      if (!best[1] || f.cost < best[1].cost) best[1] = f;
    };

    const lines = text.split('\n');
    // Aim sideways (h l 0 ^ $ f t F T) only on rows where some repair can start; elsewhere move between lines.
    const siteRows = new Set(lines.flatMap((l, row) => (live.some(({ r }) => [...Array(Math.max(1, l.length)).keys()].some((col) => r.at({ row, col }))) ? [row] : [])));
    const heap = new Heap<State>((a, b) => a.cost - b.cost || a.seq - b.seq);
    let seq = 0;
    heap.push({ pos: from, want: from.col, route: [], toks: [], keys: 0, cost: 0, seq: seq++ });
    const done = new Set<string>();
    // A chained step is tried from the few cheapest cells of each row only: later legs rarely care which column
    // the step started from, and each try costs a whole search.
    const tries = new Map<string, number>();

    while (heap.size) {
      const s = heap.pop()!;
      if (hopeless(s.cost)) break;
      const id = `${s.pos.row},${s.pos.col},${s.want === s.pos.col ? '' : s.want}`;
      if (done.has(id)) continue;
      done.add(id);

      for (const [i, { r, g }] of live.entries()) {
        if (!r.at(s.pos)) continue;
        const keys = repairKeys(r);
        const rt = parseKeys(keys);
        const base = s.cost + rt.length * UNIT;
        const floor = s.cost + own(r);
        if (floor >= (best[1]?.cost ?? Infinity) && (g === 1 || floor >= (best[0]?.cost ?? Infinity))) continue;
        const toks = [...prefix, ...s.toks, ...rt];
        const v = this.play(toks);
        if (!v || v.mode !== 'normal') continue;
        const here = s.route.join('') + keys;
        if (r.then) {
          const row = `${i}|${s.pos.row}`;
          if ((tries.get(row) ?? 0) >= CHAIN_TRIES) continue;
          tries.set(row, (tries.get(row) ?? 0) + 1);
          const after = v.getText();
          const at = v.cursor;
          const memo = `${this.idOf(r.then)}|${at.row},${at.col}|${after}`;
          let next = legs.get(memo);
          if (next === undefined) legs.set(memo, (next = this.leg(toks, after, at, [{ r: r.then, g: 0 }], o, legs)[0]));
          else if (next && !this.lands([...toks, ...next.toks])) next = this.leg(toks, after, at, [{ r: r.then, g: 0 }], o, legs)[0];
          if (next)
            offer({ keys: here + next.keys, toks: [...s.toks, ...rt, ...next.toks], steps: [{ route: s.route, repair: r }, ...next.steps], cost: base + next.cost }, g);
        } else if (v.getText() === this.target) offer({ keys: here, toks: [...s.toks, ...rt], steps: [{ route: s.route, repair: r }], cost: base }, g);
      }
      if (s.keys >= MAX_NAV_KEYS || hopeless(s.cost + UNIT)) continue;

      const aim = siteRows.has(s.pos.row);
      const consider = (m: string, awk: number) => {
        if (blocked(motionCommands(m))) return;
        const mt = parseKeys(m);
        const vertical = /^\d*[jk]$/.test(m);
        let pos: Pos | null;
        if (vertical && s.want !== s.pos.col) {
          // The wanted column survives j and k; only a full replay knows it.
          const v = this.play([...prefix, ...s.toks, ...mt]);
          pos = v && v.mode === 'normal' ? v.cursor : null;
        } else pos = this.cache.move(text, s.pos, m);
        if (!pos || (pos.row === s.pos.row && pos.col === s.pos.col)) return;
        const want = vertical ? s.want : m.endsWith('$') ? Infinity : pos.col;
        const keys = s.keys + mt.length;
        // Wandering off the fault's line and back (ek) loses ties to staying on it (0w).
        const detour = aim && pos.row !== s.pos.row && !siteRows.has(pos.row) ? 2 : 0;
        heap.push({ pos, want, route: [...s.route, m], toks: [...s.toks, ...mt], keys, cost: s.cost + mt.length * UNIT + awk + detour, seq: seq++ });
      };

      for (const m of o.vocab.motions) if (aim || !SIDEWAYS.has(m)) consider(m, AWKWARD[m] ?? 0);
      for (const m of o.vocab.counted) {
        if (SIDEWAYS.has(m) && (!aim || o.vocab.find)) continue;
        const max = m === 'j' || m === 'k' ? o.vocab.maxCount : Math.min(3, o.vocab.maxCount);
        for (let n = 2; n <= max; n++) consider(`${n}${m}`, (AWKWARD[m] ?? 0) + (n <= 3 ? 1 : 3) + (SIDEWAYS.has(m) ? 2 : 0));
      }
      if (o.vocab.find && aim) this.finds(lines[s.pos.row], s.pos, live.map(({ r }) => r), consider);
    }
    return best;
  }

  /** f t F T (with up to two ;) that land on a cell where some repair may start. */
  private finds(line: string, pos: Pos, repairs: readonly Repair[], consider: (m: string, awk: number) => void) {
    const hits = (col: number) => col >= 0 && col < line.length && repairs.some((r) => r.at({ row: pos.row, col }));
    for (const c of new Set(line)) {
      const key = c === '<' ? '<lt>' : c;
      const right: number[] = [];
      const left: number[] = [];
      for (let i = 0; i < line.length; i++) if (line[i] === c) (i > pos.col ? right : left).push(i);
      left.reverse();
      const space = c === ' ' ? 3 : 0;
      for (let k = 0; k < 3; k++) {
        const more = ';'.repeat(k);
        if (k < right.length && hits(right[k])) consider(`f${key}${more}`, space + k);
        if (k < right.length && right[k] - 1 > pos.col && hits(right[k] - 1)) consider(`t${key}${more}`, 1 + space + k);
        if (k < left.length && hits(left[k])) consider(`F${key}${more}`, 1 + space + k);
        if (k < left.length && left[k] + 1 < pos.col && hits(left[k] + 1)) consider(`T${key}${more}`, 2 + space + k);
      }
    }
  }
}

/** A small binary heap. */
class Heap<T> {
  private a: T[] = [];
  constructor(private readonly less: (x: T, y: T) => number) {}
  get size() {
    return this.a.length;
  }
  push(x: T) {
    const a = this.a;
    a.push(x);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.less(a[i], a[p]) >= 0) break;
      [a[i], a[p]] = [a[p], a[i]];
      i = p;
    }
  }
  pop(): T | undefined {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length && last !== undefined) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && this.less(a[l], a[m]) < 0) m = l;
        if (r < a.length && this.less(a[r], a[m]) < 0) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }
}
