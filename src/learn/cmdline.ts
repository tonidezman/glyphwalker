/**
 * Command lines, read for skills: ranges and addresses, :s with its pattern and replacement, :g, :norm,
 * :sort, :m and :t, chains with |, and search patterns. Part of the key-log parser (src/learn/parse.ts).
 */
import type { Command, Effect } from './parse';

/** Reads keys typed through :norm (the parser itself, passed in to keep the modules acyclic). */
export type NormalReader = (keys: readonly string[]) => Command[];

/** Text from `from` up to an unescaped `delim`, and the delimiter's index (the length when there is none). */
export function until(s: string, from: number, delim: string): [string, number] {
  let i = from;
  while (i < s.length && s[i] !== delim) i += s[i] === '\\' ? 2 : 1;
  i = Math.min(i, s.length);
  return [s.slice(from, i), i];
}

/** Skills of a search pattern. */
export function patternSkills(pat: string, sk: Set<string>) {
  if (pat === '') {
    sk.add('se.reuse');
    return;
  }
  let very = false;
  for (let i = 0; i < pat.length; i++) {
    const c = pat[i];
    if (c === '\\') {
      const n = pat[++i];
      if (n === undefined) break;
      if (n === 'c' || n === 'C') sk.add('se.case');
      else if (n === 'v') {
        very = true;
        sk.add('se.regex-group');
      } else if (n === 'V' || n === 'M' || n === 'm') very = false;
      else if (n === '<' || n === '>') sk.add('se.regex-word');
      else if (n === '|' || n === '(' || n === ')' || n === '%') sk.add('se.regex-group');
      else if (n === 'z' || n === '{') sk.add('se.regex-bounds');
      else if ('dwsaluxhoDWSALUXHO+=?'.includes(n)) sk.add('se.regex-core');
    } else if (very) {
      if ('()|'.includes(c)) sk.add('se.regex-group');
      else if (c === '<' || c === '>') sk.add('se.regex-word');
      else if (c === '{') sk.add('se.regex-bounds');
      else if ('.*+?=[^$'.includes(c)) sk.add('se.regex-core');
    } else if (c === '.' || c === '*' || c === '[' || (c === '^' && i === 0) || (c === '$' && i === pat.length - 1)) {
      sk.add('se.regex-core');
    }
  }
}

/** Does a :s replacement use anything but plain text (& \1 \u \U \r)? */
function specialReplacement(rep: string): boolean {
  for (let i = 0; i < rep.length; i++) {
    if (rep[i] === '\\') {
      if (/[0-9uUlLeErn]/.test(rep[++i] ?? '')) return true;
    } else if (rep[i] === '&' || rep[i] === '~') return true;
  }
  return false;
}

/** Do a :s command's flags go beyond g: i or I for case, e for quiet, n to count, & to keep the last flags, or a line count? */
function subFlags(flags: string): boolean {
  const f = flags.trim();
  return /^[&cegiInp#lr]*\s*\d*$/.test(f) && /[&iIen]|\d/.test(f);
}

interface Address {
  kind: 'all' | 'num' | 'cur' | 'last' | 'mark' | 'vmark' | 'pattern' | 'offset';
  pattern?: string;
}

/** The range in front of an ex command: `%`, `2,5`, `.,+3`, `'a,'b`, `/start/,/end/`. */
function readRange(s: string): { length: number; addrs: Address[] } {
  let i = 0;
  const addrs: Address[] = [];
  const at = (j = i) => s[j] ?? '';
  for (;;) {
    while (at() === ' ') i++;
    const c = at();
    let a: Address | null = null;
    if (c === '%') {
      i++;
      a = { kind: 'all' };
    } else if (/\d/.test(c)) {
      while (/\d/.test(at())) i++;
      a = { kind: 'num' };
    } else if (c === '.' || c === '$') {
      i++;
      a = { kind: c === '.' ? 'cur' : 'last' };
    } else if (c === "'") {
      const m = at(i + 1);
      i += 2;
      a = { kind: m === '<' || m === '>' ? 'vmark' : 'mark' };
    } else if (c === '/' || c === '?') {
      const [pattern, j] = until(s, i + 1, c);
      i = j + 1;
      a = { kind: 'pattern', pattern };
    } else if (c === '\\' && /[/?&]/.test(at(i + 1))) {
      i += 2;
      a = { kind: 'pattern', pattern: '' };
    }
    let offset = false;
    while (/[+-]/.test(at())) {
      i++;
      while (/\d/.test(at())) i++;
      offset = true;
    }
    if (a) addrs.push(a);
    else if (offset) addrs.push({ kind: 'offset' });
    while (at() === ' ') i++;
    if (at() === ',' || at() === ';') {
      i++;
      continue;
    }
    return { length: Math.min(i, s.length), addrs };
  }
}

/** Full ex command names, their shortest abbreviation, and the name used below. */
const EX_NAMES: [string, number, string][] = [
  ['substitute', 1, 's'], ['global', 1, 'g'], ['vglobal', 1, 'v'], ['delete', 1, 'd'], ['yank', 1, 'y'],
  ['put', 2, 'pu'], ['move', 1, 'm'], ['copy', 2, 't'], ['t', 1, 't'], ['join', 1, 'j'], ['sort', 3, 'sort'],
  ['normal', 4, 'norm'], ['undo', 1, 'u'], ['redo', 3, 'red'],
];

function exName(name: string): string {
  if (!/^[a-zA-Z]/.test(name)) return name;
  return EX_NAMES.find(([full, min]) => name.length >= min && full.startsWith(name))?.[2] ?? '?';
}

/** Skills of one command line (without its colon). A bare address is a jump ('move'). */
export function exSkills(src: string, sk: Set<string>, fromVisual: boolean, norm: NormalReader, depth = 0): Effect {
  if (depth > 3) return 'change';
  let s = src.replace(/^[\s:]+/, '');
  const range = readRange(s);
  s = s.slice(range.length).replace(/^\s+/, '');
  for (const a of range.addrs) {
    if (a.kind === 'pattern') {
      sk.add('ex.address');
      patternSkills(a.pattern ?? '', sk);
    } else if (a.kind === 'mark') sk.add('mk.operate').add('ex.address');
    else if (a.kind === 'vmark' && !fromVisual) sk.add('mk.visual');
  }
  const m = /^([a-zA-Z]+|&&|[&~<>!=@*#])?/.exec(s)!;
  const name = exName(m[1] ?? '');
  let rest = s.slice(m[0].length);
  if (name === '') {
    if (!range.addrs.length) return 'none';
    const kinds = range.addrs.map((a) => a.kind);
    if (!kinds.some((k) => k === 'pattern' || k === 'mark' || k === 'vmark')) sk.add('mo.goto-line');
    else if (kinds.includes('mark')) sk.add('mk.set-jump');
    return 'move';
  }
  if (range.addrs.length && !fromVisual) sk.add('ex.range');
  let next = '';
  /** `cmd | next`: the rest of the line after an unescaped bar. */
  const chain = (tail: string) => {
    const bar = until(tail, 0, '|')[1];
    return bar < tail.length ? tail.slice(bar + 1) : '';
  };
  switch (name) {
    case 's': {
      const d = rest[0];
      if (d === undefined || /[\s\w"|\\]/.test(d)) {
        // :s with no pattern repeats the last substitution
        sk.add('ex.sub-repeat');
        next = chain(rest);
        break;
      }
      const [pat, i] = until(rest, 1, d);
      sk.add('ex.sub');
      patternSkills(pat, sk);
      if (i < rest.length) {
        const [rep, j] = until(rest, i + 1, d);
        if (specialReplacement(rep)) sk.add('ex.sub-special');
        const tail = rest.slice(j + 1);
        if (subFlags(tail.slice(0, until(tail, 0, '|')[1]))) sk.add('ex.sub-flags');
        next = chain(tail);
      }
      break;
    }
    case '&&':
    case '&':
    case '~':
      sk.add('ex.sub-repeat');
      next = chain(rest);
      break;
    case 'g':
    case 'v': {
      rest = rest.replace(/^!/, '');
      sk.add('ex.global');
      const d = rest[0];
      if (d === undefined) break;
      const [pat, i] = until(rest, 1, d);
      patternSkills(pat, sk);
      const cmd = rest.slice(i + 1).trim();
      if (cmd && !/^d(e(l(e(te?)?)?)?)?$/.test(cmd)) {
        sk.add('ex.global-cmd');
        exSkills(cmd, sk, false, norm, depth + 1);
      }
      break;
    }
    case 'norm': {
      sk.add('ex.normal');
      const inner = norm(Array.from(rest.replace(/^!?\s*/, '')));
      for (const c of inner) for (const id of c.skills) sk.add(id);
      if (inner.some((c) => c.kind === 'macro' && c.keys.includes('@'))) sk.add('mac.parallel');
      break;
    }
    case 'd':
    case 'y':
    case 'pu':
      sk.add('ex.lines');
      next = chain(rest);
      break;
    case 'm':
    case 't':
      sk.add('ex.move-copy');
      if (name === 't' && rest.trim() === '.') sk.add('put.dup');
      next = chain(rest);
      break;
    case 'j':
    case '>':
    case '<':
      sk.add('ex.join-shift');
      next = chain(rest);
      break;
    case 'sort':
      sk.add('ex.sort');
      break;
    case 'u':
      sk.add('un.undo');
      break;
    case 'red':
      sk.add('un.redo');
      break;
    default:
      next = chain(rest);
  }
  if (next.trim()) {
    sk.add('ex.chain');
    exSkills(next, sk, false, norm, depth + 1);
  }
  return 'change';
}

/** One ex command a command line runs: its name as typed (`sor`) and the name it stands for (`sort`, see EX_NAMES). */
export interface ExName {
  typed: string;
  name: string;
}

/**
 * The ex commands a command line (without its colon) runs, in order, by name: ranges, patterns and arguments left
 * out. `g/buy/t$` runs g and then t on each match; `%s/a/b/g|t.` runs s, then t. A bare address (`4`) is a jump
 * and comes back as itself.
 */
export function exNames(src: string, depth = 0): ExName[] {
  if (depth > 3) return [];
  let s = src.replace(/^[\s:]+/, '');
  const range = readRange(s);
  const address = s.slice(0, range.length).trim();
  s = s.slice(range.length).replace(/^\s+/, '');
  const m = /^([a-zA-Z]+|&&|[&~<>!=@*#])?/.exec(s)!;
  const typed = m[1] ?? '';
  if (!typed) return address ? [{ typed: address, name: '' }] : [];
  const name = exName(typed);
  const rest = s.slice(m[0].length);
  const chain = (tail: string): ExName[] => {
    const bar = until(tail, 0, '|')[1];
    return bar < tail.length ? exNames(tail.slice(bar + 1), depth + 1) : [];
  };
  const self = { typed, name };
  if (name === 's') {
    const d = rest[0];
    if (d === undefined || /[\s\w"|\\]/.test(d)) return [self, ...chain(rest)];
    const [, i] = until(rest, 1, d);
    const [, j] = i < rest.length ? until(rest, i + 1, d) : [null, rest.length];
    return [self, ...chain(rest.slice(j + 1))];
  }
  if (name === 'g' || name === 'v') {
    const r = rest.replace(/^!/, '');
    const d = r[0];
    if (d === undefined) return [self];
    const [, i] = until(r, 1, d);
    const cmd = r.slice(i + 1).trim();
    return [self, ...(cmd ? exNames(cmd, depth + 1) : [])];
  }
  if (name === 'norm') return [self];
  return [self, ...chain(rest)];
}
