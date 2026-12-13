/**
 * A bounded breadth-first prover: the shortest key sequence, over a fixed command alphabet, that turns a
 * buffer into a target and ends in Normal mode.
 *
 * Commands cost their key count and are searched in order of total cost (uniform-cost BFS). States are
 * de-duplicated by text, cursor, wanted column and unnamed register. A node budget (engine evaluations,
 * never wall time) keeps it deterministic and cheap.
 *
 * Alphabet: motions with counts up to `maxCount`; f t F T to every character on the cursor line;
 * d g~ gu gU (and y on request) with motions, counts, finds and text objects; x X ~ J p P D dd;
 * r with the characters the target needs; Ctrl-A and Ctrl-X with target-derived counts; and every way into
 * Insert or Replace mode (i a I A o O s S C cc c{motion} R), which ends the search by typing exactly what
 * the target still lacks, then <Esc>. With `repeat`, also the dot (after a change) and ; , (after a find):
 * states then also remember their last change and last find, so de-duplication stays sound.
 * No u, no named registers.
 *
 * Throughput, measured in Node 24 on Apple silicon: 0.55-0.9 million nodes per second (each node replays its
 * path through the engine). The runtime cap (RUNTIME_PROOF in forge.ts, 2 500 nodes, depth 2) costs a few
 * milliseconds, far under the 50 ms budget even in a browser several times slower. Re-proving the bank to
 * depth par-1 takes 100 k to 3 M nodes per item: that belongs in tests and scratch audits, not at runtime.
 */
import { parseKeys, Vim, type Pos } from '../vim';
import { diffSpan, offsetOf, typed } from './text';

export interface ProveOptions {
  /** Longest solution (in keys) the search looks for. Seeds are verified whatever their length. */
  maxKeys: number;
  /** Engine evaluations allowed (default 20 000). */
  maxNodes?: number;
  /** Key tokens no Normal-mode command may use (typed text is free). */
  deny?: readonly string[];
  /** Known solutions, replayed first: the shortest valid one bounds the search. */
  seeds?: readonly string[];
  /** Largest plain count tried on motions and edits (default 3; counts the target implies are added). */
  maxCount?: number;
  /** Also try yanks (they only pay off with p or P later). */
  yank?: boolean;
  /** Also try the dot after a change and ; , after a find (repeated fixes: x. or f,r;;.). */
  repeat?: boolean;
}

export interface Proof {
  /** The shortest solution found (seeds included), in Vim notation, or null. */
  keys: string | null;
  /** Engine evaluations spent. */
  nodes: number;
  /**
   * True when every sequence up to the final bound was searched: nothing shorter than `keys` exists in this
   * alphabet (edits that touch nothing near the remaining difference are pruned, a sound rule for the
   * single-fault buffers the forge builds).
   */
  exhausted: boolean;
}

type Kind = 'move' | 'edit' | 'insert' | 'replace';

interface Cmd {
  keys: string;
  toks: string[];
  kind: Kind;
}

interface Node {
  keys: string;
  toks: string[];
  cost: number;
  text: string;
  cursor: Pos;
  want: number;
  /** The last change (what . repeats) and the last find (what ; , repeat), '' for none. */
  dot: string;
  find: string;
  /** The state can be rebuilt from text and cursor alone (empty register, want equals column, nothing to repeat). */
  fresh: boolean;
  /** De-duplication key: text, cursor, wanted column, unnamed register, last change and find. */
  id: string;
}

/** The f t F T motion inside a command (f, or dt; or c2fx), which ; and , repeat afterwards. */
const findOf = (toks: readonly string[]): string => {
  const i = toks.findIndex((t) => 'ftFT'.includes(t));
  return i >= 0 && i + 1 < toks.length ? toks[i] + toks[i + 1] : '';
};

const MOVES = ['h', 'j', 'k', 'l', 'w', 'b', 'e', 'W', 'B', 'E', 'ge', '0', '^', '$', 'gg', 'G'];
const COUNTED = ['h', 'j', 'k', 'l', 'w', 'b', 'e', 'W', 'B', 'E'];
const OBJECTS = ['iw', 'aw', 'iW', 'aW', 'i"', 'a"', "i'", "a'", 'i(', 'a(', 'i[', 'a[', 'i{', 'a{', 'i<', 'a<', 'it', 'at', 'ip', 'ap'];
const OP_MOTIONS = ['w', 'e', 'b', 'W', 'E', 'B', '$', '0', '^', 'ge', 'j', 'k', 'gg', 'G', '2w', '3w', '2e', '3e', '2b', '3b'];
const INSERTS = ['i', 'a', 'I', 'A', 'o', 'O', 's', 'S', 'C', 'cc'];
const VERTICAL = /^\d*[jk]$/;

/** Vim notation for one character as a command argument. */
const arg = (c: string) => (c === '<' ? '<lt>' : c === '\n' ? '<CR>' : c);

export function prove(text: string, cursor: Pos, target: string, o: ProveOptions): Proof {
  const deny = o.deny ?? [];
  const maxNodes = o.maxNodes ?? 20000;
  const v = new Vim({ text, cursor });
  const start = v.cursor;
  let nodes = 0;
  let best: string | null = null;
  let bestLen = Infinity;

  const replays = (keys: string) => {
    v.reset(text, start);
    for (const t of parseKeys(keys)) if (v.feed(t).bell) return false;
    return v.mode === 'normal' && v.getText() === target;
  };
  for (const s of o.seeds ?? []) {
    const n = parseKeys(s).length;
    if (n < bestLen && replays(s)) [best, bestLen] = [s, n];
  }
  let bound = Math.min(o.maxKeys, bestLen - 1);
  if (text === target) return { keys: '', nodes, exhausted: true };

  const repeat = !!o.repeat;
  const alphabet = new Alphabet(text, target, deny, o.maxCount ?? 3, !!o.yank, repeat);
  const seen = new Map<string, number>();
  const buckets: Node[][] = [[{ keys: '', toks: [], cost: 0, text, cursor: start, want: start.col, dot: '', find: '', fresh: true, id: '' }]];

  const load = (n: Node) => {
    if (n.fresh) v.reset(n.text, n.cursor);
    else {
      v.reset(text, start);
      for (const t of n.toks) v.feed(t);
    }
  };
  const found = (keys: string, cost: number) => {
    if (cost < bestLen) [best, bestLen, bound] = [keys, cost, Math.min(bound, cost - 1)];
  };

  for (let c = 0; c < bound; c++) {
    for (const n of buckets[c] ?? []) {
      if ((seen.get(n.id) ?? c) < c) continue;
      const line = n.text.split('\n')[n.cursor.row] ?? '';
      const span = diffSpan(n.text, target);
      for (const cmd of alphabet.for(line)) {
        // Nothing to repeat yet: the dot needs a change, ; and , need a find.
        if (cmd.keys === '.' ? !n.dot : (cmd.keys === ';' || cmd.keys === ',') && !n.find) continue;
        const k = cmd.toks.length;
        if (c + k + (cmd.kind === 'insert' || cmd.kind === 'replace' ? 1 : 0) > bound) continue;
        if (nodes >= maxNodes) return { keys: best, nodes, exhausted: false };
        nodes++;
        load(n);
        if (cmd.toks.some((t) => v.feed(t).bell)) continue;
        if (cmd.kind === 'insert' || cmd.kind === 'replace') {
          const tail = finish(v, target, cmd.kind);
          if (tail === null) continue;
          const keys = n.keys + cmd.keys + typed(tail) + '<Esc>';
          const cost = c + k + parseKeys(typed(tail)).length + 1;
          if (cost > bound) continue;
          nodes++;
          for (const t of parseKeys(typed(tail))) v.feed(t);
          v.feed('<Esc>');
          if (v.mode === 'normal' && v.getText() === target) found(keys, cost);
          continue;
        }
        if (v.mode !== 'normal') continue;
        const t2 = v.getText();
        const cost = c + k;
        if (t2 === target) {
          found(n.keys + cmd.keys, cost);
          continue;
        }
        if (cost >= bound || (t2 !== n.text && !near(n.text, t2, span))) continue;
        const cur = v.cursor;
        const want = VERTICAL.test(cmd.keys) ? n.want : cmd.keys.endsWith('$') ? Infinity : cur.col;
        const reg = v.register();
        const dot = repeat && cmd.kind === 'edit' && cmd.keys !== '.' && !cmd.keys.startsWith('y') ? cmd.keys : n.dot;
        const find = (repeat && findOf(cmd.toks)) || n.find;
        const again = repeat ? `\u0000${dot}\u0000${find}` : '';
        const id = `${t2}\u0000${cur.row},${cur.col},${want === cur.col ? '' : want}\u0000${reg ? (reg.linewise ? 'L' : 'c') + reg.text : ''}${again}`;
        if ((seen.get(id) ?? Infinity) <= cost) continue;
        seen.set(id, cost);
        const fresh = reg === null && want === cur.col && !dot && !find;
        (buckets[cost] ??= []).push({ keys: n.keys + cmd.keys, toks: [...n.toks, ...cmd.toks], cost, text: t2, cursor: cur, want, dot, find, fresh, id });
      }
    }
  }
  return { keys: best, nodes, exhausted: true };
}

/** Does an edit touch (or sit right next to) the part of the text that still differs from the target? */
function near(before: string, after: string, span: { start: number; endA: number }): boolean {
  const d = diffSpan(before, after);
  return d.start <= span.endA + 1 && d.endA >= span.start - 1;
}

/** What must still be typed, from Insert (or Replace) mode here, to reach the target; null when impossible. */
function finish(v: Vim, target: string, kind: Kind): string | null {
  if (v.mode !== 'insert') return null;
  const lines = v.lines;
  const all = lines.join('\n');
  const at = offsetOf(lines, v.cursor);
  const head = all.slice(0, at);
  if (!target.startsWith(head)) return null;
  if (kind === 'insert') {
    const tail = all.slice(at);
    if (target.length < head.length + tail.length || !target.endsWith(tail)) return null;
    return target.slice(head.length, target.length - tail.length);
  }
  // Replace mode overtypes in place: same length, and the overtyped stretch stays on one line.
  if (target.length !== all.length) return null;
  let end = all.length;
  while (end > at && all[end - 1] === target[end - 1]) end--;
  const s = target.slice(at, end);
  return s && !s.includes('\n') && !all.slice(at, end).includes('\n') ? s : null;
}

/** The command alphabet: a fixed part derived from the target, plus finds for each cursor line. */
class Alphabet {
  private fixed: Cmd[] = [];
  private fixedKeys = new Set<string>();
  private perLine = new Map<string, Cmd[]>();

  constructor(text: string, target: string, private readonly deny: readonly string[], maxCount: number, yank: boolean, repeat: boolean) {
    const d = diffSpan(text, target);
    const counts = new Set<number>();
    for (let n = 1; n <= maxCount; n++) counts.add(n);
    for (const n of [d.endA - d.start, d.endB - d.start, Math.abs(text.length - target.length)]) if (n > 1 && n <= 40) counts.add(n);
    const counted = (n: number, k: string) => (n > 1 ? `${n}${k}` : k);

    for (const m of MOVES) this.add(m, 'move');
    for (const m of COUNTED) for (let n = 2; n <= maxCount; n++) this.add(`${n}${m}`, 'move');
    for (const n of counts) for (const k of ['x', 'X', '~']) this.add(counted(n, k), 'edit');
    for (const k of ['J', '3J', '4J', 'p', 'P', 'D', 'dd', '2dd', '3dd', 'g~~', 'guu', 'gUU']) this.add(k, 'edit');
    for (const c of new Set(target.slice(d.start, d.endB))) this.add(`r${arg(c)}`, 'edit');
    for (const delta of numberDeltas(text, target, d)) this.add(counted(Math.abs(delta), delta > 0 ? '<C-a>' : '<C-x>'), 'edit');
    for (const k of ['<C-a>', '<C-x>']) this.add(k, 'edit');
    for (const op of yank ? ['d', 'y', 'g~', 'gu', 'gU'] : ['d', 'g~', 'gu', 'gU'])
      for (const m of [...OP_MOTIONS, ...OBJECTS]) this.add(op + m, 'edit');
    for (const k of INSERTS) this.add(k, 'insert');
    for (const m of [...OP_MOTIONS, ...OBJECTS]) this.add('c' + m, 'insert');
    this.add('R', 'replace');
    if (repeat) {
      this.add('.', 'edit');
      this.add(';', 'move');
      this.add(',', 'move');
    }
  }

  for(line: string): Cmd[] {
    let cmds = this.perLine.get(line);
    if (!cmds) {
      cmds = [...this.fixed];
      for (const c of new Set(line))
        for (const f of ['f', 't', 'F', 'T']) {
          this.add(f + arg(c), 'move', cmds);
          this.add('d' + f + arg(c), 'edit', cmds);
          this.add('c' + f + arg(c), 'insert', cmds);
        }
      this.perLine.set(line, cmds);
    }
    return cmds;
  }

  private add(keys: string, kind: Kind, into = this.fixed) {
    const toks = parseKeys(keys);
    // The character after f t F T or r is an argument; seals only look at commands.
    const commands = toks.filter((_, i) => i === 0 || !'ftFTr'.includes(toks[i - 1]));
    if (commands.some((t) => this.deny.includes(t))) return;
    if (into === this.fixed) {
      if (this.fixedKeys.has(keys)) return;
      this.fixedKeys.add(keys);
    }
    into.push({ keys, toks, kind });
  }
}

/** Ctrl-A / Ctrl-X amounts that turn a number in the differing stretch into the target's number. */
function numberDeltas(text: string, target: string, d: { start: number; endA: number; endB: number }): number[] {
  const grow = (s: string, a: number, b: number): [number, number] => {
    while (a > 0 && /\d/.test(s[a - 1])) a--;
    while (b < s.length && /\d/.test(s[b])) b++;
    return [a, b];
  };
  const [a1, b1] = grow(text, d.start, d.endA);
  const [a2, b2] = grow(target, d.start, d.endB);
  const x = text.slice(a1, b1);
  const y = target.slice(a2, b2);
  return /^\d+$/.test(x) && /^\d+$/.test(y) && x !== y ? [Number(y) - Number(x)] : [];
}
