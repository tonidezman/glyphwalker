import type { CommandKind } from './types';

/**
 * Canonical names for command telemetry: counts, registers and character
 * arguments are dropped and aliases folded, so `3dw`, `"add`, `fx` and `cib`
 * report as `dw`, `dd`, `f` and `ci(`.
 */

/** The parts of a parsed command the name is made from. */
export interface CommandParts {
  op: string | null;
  key: string;
  arg: string | null;
  force?: 'v' | 'V';
}

const OBJECT_ALIAS: Record<string, string> = { b: '(', ')': '(', B: '{', '}': '{', ']': '[', '>': '<' };

const MOTIONS = new Set([
  'h', 'j', 'k', 'l', 'w', 'W', 'b', 'B', 'e', 'E', '0', '^', '$', '|', 'G', '{', '}', '%', '(', ')',
  'H', 'M', 'L', 'n', 'N', '*', '#', ';', ',', '+', '-', '_', ' ', '<CR>', '<BS>', '<Left>', '<Right>',
  '<Up>', '<Down>', '<Home>', '<End>', '<C-d>', '<C-u>', '<C-f>', '<C-b>', '<C-n>', '<C-p>', '<C-j>',
  'f', 'F', 't', 'T', '`', "'", '/', '?', '[(', '[{', '])', ']}', 'gg', 'ge', 'gE', 'g_', 'gj', 'gk',
  'g*', 'g#', "g'", 'g`', '<C-o>', '<Tab>', 'g;', 'g,',
]);
const INSERTS = new Set(['i', 'a', 'I', 'A', 'o', 'O', 'R', 'gi', 'gI']);
const EDITS = new Set([
  'x', 'X', 'D', 'C', 's', 'S', 'Y', '~', 'J', 'gJ', 'p', 'P', 'gp', 'gP', 'r', '<C-a>', '<C-x>', '<Del>',
]);
const VISUAL_ENTRY = new Set(['v', 'V', '<C-v>', 'gv', 'gn', 'gN']);

/** Name and kind of a Normal or Visual mode command (`visual`: typed in Visual mode). */
export function describeCommand(c: CommandParts, visual: boolean): { name: string; kind: CommandKind } {
  const { op, key, arg } = c;
  const object = (o: string | null) => (o === null ? '' : (OBJECT_ALIAS[o] ?? o));
  if (key === ':') return { name: ':', kind: 'ex' };
  if (op) {
    if (key === 'dbl') return { name: op + op[op.length - 1], kind: 'operator' };
    const force = c.force ?? '';
    if (key === 'i' || key === 'a') return { name: op + force + key + object(arg), kind: 'operator' };
    return { name: op + force + key, kind: 'operator' };
  }
  if (MOTIONS.has(key)) return { name: key, kind: 'motion' };
  if (visual) {
    if (key === 'i' || key === 'a') return { name: 'v_' + key + object(arg), kind: 'visual' };
    return { name: 'v_' + key, kind: 'visual' };
  }
  if (INSERTS.has(key)) return { name: key, kind: 'insert' };
  if (EDITS.has(key)) return { name: key, kind: 'operator' };
  if (VISUAL_ENTRY.has(key)) return { name: key, kind: 'visual' };
  switch (key) {
    case '&':
    case 'g&':
      return { name: key, kind: 'ex' };
    case 'q':
      return { name: 'q' + (arg ?? ''), kind: 'macro' };
    case '@':
      return { name: '@' + (arg ?? ''), kind: 'macro' };
    case 'z':
    case 'Z':
      return { name: key + (arg ?? ''), kind: 'other' };
  }
  return { name: key, kind: 'other' };
}

// The Ex commands the engine runs: shortest abbreviation, full name, reported name.
const EX_NAMES: [string, string, string][] = [
  ['s', 'substitute', ':s'], ['g', 'global', ':g'], ['v', 'vglobal', ':v'], ['d', 'delete', ':d'],
  ['y', 'yank', ':y'], ['m', 'move', ':m'], ['co', 'copy', ':t'], ['t', 't', ':t'], ['j', 'join', ':j'],
  ['norm', 'normal', ':normal'], ['noh', 'nohlsearch', ':noh'], ['sor', 'sort', ':sort'], ['pu', 'put', ':put'],
  ['u', 'undo', ':undo'], ['red', 'redo', ':redo'],
];

/** `:s`, `:g`, `:normal`, ...: the name of an Ex command line, without its range and arguments. */
export function exCommandName(text: string): string {
  const rest = text
    .replace(/^[\s:]*/, '')
    .replace(/^(%|[.$\d]+|'.|\/(\\.|[^/])*\/?|\?(\\.|[^?])*\??|[+-]\d*|[,;\s])*/, '');
  if (rest === '') return ':range';
  const word = /^([a-zA-Z]+|&&?|[<>!=#@*~])/.exec(rest);
  if (!word) return ':' + rest[0];
  const w = word[1];
  for (const [short, full, name] of EX_NAMES) {
    if (w.length >= short.length && full.startsWith(w)) return name;
  }
  return ':' + w;
}
