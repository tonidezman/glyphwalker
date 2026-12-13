/**
 * Script rooms: the Undertext's editable land. A room is a block of rune-stones that IS a text buffer, one
 * line per row of tiles. Its lectern opens the buffer to real Vim (src/world/lectern.ts); everything here is
 * pure: how text becomes terrain, and which keys a lectern lets through.
 *
 *   a space        a gap: the room's ground shows through (a river, a floor, the raw-text sea)
 *   a-z, 0-9, ...  a stone to stand on
 *   A-Z            a raised stone, a wall
 *   OPEN           (a whole word) a doorway: open stones, whatever their case
 *   SHUT           (a whole word) a door, still shut
 *   ember          a line with "ember" anywhere in it burns: all its stones are embers
 *
 * A woven room (`tears`) holds only while each of its lines keeps a raised stone: a line lowered whole tears away, and
 * the gap shows where it was.
 */
import { exCommandName } from '../vim/telemetry';
import type { Terrain } from './logic';

export interface RoomDef {
  /** Shown at the lectern. */
  name: string;
  /** The name is a plural ("The Shutters"): the room lies open as they "lie open". */
  plural?: boolean;
  /** The stones as the room is found. */
  text: string[];
  /** What `:e!` brings back, when the room was found already changed (the Overwriter deleted it and never wrote). */
  disk?: string[];
  /** The footprint in tiles: lines past `h` and characters past `w` lie under the land, unseen. */
  w: number;
  h: number;
  /** The ground a gap shows. */
  gap: Terrain;
  /** Woven: a line with no raised stone left in it cannot hold, and tears away into the gap (a doorway holds, a ruin falls). */
  tears?: boolean;
  /**
   * What every command line run at this lectern must show of the technique its hint insists on (the Mirror wants its
   * words caught and written back, not spelled out): a line `pattern` does not match is refused with `why`.
   */
  insist?: { pattern: RegExp; why: string };
  /** The runes this lectern answers to: Visual selections (`v`) or the ex commands of a rune (`:m` `:s` `:g` `:norm`). */
  runes: string[];
  /** Runes the solution's inner commands use (`:g/ember/d` runs `:d`, a Range Chain command): owned, not answered to. */
  inner?: string[];
  /** One way to open it, in Vim key notation from the room as found: the tests replay it through the engine. */
  solution: string;
  /** The stones once `solution` has run (the flood fill opens the room with these). */
  solved: string[];
  /** The lectern's inscription. */
  hint: string[];
}

/**
 * A room found already deleted (it has `disk`: the Overwriter ran `:%d` and never wrote) is solved by taking that
 * deletion back, with `u` or `:e!`: it cannot be solved "without undoing anything".
 */
export const solvedByUndo = (def: Pick<RoomDef, 'disk'>): boolean => def.disk !== undefined;

/** Every rune a room asks of the hero: what its lectern answers to, and what its solution runs inside that. */
export const roomNeeds = (def: RoomDef): string[] => [...def.runes, ...(def.inner ?? [])];

/** Rooms' edited text rides in the save, by room id (a room at its found text is left out). */
export interface ScriptBook {
  scripts?: Record<string, string[]>;
}

export interface RoomCell {
  t: Terrain;
  glyph: string | null;
  hot: boolean;
  /** A raised stone: a wall with a letter on it. */
  wall: boolean;
  door?: 'shut' | 'open';
  /** What a raised stone stands on (its terrain is a wall's). */
  ground?: Terrain;
}

/** A line that burns: "ember" is somewhere in it. */
export const burns = (line: string): boolean => line.includes('ember');

/** A woven room's line that has torn away: stones in it, and not one of them raised. */
export const torn = (def: Pick<RoomDef, 'tears'>, line: string): boolean => !!def.tears && /\S/.test(line) && !/[A-Z]/.test(line);

/** Columns covered by each whole-word occurrence of `word` in `line`. */
function wordCols(line: string, word: string): Set<number> {
  const out = new Set<number>();
  const re = new RegExp(`(?<![A-Za-z0-9_])${word}(?![A-Za-z0-9_])`, 'g');
  for (let m = re.exec(line); m; m = re.exec(line)) for (let i = 0; i < word.length; i++) out.add(m.index + i);
  return out;
}

/** The terrain a room's text makes, `h` rows of `w` cells. */
export function roomCells(def: Pick<RoomDef, 'w' | 'h' | 'gap' | 'tears'>, lines: readonly string[]): RoomCell[][] {
  const rows: RoomCell[][] = [];
  for (let y = 0; y < def.h; y++) {
    // a torn line has fallen away: its stones are gone into the gap
    const line = torn(def, lines[y] ?? '') ? '' : (lines[y] ?? '');
    const hot = burns(line);
    const open = wordCols(line, 'OPEN');
    const shut = wordCols(line, 'SHUT');
    const row: RoomCell[] = [];
    for (let x = 0; x < def.w; x++) {
      const ch = line[x] ?? ' ';
      if (ch === ' ' || ch === '\t') row.push({ t: def.gap, glyph: null, hot: false, wall: false });
      else if (open.has(x)) row.push({ t: def.gap, glyph: ch, hot: false, wall: false, door: 'open' });
      else if (/[A-Z]/.test(ch)) row.push({ t: '#', glyph: ch, hot: false, wall: true, door: shut.has(x) ? 'shut' : undefined, ground: def.gap });
      else row.push({ t: def.gap, glyph: ch, hot, wall: false });
    }
    rows.push(row);
  }
  return rows;
}

/* ---------- the lectern's rules ---------- */

/** The runes of Act III, which edit the stones at a lectern, with the commands each one brings. */
export const EDIT_RUNES = ['v', ':m', ':s', ':g', ':norm'] as const;

/** The rune an ex command (as the engine names it, see exCommandName) belongs to; null for a free one. */
const EX_RUNE: Readonly<Record<string, string | null>> = {
  ':s': ':s',
  ':&': ':s',
  ':&&': ':s',
  ':~': ':s',
  ':g': ':g',
  ':v': ':g',
  ':normal': ':norm',
  ':d': ':m',
  ':y': ':m',
  ':m': ':m',
  ':t': ':m',
  ':j': ':m',
  ':put': ':m',
  ':sort': ':m',
  ':>': ':m',
  ':<': ':m',
  ':range': null,
  ':undo': null,
  ':redo': null,
  ':noh': null,
};

/** Commands the world answers at a lectern itself: leaving, restoring, saving, the grimoire and the map. */
const WORLD_EX = /^(e|ed|edi|edit|q|qu|qui|quit|wq|x|xi|xit|exi|exit|w|wr|wri|writ|write|h|he|hel|help|map|ls|mes|mess|messa|messag|message|messages)!?$/;

/** One command of a line that chains several with `|`, and the rune it belongs to. */
export interface ExPart {
  text: string;
  outer: string | null;
}

/** What a command line typed at a lectern asks for. */
export type ExVerdict =
  /** `parts`: a line of commands chained with `|`, each with its own rune (`outer` is the first one's). */
  | { kind: 'edit'; outer: string | null; nested: string[]; parts?: ExPart[] }
  | { kind: 'world'; cmd: string }
  | { kind: 'refuse'; why: string };

/** The command a `:g` / `:v` line runs on each match (empty when none is given: Vim's default `:p`). */
function globalCommand(rest: string): string | null {
  const m = /^(g|gl|glo|glob|globa|global|v|vg|vgl|vglo|vglob|vgloba|vglobal)(!?)(.)/.exec(rest);
  if (!m) return null;
  const delim = m[3];
  let i = m[0].length;
  while (i < rest.length && rest[i] !== delim) i += rest[i] === '\\' ? 2 : 1;
  return rest.slice(i + 1);
}

/** Strip the range off a command line, as exCommandName does. */
const afterRange = (text: string) =>
  text.replace(/^[\s:]*/, '').replace(/^(%|[.$\d]+|'.|\/(\\.|[^/])*\/?|\?(\\.|[^?])*\??|[+-]\d*|[,;\s])*/, '');

/** Commands that keep a `|` as their own, as the engine reads them: `:g` and `:normal` all of it, `:s` its pattern and new text. */
const KEEPS_BAR = /^(g|gl|glo|glob|globa|global|v|vg|vgl|vglo|vglob|vgloba|vglobal|norm|norma|normal|s|&&?)(?![a-zA-Z])/;

/** Where a `|` chains a second command onto a line's first, as the engine splits it (-1: nowhere). */
function chainAt(text: string): number {
  const rest = afterRange(text);
  const start = text.length - rest.length;
  const keeps = KEEPS_BAR.exec(rest);
  if (!keeps) {
    for (let i = 0; i < rest.length; i++) {
      if (rest[i] === '\\' || rest[i] === '\x16') i++;
      else if (rest[i] === '|') return start + i;
    }
    return -1;
  }
  // only `:s` with a pattern chains: after its new text, at the first `|` among the flags
  const delim = rest[1];
  if (keeps[0] !== 's' || delim === undefined || /[a-zA-Z0-9&\s\\"|]/.test(delim)) return -1;
  let i = 2;
  for (let field = 0; field < 2; field++) {
    while (i < rest.length && rest[i] !== delim) i += rest[i] === '\\' ? 2 : 1;
    i++;
  }
  const bar = rest.indexOf('|', i);
  return bar < 0 ? -1 : start + bar;
}

/** A command line split into the commands chained on it with `|`. */
export function chainParts(text: string): string[] {
  const parts: string[] = [];
  for (let at = chainAt(text); at >= 0; at = chainAt(text)) {
    parts.push(text.slice(0, at));
    text = text.slice(at + 1);
  }
  parts.push(text);
  return parts;
}

/** Read a command line typed at a lectern (without its `:`). */
export function readEx(text: string): ExVerdict {
  const parts = chainParts(text).filter((p) => p.trim() !== '');
  if (parts.length > 1) return readChain(parts);
  text = parts[0] ?? text;
  const rest = afterRange(text).trim();
  if (WORLD_EX.test(rest)) return { kind: 'world', cmd: rest };
  const name = exCommandName(text);
  if (!(name in EX_RUNE)) return { kind: 'world', cmd: rest };
  const outer = EX_RUNE[name];
  if (name === ':g' || name === ':v') {
    const inner = globalCommand(rest) ?? '';
    const nested: string[] = [];
    // each command chained inside the :g is a command of its own (split as the engine splits what it runs per line)
    for (const part of chainParts(inner)) {
      if (part.trim() === '') continue;
      const v = readEx(part);
      if (v.kind !== 'edit') return { kind: 'refuse', why: 'A sweep runs editing commands, nothing else.' };
      if (v.outer === ':g') return { kind: 'refuse', why: 'A sweep cannot ring inside another sweep.' };
      nested.push(...(v.outer ? [v.outer] : []), ...v.nested);
    }
    return { kind: 'edit', outer, nested };
  }
  // (`:normal` takes the rest as keys: a `:` in them never runs, since no line break can be typed at a lectern)
  return { kind: 'edit', outer, nested: [] };
}

/** Commands chained with `|` (as battle and golf par lines chain them): each one is judged on its own. */
function readChain(parts: string[]): ExVerdict {
  const judged: ExPart[] = [];
  const nested: string[] = [];
  for (const text of parts) {
    const v = readEx(text);
    if (v.kind === 'refuse') return v;
    if (v.kind === 'world') return { kind: 'refuse', why: 'A lectern chains editing commands, nothing else.' };
    judged.push({ text, outer: v.outer });
    nested.push(...v.nested);
  }
  return { kind: 'edit', outer: judged[0].outer, nested, parts: judged };
}

/** What happens to a key typed at a lectern. */
export type KeyVerdict =
  | { kind: 'pass' }
  | { kind: 'leave' }
  /** The key needs a rune: either one not found yet, or one this lectern does not answer to. */
  | { kind: 'rune'; rune: string }
  | { kind: 'refuse'; why: string };

const PASS: KeyVerdict = { kind: 'pass' };
const DIRECT: KeyVerdict = { kind: 'refuse', why: 'The stones do not answer to a knight\'s fingers, only to runes: a selection or a `:` command.' };
const NO_DANCE: KeyVerdict = { kind: 'refuse', why: 'A lectern keeps no dances: record them out in the land.' };
const NO_PUT: KeyVerdict = { kind: 'refuse', why: 'Stones cannot be carried: move lines with `:m`, copy them with `:t`.' };

/**
 * Normal-mode motions and other keys that change nothing (counts, marks, searches, jumps), and undo: `u`, Ctrl-r and
 * `U` only ever bring back text the room has held (this engine answers `U` itself, with "use u").
 */
const MOVES = new Set([
  'h', 'j', 'k', 'l', 'w', 'W', 'b', 'B', 'e', 'E', '0', '^', '$', '|', 'G', '{', '}', '%', '(', ')', 'H', 'M', 'L',
  'n', 'N', '*', '#', ';', ',', '+', '-', '_', ' ', '<Space>', '<CR>', '<BS>', '<Left>', '<Right>', '<Up>', '<Down>',
  '<Home>', '<End>', '<C-d>', '<C-u>', '<C-f>', '<C-b>', '<C-e>', '<C-y>', '<C-n>', '<C-p>', '<C-j>', '<C-o>', '<C-i>',
  '<Tab>', '/', '?', 'f', 'F', 't', 'T', 'm', "'", '`', '"', 'g', 'z', 'Z', '[', ']', ':', 'u', 'U', '<C-r>', '.', '<C-g>', '<C-l>',
]);
/** After `g`: the motions and the commands that only look. */
const G_MOVES = new Set(['g', 'e', 'E', '_', 'j', 'k', 'm', 'M', '0', '^', '$', '*', '#', "'", '`', ';', ',', 'o', 'd', 'D', '<Down>', '<Up>']);
/** Keys that type text in Insert mode, or take it back. */
const INSERT_OK = new Set(['<BS>', '<C-h>', '<C-w>', '<C-u>', '<Esc>', '<C-c>', '<C-[>', '<Space>', ' ']);

/** The keys of a pending Normal command past its count and register (`3"a` → ''); null while a register name is due. */
function core(pending: string): string | null {
  let i = 0;
  for (;;) {
    if (pending[i] === '"') i += 2;
    else if (/[1-9]/.test(pending[i] ?? '') || (i > 0 && pending[i] === '0' && /\d/.test(pending[i - 1]))) i++;
    else break;
  }
  return i > pending.length ? null : pending.slice(i);
}

/**
 * Judge one key at a lectern from the editor's state: the mode, the keys of the command so far and the command
 * line being typed (with its `:` or `/`). Motions, counts, marks, searches and undo are free; a selection needs the
 * Selection Silk and a lectern that answers to it; a command line is judged when it is run (see readEx); a direct
 * edit (`x`, `dd`, `i`, `p` ...) is never let through. Esc with nothing pending steps back from the lectern.
 */
export function judgeKey(mode: string, pending: string, key: string): KeyVerdict {
  if (mode === 'insert') {
    if (INSERT_OK.has(key)) return PASS;
    if (key.length === 1 && key >= ' ' && key <= '~') return PASS;
    return { kind: 'refuse', why: 'Here the stones only take letters typed in a row: no new lines, no tricks.' };
  }
  // a typed line break (or a register holding one) would let a `:normal` run a second command
  if (mode === 'cmdline') return key === '<C-v>' || key === '<C-q>' || key === '<C-r>' ? { kind: 'refuse', why: 'A lectern\'s command line takes only what you type.' } : PASS;
  if (mode === 'visual' || mode === 'vline' || mode === 'vblock') {
    if (key === 'p' || key === 'P') return NO_PUT;
    if (key === 'q' || key === '@') return NO_DANCE;
    return PASS;
  }
  // Normal mode
  if (key === '<Esc>') return pending === '' ? { kind: 'leave' } : PASS;
  const c = core(pending);
  if (c === null) return PASS; // a register's name
  if (c === '[' || c === ']') return key === 'p' || key === 'P' ? NO_PUT : PASS;
  if (c === 'g') {
    if (G_MOVES.has(key)) return PASS;
    if (key === 'v' || key === 'n' || key === 'N') return { kind: 'rune', rune: 'v' };
    if (key === '&') return { kind: 'rune', rune: ':s' };
    return DIRECT;
  }
  if (c !== '') return PASS; // the argument of a mark, a seek, a register, `z` or `Z`
  if (/^[0-9]$/.test(key)) return PASS;
  if (MOVES.has(key)) return PASS;
  if (key === 'v' || key === 'V' || key === '<C-v>' || key === '<C-q>') return { kind: 'rune', rune: 'v' };
  if (key === '&') return { kind: 'rune', rune: ':s' };
  if (key === 'q' || key === '@') return NO_DANCE;
  if (key === 'p' || key === 'P' || key === 'y' || key === 'Y') return NO_PUT;
  return DIRECT;
}
