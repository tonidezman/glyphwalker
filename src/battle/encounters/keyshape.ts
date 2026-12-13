/**
 * Reads a solution's keys the way Vim would, well enough to say what each key does.
 * Used for the hint ladder (the skill family in words, then the shape with the specifics hidden)
 * and for seals (a seal refuses keys that start a command, never typed text or arguments).
 */
import { parseKeys } from '../../vim';

export type Role =
  | 'count'
  | 'reg' // `"` and the register name
  | 'op' // d c y < > = g~ gu gU
  | 'motion'
  | 'find' // f t F T
  | 'arg' // the character after f t r m q @ ' `
  | 'objsel' // the i / a of a text object
  | 'obj' // the object letter
  | 'edit' // x X ~ J p P D r Y
  | 'insert' // a key that enters Insert mode
  | 'text' // typed in Insert mode
  | 'esc'
  | 'ex' // `:`
  | 'search' // `/` `?`
  | 'cmdtext' // what follows `:` `/` `?`
  | 'enter' // the <CR> that runs it
  | 'visual'
  | 'macro'
  | 'repeat'
  | 'undo'
  | 'mark'
  | 'other';

export interface KeyRole {
  key: string;
  role: Role;
  /** The key that starts a command (after any count or register). */
  start: boolean;
}

const OPS = new Set(['d', 'c', 'y', '<', '>', '=']);
const G_OPS = new Set(['~', 'u', 'U']);
const MOTIONS = new Set([
  ...'hjklwbeWBE0^$GHML{}()%nN*#;,_|-+ ',
  '<CR>',
  '<BS>',
  '<Left>',
  '<Right>',
  '<Up>',
  '<Down>',
  '<Home>',
  '<End>',
  '<C-d>',
  '<C-u>',
  '<C-f>',
  '<C-b>',
  '<C-o>',
]);
const G_MOTIONS = new Set([...'geE_jk0$^m']);
const FINDS = new Set([...'ftFT']);
const EDITS = new Set([...'xX~JpPDY&', '<C-a>', '<C-x>']);
const INSERTS = new Set([...'iaIAoOsSCR']);
const OBJECTS = new Set([...'wWsp()bB{}[]<>"\'`t']);
const LEAVE_INSERT = new Set(['<Esc>', '<C-[>', '<C-c>']);

/** Label every key of a solution with what it does. */
export function classify(keys: readonly string[]): KeyRole[] {
  const out: KeyRole[] = [];
  let i = 0;
  let visual = false;
  let recording = false;
  const at = (k = 0) => keys[i + k];
  const put = (role: Role, start = false) => {
    out.push({ key: keys[i], role, start });
    i++;
  };
  const count = () => {
    if (at() !== undefined && /^[1-9]$/.test(at())) while (at() !== undefined && /^\d$/.test(at())) put('count');
  };
  /** Insert mode until it is left. */
  const insertText = () => {
    while (i < keys.length && !LEAVE_INSERT.has(at())) put('text');
    if (i < keys.length) put('esc');
  };
  /** A command line (`:`, `/`, `?`) until it runs or is abandoned. */
  const cmdline = (role: Role, start: boolean) => {
    put(role, start);
    while (i < keys.length && at() !== '<CR>' && at() !== '<Esc>') put('cmdtext');
    if (at() === '<CR>') put('enter');
    else if (i < keys.length) put('esc');
  };
  /** What an operator acts on, in operator-pending mode. */
  const target = (op: string) => {
    count();
    const k = at();
    if (k === undefined) return;
    if (k === op || (op.length === 2 && k === op[1])) put('op');
    else if (k === 'i' || k === 'a') {
      put('objsel');
      if (at() !== undefined) put(OBJECTS.has(at()) ? 'obj' : 'other');
    } else if (FINDS.has(k)) {
      put('find');
      if (at() !== undefined) put('arg');
    } else if (k === '/' || k === '?') cmdline('search', false);
    else if (k === "'" || k === '`') {
      put('motion');
      if (at() !== undefined) put('arg');
    } else if (k === 'g') {
      put('motion');
      if (at() !== undefined) put('motion');
    } else put(MOTIONS.has(k) ? 'motion' : 'other');
  };

  while (i < keys.length) {
    const k = at();
    if (k === '<Esc>') {
      put('esc');
      visual = false;
      continue;
    }
    count();
    if (at() === '"') {
      put('reg');
      if (at() !== undefined) put('reg');
      count();
    }
    const c = at();
    if (c === undefined) break;
    if (c === ':') {
      cmdline('ex', true);
      visual = false;
    } else if (c === '/' || c === '?') cmdline('search', true);
    else if (visual && (c === 'i' || c === 'a')) {
      put('objsel', true);
      if (at() !== undefined) put(OBJECTS.has(at()) ? 'obj' : 'other');
    } else if (OPS.has(c) || (visual && (c === 'u' || c === 'U' || c === '~'))) {
      put('op', true);
      if (visual) {
        visual = false;
        if (c === 'c') insertText();
      } else {
        target(c);
        if (c === 'c') insertText();
      }
    } else if (c === 'g') {
      put('other', true);
      const g = at();
      if (g === undefined) break;
      if (G_OPS.has(g)) {
        out[out.length - 1].role = 'op';
        put('op');
        if (visual) visual = false;
        else target('g' + g);
      } else if (g === 'g' || G_MOTIONS.has(g)) {
        out[out.length - 1].role = 'motion';
        put('motion');
      } else if (g === 'J') {
        out[out.length - 1].role = 'edit';
        put('edit');
      } else if (g === 'i' || g === 'I') {
        out[out.length - 1].role = 'insert';
        put('insert');
        insertText();
      } else if (g === 'v') {
        out[out.length - 1].role = 'visual';
        put('visual');
        visual = true;
      } else if (g === '&') {
        out[out.length - 1].role = 'edit';
        put('edit');
      } else put('other');
    } else if (FINDS.has(c)) {
      put('find', true);
      if (at() !== undefined) put('arg');
    } else if (c === 'r') {
      put('edit', true);
      if (at() !== undefined) put('arg');
      visual = false;
    } else if (c === 'm') {
      put('mark', true);
      if (at() !== undefined) put('arg');
    } else if (c === "'" || c === '`') {
      put('motion', true);
      if (at() !== undefined) put('arg');
    } else if (c === 'q') {
      put('macro', true);
      if (!recording && at() !== undefined) put('arg');
      recording = !recording;
    } else if (c === '@') {
      put('macro', true);
      if (at() !== undefined) put('arg');
    } else if (c === '.') put('repeat', true);
    else if (c === 'u' || c === 'U' || c === '<C-r>') put('undo', true);
    else if (c === 'v' || c === 'V' || c === '<C-v>') {
      put('visual', true);
      visual = !visual;
    } else if (EDITS.has(c)) {
      put('edit', true);
      visual = false;
    } else if (visual && (c === 'o' || c === 'O')) {
      put('motion', true);
    } else if (INSERTS.has(c)) {
      put('insert', true);
      visual = false;
      insertText();
    } else if (c === 'z' || c === 'Z') {
      put('other', true);
      if (at() !== undefined) put('other');
    } else put(MOTIONS.has(c) ? 'motion' : 'other', true);
  }
  return out;
}

const roles = (keys: string | readonly string[]) => classify(typeof keys === 'string' ? parseKeys(keys) : keys);

/** True when no key of `keys` that starts a command is one of `sealed`. */
export function avoids(keys: string | readonly string[], sealed: readonly string[]): boolean {
  if (!sealed.length) return true;
  return !roles(keys).some((r) => r.start && sealed.includes(r.key));
}

/**
 * The solution with its specifics hidden (hint rung 2): commands stay, motions and arguments become `_`,
 * counts become `#`, and typed text or a command line becomes `…`. `ci"hi<Esc>` gives `c i _ … <Esc>`.
 */
export function shapeOf(keys: string | readonly string[]): string[] {
  const out: string[] = [];
  let prev: Role | null = null;
  for (const r of roles(keys)) {
    switch (r.role) {
      case 'count':
        if (prev !== 'count') out.push('#');
        break;
      case 'motion':
      case 'arg':
      case 'obj':
        out.push('_');
        break;
      case 'reg':
        out.push(r.key === '"' && prev !== 'reg' ? '"' : '_');
        break;
      case 'text':
      case 'cmdtext':
        if (prev !== r.role) out.push('…');
        break;
      default:
        out.push(r.key);
    }
    prev = r.role;
  }
  return out;
}

const WORD = new Set([...'wbeWBE']);
const LINE = new Set([...'0^$_|']);
const FILE = new Set(['G', 'gg']);

/** A motion-only solution in words: "word motions and a find motion". */
function motionFamily(list: KeyRole[]): string {
  const kinds: string[] = [];
  const add = (s: string) => {
    if (!kinds.includes(s)) kinds.push(s);
  };
  for (let j = 0; j < list.length; j++) {
    const r = list[j];
    if (r.role === 'find' || r.key === ';' || r.key === ',') add('a find motion');
    else if (r.role === 'search') add('a search');
    else if (r.role !== 'motion') continue;
    else if (r.key === 'g' && list[j + 1]?.key === 'g') add('a jump to the top or bottom');
    else if (r.key === 'g' && (list[j + 1]?.key === 'e' || list[j + 1]?.key === 'E')) add('word motions');
    else if (WORD.has(r.key)) add('word motions');
    else if (LINE.has(r.key)) add('a dash along the line');
    else if (FILE.has(r.key)) add('a jump to the top or bottom');
    else if (r.key === '%') add('a bracket jump');
    else if (r.key === '{' || r.key === '}') add('paragraph motions');
  }
  const order = ['a find motion', 'a search', 'word motions', 'a dash along the line', 'a jump to the top or bottom', 'paragraph motions', 'a bracket jump'];
  const top = order.filter((k) => kinds.includes(k)).slice(0, 2);
  return top.length ? top.join(' and ') : 'single steps';
}

/** The kind of change the keys make, in words (hint rung 1). Null when they only move. */
function changeFamily(list: KeyRole[]): string | null {
  const has = (role: Role, key?: string) => list.some((r) => r.role === role && (key === undefined || r.key === key));
  const firstOp = list.find((r) => r.role === 'op');
  if (has('ex')) {
    // the first command's name, after its range (numbers, `.`, `$`, `%`, marks, offsets)
    const text = list
      .filter((r) => r.role === 'cmdtext')
      .map((r) => r.key)
      .join('')
      .replace(/^(?:[\s%.$\d,;+-]|'[\s\S])*/, '');
    if (/^s(u|ub|ubs|ubstitute)?\W/.test(text) || text === 's') return 'a substitute command';
    if (/^&/.test(text)) return 'the last substitute, repeated';
    if (/^norm/.test(text)) return 'an Ex command that replays Normal-mode keys';
    if (/^(g|v)(lobal)?\W/.test(text)) return 'a global command';
    if (/^(m|mo|mov|move|t|co|cop|copy)[^a-z]/.test(text)) return 'a line moved or copied by its number';
    if (/^(d|de|del|dele|delet|delete|y|ya|yan|yank)([^a-z]|$)/.test(text)) return 'an Ex command over a range of lines';
    return 'an Ex command';
  }
  if (has('edit', '&')) return 'the last substitute, repeated';
  if (has('macro')) return 'a recorded macro';
  if (has('repeat')) {
    const cut = list.findIndex((r) => r.role === 'repeat');
    const first = changeFamily(list.slice(0, cut)) ?? 'a change';
    return `${first}, repeated with the dot`;
  }
  if (has('visual', '<C-v>')) return 'a Visual block';
  if (has('visual')) return 'a Visual-mode selection';
  if (has('objsel')) {
    const op = firstOp?.key;
    const verb = op === 'c' ? 'a change' : op === 'y' ? 'a yank' : op === 'd' ? 'a delete' : 'an operator';
    return `${verb} with a text object${has('edit', 'p') || has('edit', 'P') ? ', then a put' : ''}`;
  }
  if (firstOp) {
    const at = list.indexOf(firstOp);
    const after = list.slice(at + 1).find((r) => r.role !== 'count' && r.role !== 'op');
    const doubled = list[at + 1]?.role === 'op';
    if (doubled) return 'a whole-line operator';
    if (after?.role === 'find') return 'an operator with a find motion';
    if (after?.role === 'search') return 'an operator with a search';
    return 'an operator with a motion';
  }
  if (has('edit', 'D')) return 'a delete to the end of the line';
  if (has('insert', 'C')) return 'a change to the end of the line';
  if (has('edit', 'p') || has('edit', 'P')) {
    if (has('edit', 'x') || has('edit', 'X')) return 'a delete and a put';
    return 'a put';
  }
  if (has('insert', 'o') || has('insert', 'O')) return 'opening a new line';
  if (has('insert', 'A') || has('insert', 'I')) return 'an insert at one end of the line';
  if (has('insert', 's') || has('insert', 'S')) return 'a substitute (delete, then type)';
  if (has('insert')) return 'an insert at the cursor';
  if (has('edit', 'r')) return 'a one-character replace';
  if (has('edit', '~')) return 'a case flip';
  if (has('edit', 'x') || has('edit', 'X')) return 'a character delete';
  if (has('edit', 'J')) return 'a line join';
  if (has('edit')) return 'a one-key edit';
  return null;
}

/** The skill family of a solution in words (hint rung 1), e.g. "a change with a text object". */
export function familyOf(keys: string | readonly string[]): string {
  const list = roles(keys);
  const change = changeFamily(list);
  const counted = list.some((r) => r.role === 'count');
  const base = change ?? motionFamily(list);
  return counted ? `${base} (a count helps)` : base;
}
