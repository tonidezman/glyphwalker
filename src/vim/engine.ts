import type { CommandEvent, CommandKind, FeedResult, MotionType, Pos, VimMode, VimOptions } from './types';
import { decodeKeys, encodeToken, parseKeys } from './keys';
import {
  bckEndWord,
  bckWord,
  cmpPos,
  colAtVcol,
  endWord,
  findChar,
  findPar,
  firstNonBlank,
  fwdWord,
  indentOf,
  isBlank,
  isBlankLine,
  isWordChar,
  vcolOf,
} from './motions';
import {
  type TextObject,
  blockObject,
  extendParagraph,
  paragraphObject,
  quoteObject,
  tagObject,
  wordObject,
} from './textobjects';
import { compilePattern, patternRefusal, patternSpansLines } from './pattern';
import { matchPair, unclosedAfter, unclosedBefore } from './brackets';
import {
  type Block,
  blockCorners,
  blockOf,
  blockPrep,
  blockRanges,
  cellsOf,
  deleteBlock,
  insertIntoBlock,
  mapBlock,
  putBlock,
  putOnEachRow,
  replaceBlock,
  shiftBlock,
  yankBlock,
  yankWidth,
} from './block';
import { addAt, addInRange } from './numbers';
import { NO_OFFSET, type SearchOffset, findMatches, gnSelect, parseSearch, searchWithOffset } from './search';
import { findSentence, sentenceObject } from './sentence';
import { JUMPLISTSIZE, adjustPos, cleanupJumps, isNodelMark, joinPos } from './marks';
import { describeCommand, exCommandName } from './telemetry';
import { reindent, reindentProblem } from './reindent';
import {
  MISSING_CMDWIN,
  MISSING_EXPR,
  MISSING_FILTER,
  MISSING_G,
  MISSING_INSERT,
  MISSING_KEYS,
  MISSING_OPERATORS,
  MISSING_WINDOW,
  missingBracket,
  missingRegister,
} from './unsupported';

/** A fully typed normal/visual-mode command. */
interface Cmd {
  reg: string | null;
  count: number | null;
  op: string | null;
  key: string;
  arg: string | null;
  /** o_v / o_V: force the motion charwise (toggling inclusiveness) or linewise. */
  force?: 'v' | 'V';
}

interface MotionResult {
  pos: Pos;
  type: MotionType;
  /** Desired column for later j/k; 'keep' leaves it alone. Defaults to pos.col. */
  want?: number | 'keep';
  jump?: boolean;
  /** The motion moved, but not as far as asked (still rings the bell). */
  bell?: boolean;
  /** Exempt from the "exclusive motion ending in column 0" adjustment. */
  noAdjust?: boolean;
}

interface Register {
  text: string;
  linewise: boolean;
  /** Blockwise register (from a Visual block): its width minus one, Vim's y_width. */
  block?: number;
}

interface UndoEntry {
  lines: string[];
  /** Cursor before the change was made. */
  cursor: Pos;
  /** First row the change covered, when it may leave leading rows untouched. */
  top?: number;
  /** Marks a-z and the Visual area from before the change, put back by undo (Vim's uh_namedm). */
  marks?: MarkSnapshot;
}

interface MarkSnapshot {
  named: [string, Pos][];
  visual: { last: VisualState & { end: Pos; eol: boolean }; lt?: Pos; gt?: Pos } | null;
}

/**
 * What "." repeats after a put over a selection: only the delete, on as much text, as Vim's nv_put() leaves its redo
 * buffer (the put itself is never redone); `P` keeps the registers, so its delete goes to the black hole.
 */
const putRedo = (cmd: Cmd, op: 'p' | 'P'): Cmd => ({ ...cmd, key: 'd', arg: null, count: null, reg: op === 'P' ? '_' : null });

interface VisualShape {
  linewise: boolean;
  /** A Visual block; `cols` is then its width in screen columns. */
  block?: boolean;
  rows: number;
  /** Width on a single line, or the end column when spanning lines. */
  cols: number;
  eol: boolean;
}

/** I, A or c on a Visual block: what Esc needs to copy the typed text to the other rows. */
interface BlockInsert {
  b: Block;
  append: boolean;
  /** Where typing started on the first row, and that row's length and indent (in characters) then. */
  col: number;
  before: number;
  indent: number;
  /** c (op_change()) rather than I or A (op_insert()): they follow an indent change differently. */
  change?: boolean;
  /** Where I and A leave the cursor once the text is copied. */
  cursorCol?: number;
}

interface DotRecord {
  cmd: Cmd;
  visual: VisualShape | null;
  insertKeys: string[] | null;
}

interface InsertSession {
  kind: string;
  count: number;
  keys: string[];
  replace: boolean;
  /** Replace mode: what each typed character overwrote (null = appended). */
  replaced: (string | null)[];
  /** Where typing began; CTRL-W / CTRL-U stop here once before going further. */
  start: Pos;
  block?: BlockInsert;
  /** Restarted by an arrow key or CTRL-O and nothing typed since (Vim's arrow_used). */
  restarted?: boolean;
}

interface VisualState {
  mode: 'visual' | 'vline' | 'vblock';
  start: Pos;
}

const BRACKETS: Record<string, [string, string]> = {
  '(': ['(', ')'],
  ')': ['(', ')'],
  b: ['(', ')'],
  '[': ['[', ']'],
  ']': ['[', ']'],
  '{': ['{', '}'],
  '}': ['{', '}'],
  B: ['{', '}'],
  '<': ['<', '>'],
  '>': ['<', '>'],
};
const OBJECT_CHARS = 'wWsp"\'`()b[]{}B<>t';

const SIMPLE_MOTIONS = new Set([
  'h', 'j', 'k', 'l', 'w', 'W', 'b', 'B', 'e', 'E', '0', '^', '$', '|', 'G', '{', '}', '%', '(', ')',
  'H', 'M', 'L', 'n', 'N', '*', '#', ';', ',', '+', '-', '_', ' ',
  '<CR>', '<BS>', '<Left>', '<Right>', '<Up>', '<Down>', '<Home>', '<End>',
  '<C-d>', '<C-u>', '<C-f>', '<C-b>', '<C-n>', '<C-p>', '<C-j>',
]);
const ARG_MOTIONS = new Set(['f', 'F', 't', 'T', '`', "'"]);
const G_MOTIONS = new Set(['g', 'e', 'E', '_', 'j', 'k', '*', '#', 'n', 'N']);
const NORMAL_COMMANDS = new Set([
  'x', 'X', 's', 'S', 'D', 'C', 'Y', '~', 'J', 'p', 'P', 'u', '.', 'i', 'a', 'I', 'A', 'o', 'O',
  'R', 'v', 'V', '<C-v>', ':', '&', '<Del>', '<C-r>', '<C-a>', '<C-x>', '<C-l>', '<C-g>', '<C-e>',
  '<C-y>', '<C-o>', '<Tab>',
]);
const VISUAL_COMMANDS = new Set([
  'd', 'x', 'X', 'D', 'y', 'Y', 'c', 's', 'C', 'S', 'R', '>', '<', '=', '~', 'u', 'U', 'J', 'p',
  'P', 'o', 'O', 'v', 'V', '<C-v>', ':', '<Del>', 'I', 'A', '!', '<C-a>', '<C-x>', '<C-l>', '<C-g>',
  '<C-e>', '<C-y>',
]);
/** Commands taking one more key as argument. */
const ARG_COMMANDS = new Set(['r', 'm', 'q', '@', 'z', 'Z']);
const G_COMMANDS_NORMAL = new Set(['J', 'i', 'I', 'v', 'p', 'P', '&', ';', ',']);
const G_COMMANDS_VISUAL = new Set(['~', 'u', 'U', '?', 'J', 'v', '<C-a>', '<C-x>']);
/** Non-operator normal commands that modify the buffer (refused when readonly). */
const CHANGE_COMMANDS = new Set([
  'x', 'X', 's', 'S', 'D', 'C', '~', 'J', 'p', 'P', '.', 'i', 'a', 'I', 'A', 'o', 'O', 'R', '&',
  '<Del>', '<C-a>', '<C-x>', 'r', 'gJ', 'gi', 'gI', 'gp', 'gP', 'g&', 'u', '<C-r>',
]);

const KEY_BUDGET = 50000;

/**
 * How far a command may grow the buffer. Vim's own limit (E1240) is far larger; past these a game
 * buffer only gets slow to draw and to compare, so commands check them before building anything.
 */
const MAX_LINES = 10000;
const MAX_CHARS = 1_000_000;
const E1240 = 'E1240: Resulting text too long';

/** Array splice that does not spread `items` into arguments: a long list would overflow the stack. */
function spliceArray<T>(arr: T[], start: number, deleteCount: number, items: readonly T[]): T[] {
  if (items.length <= 1000) return arr.splice(start, deleteCount, ...items);
  const tail = arr.splice(start, arr.length - start);
  const removed = tail.splice(0, deleteCount);
  for (const x of items) arr.push(x);
  for (const x of tail) arr.push(x);
  return removed;
}

/** `block` repeated `n` times. */
function repeatLines(block: readonly string[], n: number): string[] {
  const all: string[] = [];
  for (let i = 0; i < n; i++) for (const line of block) all.push(line);
  return all;
}

/** Vim's valid_yank_reg(reg, TRUE) fails: ". : and / can be read but not written. */
function readOnlyRegister(reg: string | null): boolean {
  return reg === '.' || reg === ':' || reg === '/';
}

/** Line breaks in a text. */
function breaks(text: string): number {
  let n = 0;
  for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) n++;
  return n;
}
const MAX_MACRO_DEPTH = 100;

function splitText(text: string): string[] {
  const t = text.replace(/\r\n?/g, '\n');
  return (t.endsWith('\n') ? t.slice(0, -1) : t).split('\n');
}

function isChar(tok: string): boolean {
  return tok.length === 1 || (tok.length === 2 && tok.codePointAt(0)! > 0xffff);
}

function toggleCase(s: string): string {
  let out = '';
  for (const ch of s) {
    const up = ch.toUpperCase();
    out += ch === up ? ch.toLowerCase() : up;
  }
  return out;
}

function rot13(s: string): string {
  return s.replace(/[a-zA-Z]/g, (ch) => {
    const base = ch <= 'Z' ? 65 : 97;
    return String.fromCharCode(((ch.charCodeAt(0) - base + 13) % 26) + base);
  });
}

function indentWidth(line: string): number {
  let w = 0;
  for (const ch of line) {
    if (ch === ' ') w++;
    else if (ch === '\t') w += 8 - (w % 8);
    else break;
  }
  return w;
}

/** The text typed in an Insert session, for the "." register. */
function insertedText(keys: readonly string[]): string {
  let out = '';
  for (const k of keys) {
    if (k === '<CR>') out += '\n';
    else if (k === '<Tab>') out += '\t';
    else if (isChar(k)) out += k;
  }
  return out;
}

function sameLines(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function isAbbrev(name: string, full: string, min: number): boolean {
  return name.length >= min && full.startsWith(name);
}

/** The command being typed, for onCommand. */
interface CommandDraft {
  keys: string[];
  before: string[];
  name: string | null;
  kind: CommandKind;
  count: number | null;
  register: string | null;
  bell: boolean;
}

export class Vim {
  /** Called with every completed command; see CommandEvent. */
  onCommand: ((e: CommandEvent) => void) | null = null;
  private draft: CommandDraft | null = null;
  /** Insert mode resumed after a CTRL-O command: that command is complete, and so named the next. */
  private resumedNow = false;
  private resumedName: string | null = null;
  private L: string[] = [''];
  private cur: Pos = { row: 0, col: 0 };
  private _mode: VimMode = 'normal';
  /** Desired column for vertical movement; Infinity after `$`. */
  private want = 0;
  private keys: string[] = [];
  private regs = new Map<string, Register>();
  private undoStack: UndoEntry[] = [];
  private redoStack: (UndoEntry & { before: Pos })[] = [];
  private undoOpen = false;
  /** The open undo step is dropped again if it turns out to change nothing. */
  private undoSoft = false;
  /** >0 while several commands must form one undo step (dot, ex commands). */
  private hold = 0;
  private vstart: Pos | null = null;
  private lastVisual: (VisualState & { end: Pos; eol: boolean }) | null = null;
  private marks = new Map<string, Pos>();
  /** Vim's w_prev_pcmark: the context mark before the last jump, until checkpcmark() looks at it. */
  private prevPc: Pos | null = null;
  /** The jump list and where CTRL-O / CTRL-I are in it. */
  private jumps: Pos[] = [];
  private jumpIdx = 0;
  /** The change list, where g; / g, are in it, and whether a new undo step has begun. */
  private changes: Pos[] = [];
  private changeIdx = 0;
  private newChange = false;
  private lastFind: { key: string; ch: string } | null = null;
  private lastSearch: { pat: string; forward: boolean; off: SearchOffset } | null = null;
  private hl = false;
  private dot: DotRecord | null = null;
  private pendingDot: DotRecord | null = null;
  private dotting = 0;
  private ins: InsertSession | null = null;
  private insRepeating = false;
  private insRegPending = false;
  /** Insert mode is waiting for more keys of a Ctrl-V or of a refused command. */
  private insWait:
    | { kind: 'literal'; hex: boolean; octal: boolean; unicode: string; code: number; digits: number }
    | { kind: 'swallow'; left: number; ctrlOnly: boolean }
    | null = null;
  /**
   * Insert-mode CTRL-O: one Normal-mode command runs, then Insert (or Replace)
   * mode resumes. With `old`, "." repeats `dot` meanwhile, not the insert.
   */
  private insRestart: {
    replace: boolean;
    atEol: boolean;
    row: number;
    old: boolean;
    dot: DotRecord | null;
    /** Set once the CTRL-O key itself is processed; the next finished command resumes Insert mode. */
    armed: boolean;
  } | null = null;
  /** The change "." repeated before the current insert began (Vim's old_redobuff). */
  private dotBefore: DotRecord | null = null;
  /** Keys typed in the last Insert session, for Ctrl-A / Ctrl-@. */
  private lastInsertKeys: string[] | null = null;
  private cmdPrefix = '';
  private cmdText = '';
  private cmdCmd: Cmd | null = null;
  private cmdVisual: VisualState | null = null;
  private cmdFromVisual = false;
  private cmdLiteral = false;
  private cmdRegPending = false;
  /** Keys of a pending "= command, restored when the expression prompt is done. */
  private cmdPendingKeys: string[] | null = null;
  /** The command line was opened from Insert mode (Ctrl-R =) and returns there. */
  private cmdToInsert = false;
  /** Keys still to be eaten by a refused command-line key (Ctrl-K digraphs). */
  private cmdSwallow = 0;
  private history: Record<':' | '/', string[]> = { ':': [], '/': [] };
  /** Index into the history while browsing it with <Up> / <Down>, and the typed prefix. */
  private histPos: number | null = null;
  private histPrefix = '';
  private recordReg: string | null = null;
  private recBuf: string[] = [];
  private lastMacro: string | null = null;
  private macroDepth = 0;
  private budget = KEY_BUDGET;
  private lastSub: { pat: string; rep: string; flags: string } | null = null;
  /** The last replacement string with its `~` expanded, for the next `~`. */
  private prevSub = '';
  private lastEx: string | null = null;
  private globalBusy = 0;
  /** While :global runs: which lines are still waiting for their command. */
  private gmarks: boolean[] | null = null;
  /** While `.` repeats a block command: the block's columns, kept even on short lines. */
  private redoBlock: { start: number; end: number } | null = null;
  /** Vim's "buffer is empty" flag: set once the last line has been deleted. */
  private mlEmpty = false;
  private _message = '';
  private _keyCount = 0;
  /** A failure that also aborts a running macro / :normal. */
  private bell = false;
  /** A failure that only rings the bell. */
  private softBell = false;
  /** A change was refused because the buffer is readonly (survives :normal / :global). */
  private roRefused = false;
  private exOut: string | null = null;
  /** searchMatches()'s matches per line text, for the pattern they were found with. */
  private hlCache: { pat: string; re: RegExp; byLine: Map<string, { col: number; length: number }[]> } | null = null;
  private readonly ro: boolean;
  private readonly sw: number;

  constructor(opts: VimOptions) {
    this.ro = !!opts.readonly;
    this.sw = Math.max(1, opts.shiftwidth ?? 2);
    this.onCommand = opts.onCommand ?? null;
    this.reset(opts.text, opts.cursor);
  }

  // ---------------------------------------------------------------- public

  get lines(): string[] {
    return this.L;
  }

  get cursor(): Pos {
    // Visual mode can internally rest on the line break; report the last character.
    const max = this._mode === 'insert' ? Infinity : Math.max(0, this.L[this.cur.row].length - 1);
    return { row: this.cur.row, col: Math.min(this.cur.col, max) };
  }

  get mode(): VimMode {
    return this._mode;
  }

  get pending(): string {
    return this.keys.join('');
  }

  get cmdline(): string | null {
    if (this._mode !== 'cmdline') return null;
    const shown = Array.from(this.cmdText, (ch) => {
      const code = ch.charCodeAt(0);
      return code < 32 ? '^' + String.fromCharCode(code + 64) : ch;
    }).join('');
    return this.cmdPrefix + shown;
  }

  get message(): string {
    return this._message;
  }

  get keyCount(): number {
    return this._keyCount;
  }

  get searchPattern(): string | null {
    return this.hl && this.lastSearch ? this.lastSearch.pat : null;
  }

  feed(key: string): FeedResult {
    const before = this.L.slice();
    this.bell = false;
    this.softBell = false;
    this.roRefused = false;
    this.exOut = null;
    this._message = '';
    this.budget = KEY_BUDGET;
    this._keyCount++;
    if (this.recordReg !== null) this.recBuf.push(key);
    const draft = this.onCommand ? (this.draft ??= this.newDraft(before)) : null;
    draft?.keys.push(key);
    this.resumedNow = false;
    this.process(key);
    const result = { changed: !sameLines(before, this.L), bell: this.bell || this.softBell, ex: this.exOut };
    if (draft) {
      draft.bell ||= result.bell;
      const done = this.resumedNow || (this._mode !== 'insert' && this._mode !== 'cmdline' && !this.keys.length);
      if (done) this.emitCommand(draft);
    }
    return result;
  }

  feedKeys(keys: string): FeedResult {
    const out: FeedResult = { changed: false, bell: false, ex: null };
    for (const k of parseKeys(keys)) {
      const r = this.feed(k);
      out.changed = out.changed || r.changed;
      out.bell = out.bell || r.bell;
      if (r.ex !== null) out.ex = r.ex;
    }
    return out;
  }

  getText(): string {
    return this.L.join('\n');
  }

  /** True while the command typed after Insert-mode CTRL-O runs; Insert mode resumes after it. */
  get resumesInsert(): boolean {
    return this.insRestart !== null;
  }

  /** The register a `q` recording is going into ("recording @q"), or null when nothing is being recorded. */
  get recording(): string | null {
    return this.recordReg;
  }

  reset(text: string, cursor?: Pos): void {
    this.L = splitText(text);
    this._mode = 'normal';
    this.cur = cursor ? { row: Math.trunc(cursor.row) || 0, col: Math.trunc(cursor.col) || 0 } : { row: 0, col: 0 };
    this.clamp();
    this.syncWant();
    this.keys = [];
    this.regs.clear();
    this.undoStack = [];
    this.redoStack = [];
    this.undoOpen = false;
    this.hold = 0;
    this.vstart = null;
    this.lastVisual = null;
    this.marks.clear();
    // As when Vim reads a file: '[ and '] around it, the context mark and one
    // jump-list entry on the first line.
    this.marks.set('[', { row: 0, col: 0 });
    this.marks.set(']', { row: this.L.length - 1, col: 0 });
    this.marks.set("'", { row: 0, col: 0 });
    this.prevPc = null;
    this.jumps = [{ row: 0, col: 0 }];
    this.jumpIdx = 1;
    this.changes = [];
    this.changeIdx = 0;
    this.newChange = false;
    this.lastFind = null;
    this.lastSearch = null;
    this.hl = false;
    this.hlCache = null;
    this.dot = null;
    this.pendingDot = null;
    this.dotting = 0;
    this.ins = null;
    this.insRepeating = false;
    this.insRegPending = false;
    this.insWait = null;
    this.insRestart = null;
    this.dotBefore = null;
    this.lastInsertKeys = null;
    this.cmdPrefix = '';
    this.cmdText = '';
    this.cmdCmd = null;
    this.cmdVisual = null;
    this.cmdLiteral = false;
    this.cmdRegPending = false;
    this.cmdPendingKeys = null;
    this.cmdToInsert = false;
    this.cmdSwallow = 0;
    this.history = { ':': [], '/': [] };
    this.histPos = null;
    this.recordReg = null;
    this.recBuf = [];
    this.lastMacro = null;
    this.macroDepth = 0;
    this.lastSub = null;
    this.prevSub = '';
    this.lastEx = null;
    this.globalBusy = 0;
    this.gmarks = null;
    this.mlEmpty = false;
    this._message = '';
    this._keyCount = 0;
    this.bell = false;
    this.exOut = null;
    this.draft = null;
    this.resumedName = null;
  }

  // ------------------------------------------------------------ telemetry

  private newDraft(before: string[]): CommandDraft {
    const name = this.resumedName;
    this.resumedName = null;
    return { keys: [], before, name, kind: name ? 'insert' : 'other', count: null, register: null, bell: false };
  }

  /** Name the command being typed after its first parsed command (later ones are its macro, dot, ...). */
  private nameCommand(name: string, kind: CommandKind, count: number | null = null, register: string | null = null): void {
    const d = this.draft;
    if (!d || d.name !== null) return;
    d.name = name;
    d.kind = kind;
    d.count = count;
    d.register = register;
  }

  private emitCommand(d: CommandDraft): void {
    this.draft = null;
    this.onCommand?.({
      keys: d.keys,
      kind: d.kind,
      name: d.name ?? d.keys.join(''),
      changed: !sameLines(d.before, this.L),
      count: d.count,
      register: d.register,
      bell: d.bell,
    });
  }

  /**
   * The Visual selection. For a block (`blockwise`), `start` and `end` are its
   * upper-left and lower-right corners; selectionRanges() gives exact rows.
   */
  selection(): { start: Pos; end: Pos; linewise: boolean; blockwise?: boolean } | null {
    if (!this.visualState()) return null;
    if (this._mode === 'vblock') {
      const [tl, br] = blockCorners(this.L, this.currentBlock());
      return { start: this.clampPos(tl), end: this.clampPos(br), linewise: false, blockwise: true };
    }
    const [s, e] = this.orderedSelection();
    return { start: this.clampPos(s), end: this.clampPos(e), linewise: this._mode === 'vline' };
  }

  /**
   * The selected characters of each row as [start, end) ranges, for drawing
   * any kind of Visual selection (an empty line reports start === end).
   */
  selectionRanges(): { row: number; start: number; end: number }[] {
    if (!this.visualState()) return [];
    if (this._mode === 'vblock') return blockRanges(this.L, this.currentBlock());
    const [s, e] = this.orderedSelection();
    const out: { row: number; start: number; end: number }[] = [];
    for (let r = s.row; r <= e.row; r++) {
      const len = this.L[r].length;
      const lw = this._mode === 'vline';
      const from = lw || r > s.row ? 0 : Math.min(s.col, len);
      const to = lw || r < e.row ? len : Math.min(e.col + 1, len);
      out.push({ row: r, start: from, end: Math.max(from, to) });
    }
    return out;
  }

  /** A register's contents; `blockwise` when it was yanked from a Visual block. */
  register(name = '"'): { text: string; linewise: boolean; blockwise?: boolean } | null {
    const r = this.fetch(name);
    if (!r) return null;
    return r.block !== undefined ? { text: r.text, linewise: false, blockwise: true } : { text: r.text, linewise: r.linewise };
  }

  /**
   * Host hook: rewrite one existing line from outside, as if the file changed under the editor (a hydra's
   * head growing back). Registers, marks, the dot and the undo history are kept, no undo step is recorded,
   * and the cursor stays valid. A row outside the buffer is ignored; line breaks in `text` are dropped.
   */
  setLine(row: number, text: string): void {
    if (!Number.isInteger(row) || row < 0 || row >= this.L.length) return;
    this.L[row] = text.replace(/[\r\n]/g, '');
    this.clamp();
  }

  /** The block the current Visual block selection covers. */
  private currentBlock(): Block {
    return blockOf(this.L, this.vstart!, this.cur, this.want === Infinity);
  }

  /**
   * Every match of the active search pattern, for host-side highlighting; `from` and `to` limit it to the
   * rows [from, to) on screen. Each line's matches are remembered until the line or the pattern changes,
   * so redrawing after every key does not search the whole buffer again.
   */
  searchMatches(from = 0, to = Infinity): { row: number; col: number; length: number }[] {
    const pat = this.searchPattern;
    if (pat === null) return [];
    let hl = this.hlCache;
    if (!hl || hl.pat !== pat) hl = this.hlCache = { pat, re: compilePattern(pat), byLine: new Map() };
    if (hl.byLine.size > 2 * this.L.length + 1000) hl.byLine.clear();
    const out: { row: number; col: number; length: number }[] = [];
    const end = Math.min(this.L.length, to);
    for (let row = Math.max(0, from); row < end; row++) {
      const line = this.L[row];
      let hits = hl.byLine.get(line);
      if (!hits) {
        hits = [];
        const re = hl.re;
        re.lastIndex = 0;
        let m: RegExpExecArray | null;
        while ((m = re.exec(line))) {
          if (m[0].length === 0) {
            re.lastIndex++;
            continue;
          }
          hits.push({ col: m.index, length: m[0].length });
        }
        hl.byLine.set(line, hits);
      }
      for (const h of hits) out.push({ row, col: h.col, length: h.length });
    }
    return out;
  }

  // --------------------------------------------------------------- helpers

  private get lastRow(): number {
    return this.L.length - 1;
  }

  /** Characters in the buffer, each line break counted. */
  private size(): number {
    let n = 0;
    for (const line of this.L) n += line.length + 1;
    return n;
  }

  /**
   * Vim's E1240 with this game's limits: refuse a change that would add `lines` lines and `chars`
   * characters (line breaks included) past MAX_LINES / MAX_CHARS. Checked before anything is built.
   */
  private tooLong(lines: number, chars: number): boolean {
    if (this.L.length + lines <= MAX_LINES && this.size() + chars <= MAX_CHARS) return false;
    this.fail(E1240);
    return true;
  }

  private fail(message?: string): void {
    this.bell = true;
    if (message) {
      this._message = message;
      if (message.startsWith('E21')) this.roRefused = true;
    }
  }

  /**
   * A failure that only beeps (Vim's vim_beep()), as Insert-mode keys do: a running macro or :normal
   * goes on. fail() is for errors Vim reports with a message or a flush (emsg(), beep_flush()).
   */
  private softFail(message?: string): void {
    this.softBell = true;
    if (message) this._message = message;
  }

  private clamp(): void {
    const c = this.cur;
    c.row = Math.max(0, Math.min(c.row, this.L.length - 1));
    const len = this.L[c.row].length;
    // Insert mode (also behind its Ctrl-R = prompt or during its Ctrl-O command)
    // and Visual mode may rest one past the last character.
    const past = this._mode === 'insert' || this.cmdToInsert || this.vstart || this.insRestart;
    const max = past ? len : Math.max(0, len - 1);
    c.col = Math.max(0, Math.min(c.col, max));
  }

  /**
   * All line insertions / removals go through here so :global can follow its
   * lines and marks follow theirs: replaced lines keep their marks pairwise,
   * lines removed beyond that lose them, and later lines move up or down.
   */
  private splice(start: number, deleteCount: number, items: readonly string[] = []): string[] {
    const removed = this.spliceRaw(start, deleteCount, items);
    this.adjustMarks(start + items.length, start + deleteCount - 1, null, items.length - deleteCount);
    return removed;
  }

  /** splice() without touching any marks, for edits that place them themselves. */
  private spliceRaw(start: number, deleteCount: number, items: readonly string[]): string[] {
    if (this.gmarks) {
      // A replaced line keeps its mark; added lines are unmarked.
      const keep = deleteCount > 0 && items.length > 0 && this.gmarks[start];
      spliceArray(this.gmarks, start, deleteCount, items.map((_, i) => i === 0 && keep));
    }
    return spliceArray(this.L, start, deleteCount, items);
  }

  /**
   * Vim's mark_adjust(): marks on rows line1..line2 move by `amount`, or are
   * deleted when it is null; marks on later rows move by `after`. `[ and `]
   * are left alone, as in Vim.
   */
  private adjustMarks(line1: number, line2: number, amount: number | null, after: number): void {
    if (line2 < line1 && after === 0) return;
    this.mapMarks((p, nodel) => adjustPos(p, line1, line2, amount, after, nodel));
  }

  /** Line `from` was joined onto line `to` (mark_col_adjust() in Vim's do_join()). */
  private joinMarks(from: number, to: number, colAmount: number, spacesRemoved = 0): void {
    this.mapMarks((p) => joinPos(p, from, to, colAmount, spacesRemoved));
  }

  /** Apply `f` to every remembered position; null deletes a mark (`nodel` ones never get null). */
  private mapMarks(f: (p: Pos, nodel: boolean) => Pos | null): void {
    for (const [name, p] of this.marks) {
      if (name === '[' || name === ']') continue;
      const q = f(p, isNodelMark(name));
      if (q) this.marks.set(name, q);
      else this.marks.delete(name);
    }
    if (this.prevPc) this.prevPc = f(this.prevPc, false);
    this.jumps = this.jumps.map((p) => f(p, true) ?? p);
    this.changes = this.changes.map((p) => f(p, true) ?? p);
    const lv = this.lastVisual;
    if (lv) {
      lv.start = f(lv.start, true) ?? lv.start;
      lv.end = f(lv.end, true) ?? lv.end;
    }
  }

  // ------------------------------------------------- jump list, change list

  /** Vim's setpcmark(): remember the cursor (or `at`) as the context mark and in the jump list. */
  private setpcmark(at: Pos = this.cur): void {
    if (this.globalBusy) return;
    this.prevPc = this.marks.get("'") ?? null;
    this.marks.set("'", { row: at.row, col: at.col });
    this.jumps.push({ row: at.row, col: at.col });
    if (this.jumps.length > JUMPLISTSIZE) this.jumps.shift();
    this.jumpIdx = this.jumps.length;
  }

  /** Vim's checkpcmark(): a jump that did not move (or whose mark was deleted) keeps the old mark. */
  private checkpcmark(): void {
    const pc = this.marks.get("'");
    if (this.prevPc && (!pc || cmpPos(pc, this.cur) === 0)) this.marks.set("'", this.prevPc);
    this.prevPc = null;
  }

  /** CTRL-O (count < 0) and CTRL-I / Tab: Vim's movemark(). */
  private jumpTo(count: number): void {
    ({ list: this.jumps, idx: this.jumpIdx } = cleanupJumps(this.jumps, this.jumpIdx));
    const len = this.jumps.length;
    if (!len || this.jumpIdx + count < 0 || this.jumpIdx + count >= len) {
      this.bell = true;
      return;
    }
    if (this.jumpIdx === len) {
      // The first CTRL-O after a jump remembers where it started.
      this.setpcmark();
      this.jumpIdx--;
      if (this.jumpIdx + count < 0) {
        this.bell = true;
        return;
      }
    }
    this.jumpIdx += count;
    this.gotoMark(this.jumps[this.jumpIdx]);
  }

  /** g; (count < 0) and g, : Vim's movechangelist(). */
  private changeTo(count: number): void {
    const len = this.changes.length;
    if (!len) {
      this.fail('E664: Changelist is empty');
      return;
    }
    let n = this.changeIdx + count;
    if (n < 0) {
      if (this.changeIdx === 0) {
        this.fail('E662: At start of changelist');
        return;
      }
      n = 0;
    } else if (n >= len) {
      if (this.changeIdx === len - 1) {
        this.fail('E663: At end of changelist');
        return;
      }
      n = len - 1;
    }
    this.changeIdx = n;
    this.gotoMark(this.changes[n]);
  }

  private gotoMark(p: Pos): void {
    if (p.row > this.lastRow) {
      this.fail('E19: Mark has invalid line number');
      return;
    }
    this.setCursor(p.row, p.col);
  }

  /** The `. mark, and the change list as Vim's changed_common() keeps it. */
  private setDotMark(p: Pos): void {
    const pos = { row: p.row, col: p.col };
    this.marks.set('.', pos);
    const list = this.changes;
    if (this.newChange || !list.length) {
      const last = list[list.length - 1];
      // A change on the same line and within 79 columns updates the last entry.
      if (!last || last.row !== pos.row || last.col + 79 < pos.col || pos.col + 79 < last.col) {
        this.newChange = false;
        if (list.length === JUMPLISTSIZE) list.shift();
        list.push(pos);
      }
    }
    list[list.length - 1] = { ...pos };
    this.changeIdx = list.length;
  }

  private clampPos(p: Pos): Pos {
    const row = Math.max(0, Math.min(p.row, this.L.length - 1));
    return { row, col: Math.max(0, Math.min(p.col, Math.max(0, this.L[row].length - 1))) };
  }

  private setCursor(row: number, col: number): void {
    this.cur = { row, col };
    this.clamp();
    this.syncWant();
  }

  /** Remember the cursor's screen column for later vertical movement. */
  private syncWant(): void {
    this.want = vcolOf(this.L[this.cur.row], this.cur.col);
  }

  private toLine(row: number): void {
    const r = Math.max(0, Math.min(row, this.lastRow));
    this.setCursor(r, firstNonBlank(this.L[r]));
  }

  /**
   * Open an undo step. Like Vim, a change command gets its step even when it
   * ends up changing nothing; `soft` steps are dropped in that case.
   */
  private beginChange(soft = false, top?: number): void {
    if (this._mode === 'insert') this.stopArrow();
    if (this.undoOpen) {
      if (!soft) this.undoSoft = false;
      return;
    }
    this.undoStack.push({ lines: this.L.slice(), cursor: { ...this.cur }, top, marks: this.markSnapshot() });
    this.undoOpen = true;
    this.undoSoft = soft;
    this.newChange = true;
  }

  private markSnapshot(): MarkSnapshot {
    const named = [...this.marks].filter(([name]) => name >= 'a' && name <= 'z');
    const lv = this.lastVisual;
    const visual = lv && {
      last: { ...lv, start: { ...lv.start }, end: { ...lv.end } },
      lt: this.marks.get('<'),
      gt: this.marks.get('>'),
    };
    return { named, visual };
  }

  /** Undo / redo put back the marks saved with the step and keep the current ones for the way back. */
  private swapMarks(saved: MarkSnapshot | undefined, now: MarkSnapshot): MarkSnapshot {
    if (!saved) return now;
    for (const [name, p] of saved.named) this.marks.set(name, p);
    if (!saved.visual) return { named: now.named, visual: saved.visual };
    const v = saved.visual;
    this.lastVisual = v.last;
    for (const [name, p] of [['<', v.lt], ['>', v.gt]] as const) {
      if (p) this.marks.set(name, p);
      else this.marks.delete(name);
    }
    return now;
  }

  private closeUndo(): void {
    if (!this.undoOpen) return;
    this.undoOpen = false;
    const top = this.undoStack[this.undoStack.length - 1];
    if (this.undoSoft && sameLines(top.lines, this.L)) this.undoStack.pop();
    else this.redoStack = [];
  }

  private afterKey(): void {
    if (this.mlEmpty && (this.L.length !== 1 || this.L[0] !== '')) this.mlEmpty = false;
    this.clamp();
    if (this.hold === 0 && this._mode !== 'insert' && this._mode !== 'cmdline') this.closeUndo();
    const r = this.insRestart;
    if (r && !r.armed) r.armed = true;
    else if (r && this._mode === 'normal' && !this.keys.length) this.resumeInsert();
  }

  // ------------------------------------------------------------- registers

  private store(reg: string | null, text: string, linewise: boolean, kind: 'yank' | 'delete', block?: number): void {
    if (reg === '_') return;
    const val: Register = block === undefined ? { text, linewise } : { text, linewise: false, block };
    if (reg && /^[a-zA-Z]$/.test(reg)) {
      const name = reg.toLowerCase();
      const old = this.regs.get(name);
      if (reg !== name && old) {
        if (old.text.length + text.length >= MAX_CHARS) {
          // Appending would make a register bigger than any buffer may be.
          this.fail(E1240);
          return;
        }
        let joined: string;
        if (old.linewise) joined = old.text + text + (linewise ? '' : '\n');
        else if (linewise) joined = old.text + '\n' + text;
        else joined = old.text + text;
        this.regs.set(name, { text: joined, linewise: old.linewise || linewise });
      } else {
        this.regs.set(name, val);
      }
      this.regs.set('"', this.regs.get(name)!);
      return;
    }
    this.regs.set('"', val);
    if (kind === 'yank') {
      this.regs.set('0', val);
    } else if (!linewise && !text.includes('\n')) {
      this.regs.set('-', val);
    } else {
      for (let i = 9; i > 1; i--) {
        const prev = this.regs.get(String(i - 1));
        if (prev) this.regs.set(String(i), prev);
      }
      this.regs.set('1', val);
    }
  }

  private fetch(reg: string | null): Register | null {
    if (reg === null || reg === '"') return this.regs.get('"') ?? null;
    if (reg === '_') return null;
    if (reg === ':') return this.lastEx === null ? null : { text: this.lastEx, linewise: false };
    if (reg === '/') return this.lastSearch ? { text: this.lastSearch.pat, linewise: false } : null;
    if (reg === '.') return this.lastInsertKeys ? { text: insertedText(this.lastInsertKeys), linewise: false } : null;
    return this.regs.get(/^[A-Z]$/.test(reg) ? reg.toLowerCase() : reg) ?? null;
  }

  /** The `[ and `] marks around a change or yank, and `. (null for a yank). */
  private setChangeMarks(start: Pos, end: Pos, dot: Pos | null = start): void {
    this.marks.set('[', { ...start });
    this.marks.set(']', { ...end });
    if (dot) this.setDotMark(dot);
  }

  // ------------------------------------------------------------ dispatcher

  private process(rawKey: string): void {
    let key = rawKey;
    if (key === '<C-[>' || key === '<C-c>') key = '<Esc>';
    else if (key === '<C-q>') key = '<C-v>';
    else if (key === '<C-m>') key = '<CR>';
    else if (key === '<C-h>') key = '<BS>';
    else if (key === '<C-i>') key = '<Tab>';

    if (this._mode === 'insert') this.insertKey(key);
    else if (this._mode === 'cmdline') this.cmdKey(key);
    else this.normalKey(key);
    this.afterKey();
  }

  private replay(tokens: readonly string[]): void {
    for (const tok of tokens) {
      if (--this.budget < 0) {
        this.bell = true;
        return;
      }
      this.process(tok);
      if (this.bell) return;
    }
  }

  private normalKey(key: string): void {
    if (key === '<Esc>') {
      this.nameCommand('<Esc>', this.vstart ? 'visual' : 'other');
      if (this.keys.length) this.keys = [];
      else if (this.vstart) {
        this.exitVisual();
        // as Vim's nv_esc(): the cursor's column is taken afresh, so a `$` typed before the selection is forgotten
        this.clamp();
        this.syncWant();
      }
      return;
    }
    this.keys.push(key);
    const visual = this._mode !== 'normal';
    const parsed = this.parse(this.keys, visual);
    if (parsed === 'incomplete') return;
    if (typeof parsed === 'object') {
      if (parsed.key === 'missing') this.nameCommand(this.keys.join(''), 'other', parsed.count, parsed.reg);
      else {
        const { name, kind } = describeCommand(parsed, visual);
        this.nameCommand(name, kind, parsed.count, parsed.reg);
      }
    } else if (parsed === 'invalid') this.nameCommand(this.keys.join(''), 'other');
    if (parsed === 'expr') {
      // Vim asks for the expression first, then waits for the command using "=.
      const pending = this.keys;
      this.keys = [];
      this.enterCmdline('=', '', null, this.visualState());
      this.cmdPendingKeys = pending;
      return;
    }
    this.keys = [];
    if (parsed === 'invalid') {
      this.bell = true;
      return;
    }
    if (visual) this.execVisual(parsed);
    else this.execNormal(parsed);
    this.clamp();
    this.checkpcmark();
  }

  // ---------------------------------------------------------------- parser

  private parse(t: readonly string[], visual: boolean): Cmd | 'incomplete' | 'invalid' | 'expr' {
    let i = 0;
    let reg: string | null = null;
    let count: number | null = null;

    const prefix = (): 'incomplete' | 'invalid' | 'expr' | null => {
      for (;;) {
        if (t[i] === '"') {
          if (i + 1 >= t.length) return 'incomplete';
          reg = t[i + 1];
          if (!/^[a-zA-Z0-9"_\-:/.*+~%#=]$/.test(reg)) return 'invalid';
          i += 2;
          // "= first asks for an expression on the command line.
          if (reg === '=' && i >= t.length) return 'expr';
        } else if (i < t.length && /^[1-9]$/.test(t[i])) {
          let n = 0;
          while (i < t.length && /^[0-9]$/.test(t[i])) n = Math.min(n * 10 + Number(t[i++]), 99999);
          count = Math.min((count ?? 1) * n, 99999);
        } else {
          return null;
        }
      }
    };
    let force: 'v' | 'V' | undefined;
    const cmd = (key: string, arg: string | null = null, op: string | null = null): Cmd => ({
      reg,
      count,
      op,
      key,
      arg,
      force,
    });
    /** A real Vim command that is not implemented: refused as one command. */
    const missing = (message: string): Cmd => ({ reg, count, op: null, key: 'missing', arg: message });

    let st = prefix();
    if (st) return st;
    if (i >= t.length) return 'incomplete';
    let op: string | null = null;
    let k = t[i++];

    if (!visual) {
      if (k.length === 1 && 'dcy<>=!'.includes(k)) {
        op = k;
      } else if (k === 'g') {
        if (i >= t.length) return 'incomplete';
        if (t[i].length === 1 && '~uU?qw@'.includes(t[i])) op = 'g' + t[i++];
      } else if (k === 'z' && t[i] === 'f') {
        op = 'zf';
        i++;
      }
      if (op) {
        st = prefix();
        if (st) return st === 'expr' ? 'invalid' : st;
        if (i >= t.length) return 'incomplete';
        k = t[i++];
        if (k === 'v' || k === 'V') {
          force = k;
          if (i >= t.length) return 'incomplete';
          k = t[i++];
        }
        const short = op[op.length - 1];
        if (k === op || (op.length === 2 && op !== 'zf' && k === short)) return cmd('dbl', null, op);
        if (op.length === 2 && k === op[0]) {
          if (i >= t.length) return 'incomplete';
          if (t[i] === short) return cmd('dbl', null, op);
        }
        if (k === 'i' || k === 'a') {
          if (i >= t.length) return 'incomplete';
          const o = t[i];
          if (o.length !== 1 || !OBJECT_CHARS.includes(o)) return 'invalid';
          return cmd(k, o, op);
        }
      }
    }

    // motions (shared by normal, operator-pending and visual)
    if (SIMPLE_MOTIONS.has(k)) return cmd(k, null, op);
    if (ARG_MOTIONS.has(k)) {
      if (i >= t.length) return 'incomplete';
      const a = t[i] === '<Tab>' ? '\t' : t[i];
      if (!isChar(a)) return 'invalid';
      return cmd(k, a, op);
    }
    if (k === '/' || k === '?') return cmd(k, null, op);
    if (k === '[' || k === ']') {
      if (i >= t.length) return 'incomplete';
      const b = t[i];
      if (k === '[' ? b === '(' || b === '{' : b === ')' || b === '}') return cmd(k + b, null, op);
      return missing(missingBracket(k, b));
    }
    if (k === 'g') {
      if (i >= t.length) return 'incomplete';
      const g = t[i++];
      if (g === "'" || g === '`') {
        if (i >= t.length) return 'incomplete';
        const a = t[i];
        if (!isChar(a)) return 'invalid';
        return cmd('g' + g, a, op);
      }
      if (G_MOTIONS.has(g)) return cmd('g' + g, null, op);
      if (op) return MISSING_G[g] ? missing(MISSING_G[g]) : 'invalid';
      if ((visual ? G_COMMANDS_VISUAL : G_COMMANDS_NORMAL).has(g)) return cmd('g' + g);
      if (!visual && g === 'r') {
        // Virtual replace: the same as r and R in a buffer without tabs.
        if (i >= t.length) return 'incomplete';
        return cmd('r', t[i]);
      }
      if (!visual && g === 'R') return cmd('R');
      return MISSING_G[g] ? missing(MISSING_G[g]) : 'invalid';
    }
    if (op) return MISSING_KEYS[k] ? missing(MISSING_KEYS[k]) : 'invalid';

    if (visual && (k === 'i' || k === 'a')) {
      if (i >= t.length) return 'incomplete';
      const o = t[i];
      if (o.length !== 1 || !OBJECT_CHARS.includes(o)) return 'invalid';
      return cmd(k, o);
    }
    if (k === 'q' && this.recordReg !== null) return cmd('q');
    if (k === '<C-w>' || (k === 'q' && (t[i] === ':' || t[i] === '/' || t[i] === '?'))) {
      if (i >= t.length) return 'incomplete';
      return missing(k === 'q' ? MISSING_CMDWIN : MISSING_WINDOW);
    }
    if (ARG_COMMANDS.has(k)) {
      if (i >= t.length) return 'incomplete';
      return cmd(k, t[i]);
    }
    if ((visual ? VISUAL_COMMANDS : NORMAL_COMMANDS).has(k)) return cmd(k);
    if (MISSING_KEYS[k]) return missing(MISSING_KEYS[k]);
    return 'invalid';
  }

  // --------------------------------------------------------------- motions

  private wantCol(row: number): number {
    const line = this.L[row];
    const max = this.vstart ? line.length : line.length - 1;
    const col = this.want === Infinity ? line.length : colAtVcol(line, this.want);
    return Math.max(0, Math.min(col, max));
  }

  private motion(key: string, arg: string | null, cnt: number | null, op: string | null): MotionResult | null {
    const L = this.L;
    const c = this.cur;
    const n = cnt ?? 1;
    const last = L.length - 1;
    const line = L[c.row];
    const lineTo = (row: number, jump = false): MotionResult => ({
      pos: { row, col: firstNonBlank(L[row]) },
      type: 'line',
      jump,
    });
    const vertical = (row: number): MotionResult => ({
      pos: { row, col: this.wantCol(row) },
      type: 'line',
      want: 'keep',
    });

    switch (key) {
      case 'h':
      case '<Left>':
        // Under an operator a stuck h/l is not an error: the operator just gets nothing.
        if (c.col === 0) return op ? { pos: { ...c }, type: 'ex' } : null;
        return { pos: { row: c.row, col: Math.max(0, c.col - n) }, type: 'ex' };

      case '<BS>': {
        // 'whichwrap' default: <BS> and <Space> cross line boundaries.
        const p = { ...c };
        let wrapped = false;
        for (let i = 0; i < n; i++) {
          if (p.col > 0) p.col--;
          else if (p.row > 0) {
            // For d and c the line break itself counts as a character.
            p.row--;
            wrapped = (op === 'd' || op === 'c') && L[p.row].length > 0;
            p.col = wrapped ? L[p.row].length : Math.max(0, L[p.row].length - 1);
          } else {
            if (i === 0 && !op) return null;
            break;
          }
        }
        return { pos: p, type: 'ex', noAdjust: wrapped };
      }

      case 'l':
      case '<Right>':
      case ' ': {
        if (op) {
          // In an operator "l" can take the last character along.
          if (line.length > 0 && c.col + n >= line.length) {
            return { pos: { row: c.row, col: line.length - 1 }, type: 'in' };
          }
          return { pos: { row: c.row, col: Math.min(c.col + n, line.length) }, type: 'ex' };
        }
        const p = { ...c };
        const past = this.vstart ? 0 : 1; // Visual mode may step onto the line break
        for (let i = 0; i < n; i++) {
          if (p.col < L[p.row].length - past) p.col++;
          else if (key === ' ' && p.row < last) {
            p.row++;
            p.col = 0;
          } else {
            if (i === 0) return null;
            break;
          }
        }
        return { pos: p, type: 'ex' };
      }

      case 'j':
      case '<Down>':
      case '<C-n>':
      case '<C-j>':
        if (c.row >= last) return null;
        return vertical(Math.min(last, c.row + n));
      case 'k':
      case '<Up>':
      case '<C-p>':
        if (c.row === 0) return null;
        return vertical(Math.max(0, c.row - n));

      case 'gj':
      case 'gk': {
        // Screen lines are buffer lines here (nothing wraps), but as in Vim's nv_screengo() the motion
        // is charwise: exclusive under an operator, inclusive after "$".
        const down = key === 'gj';
        if (down ? c.row >= last : c.row === 0) return null;
        const goal = down ? c.row + n : c.row - n;
        const row = Math.max(0, Math.min(last, goal));
        const r: MotionResult = { pos: { row, col: this.wantCol(row) }, type: this.want === Infinity ? 'in' : 'ex', want: 'keep' };
        if (row === goal) return r;
        // Not as far as asked: the cursor stays where it got to and the bell rings; an operator is cancelled.
        if (!op) return { ...r, bell: true };
        this.cur = { ...r.pos };
        return null;
      }

      case '<C-d>':
      case '<C-f>':
        if (op || c.row >= last) return null;
        return vertical(Math.min(last, c.row + (key === '<C-d>' ? 10 : 20) * n));
      case '<C-u>':
      case '<C-b>':
        if (op || c.row === 0) return null;
        return vertical(Math.max(0, c.row - (key === '<C-u>' ? 10 : 20) * n));

      case '+':
      case '<CR>':
        if (c.row >= last) return null;
        return lineTo(Math.min(last, c.row + n));
      case '-':
        if (c.row === 0) return null;
        return lineTo(Math.max(0, c.row - n));
      case '_':
        if (n > 1 && c.row >= last) return null;
        return lineTo(Math.min(last, c.row + n - 1));

      case 'G':
        return lineTo(cnt === null ? last : Math.min(cnt - 1, last), true);
      case 'gg':
        return lineTo(cnt === null ? 0 : Math.min(cnt - 1, last), true);
      case 'H':
        return lineTo(Math.min(last, n - 1), true);
      case 'L':
        return lineTo(Math.max(0, last - (n - 1)), true);
      case 'M':
        return lineTo(Math.max(0, Math.floor((L.length + 1) / 2) - 1), true);

      case '0':
      case '<Home>':
        return { pos: { row: c.row, col: 0 }, type: 'ex' };
      case '^':
        return { pos: { row: c.row, col: firstNonBlank(line) }, type: 'ex' };
      case '$':
      case '<End>': {
        if (n > 1 && c.row >= last) return null;
        const row = Math.min(last, c.row + n - 1);
        const len = L[row].length;
        return { pos: { row, col: this.vstart ? len : Math.max(0, len - 1) }, type: 'in', want: Infinity };
      }
      case 'g_': {
        if (n > 1 && c.row >= last) return null;
        const row = Math.min(last, c.row + n - 1);
        const end = L[row].replace(/[ \t]+$/, '').length;
        return { pos: { row, col: Math.max(0, end - 1) }, type: 'in' };
      }
      case '|':
        return { pos: { row: c.row, col: Math.min(colAtVcol(line, n - 1), Math.max(0, line.length - 1)) }, type: 'ex' };

      case 'w':
      case 'W': {
        const big = key === 'W';
        const p = { ...c };
        if (op === 'c' && c.col < line.length && !isBlank(line[c.col])) {
          // "cw" on a word behaves like "ce".
          endWord(L, p, n, big, true, false);
          if (p.col > 0 && p.col >= L[p.row].length) p.col--;
          return { pos: p, type: 'in' };
        }
        const ok = fwdWord(L, p, n, big, !!op);
        let type: MotionType = 'ex';
        if (!this.vstart && cmpPos(c, p) < 0 && p.col > 0 && p.col >= L[p.row].length) {
          // Never rest on the NUL; under an operator the last character is included.
          p.col--;
          if (op) type = 'in';
        }
        if (!ok && !op) {
          if (cmpPos(c, p) === 0) return null;
          return { pos: p, type, bell: true };
        }
        return { pos: p, type };
      }

      case 'b':
      case 'B': {
        const p = { ...c };
        const ok = bckWord(L, p, n, key === 'B', false);
        if (!ok) {
          if (op || cmpPos(c, p) === 0) return null;
          return { pos: p, type: 'ex', bell: true };
        }
        return { pos: p, type: 'ex' };
      }

      case 'e':
      case 'E': {
        const p = { ...c };
        const ok = endWord(L, p, n, key === 'E', false, false);
        if (!this.vstart && cmpPos(c, p) < 0 && p.col > 0 && p.col >= L[p.row].length) p.col--;
        if (!ok && !op) {
          if (cmpPos(c, p) === 0) return null;
          return { pos: p, type: 'in', bell: true };
        }
        return { pos: p, type: 'in' };
      }

      case 'ge':
      case 'gE': {
        const p = { ...c };
        if (!bckEndWord(L, p, n, key === 'gE')) return null;
        return { pos: p, type: 'in' };
      }

      case 'f':
      case 'F':
      case 't':
      case 'T':
        return this.findMotion(key, arg!, n, false);
      case ';':
      case ',': {
        const lf = this.lastFind;
        if (!lf) return null;
        const k = key === ';' ? lf.key : toggleCase(lf.key);
        return this.findMotion(k, lf.ch, n, true);
      }

      case '}':
      case '{': {
        const dir = key === '}' ? 1 : -1;
        const row = findPar(L, c.row, dir, n);
        if (row === null) return null;
        const pos = { row, col: 0 };
        let type: MotionType = 'ex';
        if (row === last && dir === 1 && L[row].length > 0) {
          pos.col = L[row].length - 1;
          type = 'in';
        }
        return { pos, type, jump: true, bell: !op && cmpPos(pos, c) === 0 };
      }

      case '(':
      case ')': {
        const p = findSentence(L, c, key === ')', n);
        if (!p) return null;
        // Not on the NUL past the end of a line (outside Visual mode); then the motion includes it.
        if (p.col > 0 && p.col >= L[p.row].length && !this.vstart) {
          p.col--;
          return { pos: p, type: 'in', jump: true };
        }
        return { pos: p, type: 'ex', jump: true };
      }

      case '%': {
        if (cnt !== null) {
          if (cnt > 100) return null;
          return lineTo(Math.min(last, Math.max(0, Math.floor((cnt * L.length + 99) / 100) - 1)), true);
        }
        const m = matchPair(L, c);
        if (!m) return null;
        return { pos: m, type: 'in', jump: true };
      }

      case '[(':
      case '[{':
      case '])':
      case ']}': {
        // Unmatched bracket before / after the cursor; exclusive like Vim.
        const pair = BRACKETS[key[1]];
        let p: Pos | null = { ...c };
        for (let i = 0; i < n && p; i++) {
          p = key[0] === '[' ? unclosedBefore(L, p, pair[0], pair[1]) : unclosedAfter(L, p, pair[0], pair[1]);
        }
        if (!p) return null;
        return { pos: p, type: 'ex', jump: true };
      }

      case 'n':
      case 'N': {
        const ls = this.lastSearch;
        if (!ls) {
          this._message = 'E35: No previous regular expression';
          return null;
        }
        this.hl = true;
        const pos = this.findPattern(ls.pat, key === 'n' ? ls.forward : !ls.forward, n, c, ls.off);
        return pos && this.searchResult(pos, ls.off);
      }

      case '*':
      case '#':
      case 'g*':
      case 'g#':
        return this.starMotion(key.endsWith('*'), n, key.length === 1);

      case '/':
      case '?':
        return this.searchCommand(arg ?? '', key, n);

      case '`':
      case "'":
      case 'g`':
      case "g'": {
        const name = arg === '`' ? "'" : arg!;
        const mark = this.marks.get(name);
        if (!mark) {
          this._message = 'E20: Mark not set';
          return null;
        }
        if (mark.row > last) {
          this._message = 'E19: Mark has invalid line number';
          return null;
        }
        const pos = this.clampPos(mark);
        // g' and g` jump without remembering where they came from.
        const jump = key.length === 1;
        if (key.endsWith("'")) return lineTo(pos.row, jump);
        return { pos, type: 'ex', jump };
      }
    }
    return null;
  }

  private findMotion(key: string, ch: string, n: number, repeat: boolean): MotionResult | null {
    const forward = key === 'f' || key === 't';
    const till = key === 't' || key === 'T';
    if (!repeat) this.lastFind = { key, ch };
    const col = findChar(this.L[this.cur.row], this.cur.col, ch, n, forward, till, repeat);
    if (col < 0) return null;
    return { pos: { row: this.cur.row, col }, type: forward ? 'in' : 'ex' };
  }

  /** `*` and `#`; `g*` and `g#` when `whole` is false (no word boundaries). */
  private starMotion(forward: boolean, n: number, whole: boolean): MotionResult | null {
    const line = this.L[this.cur.row];
    let s = this.cur.col;
    while (s < line.length && !isWordChar(line[s])) s++;
    let pat: string;
    const quote = (w: string) => w.replace(/[\\/.*$^~[\]]/g, '\\$&');
    if (s < line.length) {
      while (s > 0 && isWordChar(line[s - 1])) s--;
      let e = s;
      while (e < line.length && isWordChar(line[e])) e++;
      pat = whole ? '\\<' + quote(line.slice(s, e)) + '\\>' : quote(line.slice(s, e));
    } else {
      s = this.cur.col;
      while (s < line.length && isBlank(line[s])) s++;
      if (s >= line.length) {
        this._message = 'E348: No string under cursor';
        return null;
      }
      while (s > 0 && !isBlank(line[s - 1]) && !isWordChar(line[s - 1])) s--;
      let e = s;
      while (e < line.length && !isBlank(line[e]) && !isWordChar(line[e])) e++;
      pat = quote(line.slice(s, e));
    }
    this.lastSearch = { pat, forward, off: NO_OFFSET };
    this.addHistory('/', pat);
    this.hl = true;
    const pos = this.findPattern(pat, forward, n, { row: this.cur.row, col: s }, NO_OFFSET);
    return pos && { pos, type: 'ex', jump: true };
  }

  /** A `/` or `?` command line: pattern, offset and `;` chains, read as do_search() does. */
  private searchCommand(text: string, delim: string, count: number): MotionResult | null {
    let from: Pos = { ...this.cur };
    let rest = text;
    let forward = delim === '/';
    for (let first = true; ; first = false) {
      let pat: string;
      let off: SearchOffset;
      let chain: string | null = null;
      if (rest === '' && first && this.lastSearch) {
        // "/<CR>" repeats the last pattern with the last offset.
        ({ pat, off } = this.lastSearch);
      } else {
        const p = parseSearch(rest, delim);
        ({ offset: off, chain } = p);
        pat = p.pat || (this.lastSearch?.pat ?? '');
      }
      if (pat === '') {
        this._message = 'E35: No previous regular expression';
        return null;
      }
      const why = patternRefusal(pat);
      if (why) {
        this._message = why;
        return null;
      }
      this.lastSearch = { pat, forward, off };
      this.hl = true;
      const pos = this.findPattern(pat, forward, count, from, off);
      if (!pos) return null;
      if (chain === null) return this.searchResult(pos, off);
      delim = chain[0];
      if (delim !== '/' && delim !== '?') {
        this._message = "E386: Expected '?' or '/' after ';'";
        return null;
      }
      forward = delim === '/';
      rest = chain.slice(1);
      from = pos;
    }
  }

  /** Where a search with an offset puts the cursor; sets E486 when there is no match. */
  private findPattern(pat: string, forward: boolean, count: number, from: Pos, off: SearchOffset): Pos | null {
    const pos = searchWithOffset(this.L, findMatches(this.L, pat), from, forward, count, off);
    if (!pos) this._message = 'E486: Pattern not found: ' + pat;
    return pos;
  }

  /** A line offset makes the search linewise, an end offset inclusive. */
  private searchResult(pos: Pos, off: SearchOffset): MotionResult {
    return { pos, type: off.line ? 'line' : off.end ? 'in' : 'ex', jump: true };
  }

  private textObject(key: string, obj: string, n: number, extendFrom?: Pos): TextObject | null {
    const include = key === 'a';
    switch (obj) {
      case 'w':
        return wordObject(this.L, this.cur, n, include, false, extendFrom);
      case 'W':
        return wordObject(this.L, this.cur, n, include, true, extendFrom);
      case 'p':
        return paragraphObject(this.L, this.cur.row, n, include);
      case '"':
      case "'":
      case '`':
        return quoteObject(this.L, this.cur, obj, include, n);
      case 't':
        return tagObject(this.L, this.cur, n, include);
      case 's': {
        const r = sentenceObject(this.L, this.cur, n, include, null, (p) => this.setpcmark(p));
        return r.kind === 'range' ? { start: r.start, end: r.end, type: r.inclusive ? 'in' : 'ex' } : null;
      }
    }
    const pair = BRACKETS[obj];
    return pair ? blockObject(this.L, this.cur, n, include, pair[0], pair[1]) : null;
  }

  // ------------------------------------------------------------- operators

  private textBetween(s: Pos, e: Pos): string {
    if (s.row === e.row) return this.L[s.row].slice(s.col, e.col);
    const parts = [this.L[s.row].slice(s.col)];
    for (let r = s.row + 1; r < e.row; r++) parts.push(this.L[r]);
    parts.push(this.L[e.row].slice(0, e.col));
    return parts.join('\n');
  }

  /** Returns true when a deletion joined lines; `. and the change list are then already set. */
  private replaceRange(s: Pos, e: Pos, text: string): boolean {
    const merged = this.L[s.row].slice(0, s.col) + text + this.L[e.row].slice(e.col);
    if (text === '' && e.row > s.row) {
      // As in Vim's op_delete(): the first line is cut, the lines in between
      // are deleted, then the rest of the last line is joined on.
      const middle = e.row - s.row - 1;
      if (middle > 0) this.adjustMarks(s.row + 1, e.row - 1, null, -middle);
      this.joinMarks(s.row + 1, s.row, s.col);
      this.adjustMarks(s.row + 1, s.row + 1, null, -1);
      this.spliceRaw(s.row, e.row - s.row + 1, [merged]);
      this.setDotMark(s);
      this.setDotMark({ row: s.row + 1, col: 0 });
      this.joinDotMarks(s.row, s.col);
      return true;
    }
    this.splice(s.row, e.row - s.row + 1, merged.split('\n'));
    return false;
  }

  private shiftLine(line: string, amount: number): string {
    if (line === '') return line;
    const width = Math.max(0, indentWidth(line) + amount * this.sw);
    return ' '.repeat(width) + line.slice(indentOf(line));
  }

  /**
   * Apply an operator to the text between two positions. Returns false when
   * nothing was done.
   */
  private operate(
    op: string,
    a: Pos,
    b: Pos,
    type: MotionType,
    reg: string | null,
    o: { visual?: boolean; eol?: boolean; amount?: number; force?: 'v' | 'V'; noAdjust?: boolean } = {},
  ): boolean {
    const L = this.L;
    let s = { ...a };
    let e = { ...b };
    if (cmpPos(e, s) < 0) [s, e] = [e, s];
    if (o.force === 'V') type = 'line';
    else if (o.force === 'v') type = type === 'ex' ? 'in' : 'ex';
    let linewise = type === 'line';
    let inclusive = type === 'in';
    if (o.visual && linewise) s.col = 0;
    // Undo restores the cursor to where the operator started.
    if (op !== 'y') this.cur = { ...s };
    if (readOnlyRegister(reg) && (op === 'y' || op === 'd' || op === 'c')) {
      // op_yank() / op_delete() beep and flush: nothing is yanked or deleted. op_change() goes on into
      // Insert mode all the same.
      this.fail();
      if (op !== 'c') return false;
      this.startInsert('c', 1);
      return true;
    }

    if (!linewise && !inclusive && !o.visual && !o.noAdjust && e.col === 0 && e.row > s.row) {
      // :help exclusive — an exclusive motion ending in column 0 stops at the
      // end of the previous line, and becomes linewise if it started in the indent.
      e.row--;
      if (s.col <= indentOf(L[s.row])) {
        linewise = true;
      } else {
        const len = L[e.row].length;
        e.col = len;
        if (len) {
          e.col = len - 1;
          inclusive = true;
        }
      }
    }
    if (op === 'd' && !linewise && !o.visual && !o.force && e.row > s.row) {
      // :help d — a multi-line charwise delete with only blanks around it is linewise.
      const endLine = L[e.row];
      const ec = e.col < endLine.length && inclusive ? e.col + 1 : e.col;
      if (isBlankLine(endLine.slice(ec)) && s.col <= indentOf(L[s.row])) linewise = true;
    }

    let endEx = e;
    if (!linewise) {
      s.col = Math.min(s.col, L[s.row].length);
      if (o.eol) {
        endEx = e.row < L.length - 1 ? { row: e.row + 1, col: 0 } : { row: e.row, col: L[e.row].length };
      } else {
        endEx = { row: e.row, col: Math.min(L[e.row].length, inclusive ? e.col + 1 : e.col) };
      }
    }
    const nLines = e.row - s.row + 1;
    const text = linewise ? L.slice(s.row, e.row + 1).join('\n') + '\n' : this.textBetween(s, endEx);
    // For the '[ '] marks: the first and last character the operator covers.
    const first = linewise ? { row: s.row, col: 0 } : { ...s };
    const lastOf = () =>
      linewise ? { row: e.row, col: Math.max(0, L[e.row].length - 1) } : text === '' ? { ...s } : this.before(endEx);

    switch (op) {
      case 'y':
        this.store(reg, text, linewise, 'yank');
        if (nLines > 2) this._message = `${nLines} lines yanked`;
        this.setChangeMarks(first, lastOf(), null);
        this.setCursor(s.row, s.col);
        return true;

      case 'd':
        if (linewise) {
          if (this.mlEmpty) return true; // an emptied buffer has nothing left to delete
          this.beginChange(false, s.row);
          this.store(reg, text, true, 'delete');
          this.splice(s.row, nLines);
          if (L.length === 0) {
            this.spliceRaw(0, 0, ['']);
            this.mlEmpty = true;
          }
          if (nLines > 2) this._message = `${nLines} fewer lines`;
          this.setChangeMarks(s, s, { row: s.row, col: 0 });
          this.toLine(s.row);
        } else {
          // Vim's op_delete() does nothing at all, not even saving for undo, in an emptied buffer.
          if (this.mlEmpty) {
            this.setCursor(s.row, s.col);
            return true;
          }
          this.beginChange(false, s.row);
          if (text === '') {
            this.setCursor(s.row, s.col);
            return true;
          }
          this.store(reg, text, false, 'delete');
          const joined = this.replaceRange(s, endEx, '');
          this.setChangeMarks(s, s, joined ? null : s);
          this.setCursor(s.row, s.col);
        }
        return true;

      case 'c': {
        this.beginChange(false, s.row);
        let joined = false;
        if (linewise) {
          this.store(reg, text, true, 'delete');
          this.splice(s.row, nLines, ['']);
          this.cur = { row: s.row, col: 0 };
        } else {
          this.store(reg, text, false, 'delete');
          joined = this.replaceRange(s, endEx, '');
          this.cur = { row: s.row, col: s.col };
        }
        this.setChangeMarks(this.cur, this.cur, joined ? null : this.cur);
        this.startInsert('c', 1);
        return true;
      }

      case '>':
      case '<': {
        if (op === '>' && this.tooLong(0, nLines * (o.amount ?? 1) * this.sw)) return false;
        this.beginChange(false, s.row);
        const amount = (o.amount ?? 1) * (op === '>' ? 1 : -1);
        for (let r = s.row; r <= e.row; r++) L[r] = this.shiftLine(L[r], amount);
        this.setChangeMarks(s, { row: e.row, col: Math.max(0, L[e.row].length - 1) }, { row: s.row, col: 0 });
        this.toLine(s.row);
        return true;
      }

      case 'g~':
      case 'gu':
      case 'gU':
      case 'g?': {
        const fn =
          op === 'g~'
            ? toggleCase
            : op === 'gu'
              ? (x: string) => x.toLowerCase()
              : op === 'gU'
                ? (x: string) => x.toUpperCase()
                : rot13;
        this.beginChange(false, s.row);
        const before = L.slice(s.row, e.row + 1);
        this.setChangeMarks(first, lastOf(), null);
        const dotAt = linewise ? first : { ...s };
        if (linewise) {
          for (let r = s.row; r <= e.row; r++) L[r] = fn(L[r]);
          this.setCursor(s.row, s.col);
        } else if (text === '' && !inclusive && !o.visual && s.col === 0 && cmpPos(s, e) === 0) {
          // Vim quirk: an empty region in column 0 still converts one
          // character (first line) or the whole line (any other line).
          L[s.row] = s.row === 0 ? fn(L[0].slice(0, 1)) + L[0].slice(1) : fn(L[s.row]);
          this.setCursor(s.row, 0);
        } else {
          this.replaceRange(s, endEx, fn(text));
          this.setCursor(s.row, s.col);
        }
        // `. and the change list only move when the text really changed.
        if (!sameLines(before, L.slice(s.row, e.row + 1))) this.setDotMark(dotAt);
        return true;
      }

      case '=': {
        // Vim's op_reindent() with C-indenting, for the code it can do faithfully.
        const problem = reindentProblem(L, e.row);
        if (problem) {
          this.fail(`= (re-indent) only works here on { } blocks of ; statements (${problem})`);
          return false;
        }
        this.beginChange(false, s.row);
        const before = L.slice(s.row, e.row + 1);
        reindent(L, s.row, e.row, this.sw);
        const first = before.findIndex((line, i) => line !== L[s.row + i]);
        if (first >= 0) this.setDotMark({ row: s.row + first, col: 0 });
        // '[ and '] keep the operator's own start and end, as Vim's op_reindent() does.
        this.setChangeMarks(s, e, null);
        if (nLines > 2) this._message = `${nLines} lines indented `;
        this.toLine(s.row);
        return true;
      }
    }
    return false;
  }

  /** Join `count` lines starting at `row`, as J (spaces) or gJ (raw). */
  private joinLines(row: number, count: number, spaces: boolean): void {
    const L = this.L;
    count = Math.min(count, L.length - row);
    if (count < 2) {
      // {N}J on the last line joins nothing, but Vim still records a change there.
      this.beginChange();
      const end = { row, col: L[row].length };
      this.setChangeMarks(end, end);
      this.setCursor(row, 0);
      return;
    }
    this.beginChange();
    let cur = L[row];
    let col = cur.length;
    const firstLen = cur.length;
    // Vim looks at the last characters of the previous *line* (nothing if that
    // line was blank), not at the text joined so far.
    let end1 = cur[cur.length - 1] ?? '';
    let end2 = cur[cur.length - 2] ?? '';
    for (let t = 1; t < count; t++) {
      const orig = L[row + t];
      let next = orig;
      col = cur.length;
      if (spaces) {
        next = next.replace(/^[ \t]+/, '');
        if (next !== '' && next[0] !== ')' && cur !== '' && end1 !== '\t') {
          // A line ending in a space gets no other, but 'joinspaces' (on in
          // Vim) still adds one after a sentence end before that space.
          let last = end1;
          if (end1 === ' ') last = end2;
          else cur += ' ';
          if (last === '.' || last === '!' || last === '?') cur += ' ';
        }
        end1 = next[next.length - 1] ?? '';
        end2 = next[next.length - 2] ?? '';
      }
      // The joined line's marks come along, shifted to where its text now starts.
      const lead = orig.length - next.length;
      this.joinMarks(row + t, row, cur.length - lead, lead - (cur.length - col));
      cur += next;
    }
    this.splice(row, count, [cur]);
    this.setCursor(row, col);
    this.setChangeMarks({ row, col: firstLen }, { row, col: cur.length }, null);
    this.joinDotMarks(row, firstLen);
  }

  /** Vim's do_join() reports the joined line, then the deleted one below it: `. ends there. */
  private joinDotMarks(row: number, col: number): void {
    this.setDotMark({ row, col });
    this.setDotMark({ row: row + 1, col: 0 });
  }

  private put(cmd: Cmd, before: boolean, cursorAfter: boolean): void {
    // Vim opens an undo step before it even looks at the register.
    this.beginChange();
    const r = this.fetch(cmd.reg);
    if (!r) {
      this.fail(`E353: Nothing in register ${cmd.reg ?? '"'}`);
      return;
    }
    const n = cmd.count ?? 1;
    const L = this.L;
    const c = this.cur;
    if (r.text === '') return;
    if (r.block !== undefined) {
      // A block goes in at the cursor's screen column, row by row.
      const line = L[c.row];
      const [first, last] = cellsOf(line, c.col);
      this.putBlockAt(c.row, !before && line.length > 0 ? last + 1 : first, r.text.split('\n'), r.block, n, cursorAfter);
      return;
    }
    if (r.linewise) {
      const block = r.text.replace(/\n$/, '').split('\n');
      if (this.tooLong(block.length * n, (r.text.length + 1) * n)) return;
      const all = repeatLines(block, n);
      const at = before ? c.row : c.row + 1;
      this.splice(at, 0, all);
      const lastPut = at + all.length - 1;
      this.setChangeMarks({ row: at, col: 0 }, { row: lastPut, col: Math.max(0, L[lastPut].length - 1) }, { row: at, col: 0 });
      if (all.length > 2) this._message = `${all.length} more lines`;
      if (cursorAfter) this.setCursor(Math.min(at + all.length, L.length - 1), 0);
      else this.toLine(at);
      return;
    }
    if (this.tooLong(breaks(r.text) * n, r.text.length * n)) return;
    const text = r.text.repeat(n);
    const line = L[c.row];
    const col = before ? c.col : Math.min(c.col + 1, line.length);
    const parts = (line.slice(0, col) + text).split('\n');
    const endRow = c.row + parts.length - 1;
    const endCol = parts[parts.length - 1].length;
    parts[parts.length - 1] += line.slice(col);
    this.splice(c.row, 1, parts);
    this.setChangeMarks({ row: c.row, col }, { row: endRow, col: Math.max(0, endCol - 1) });
    if (cursorAfter) {
      this._mode = 'insert'; // allow resting one past the end while clamping
      this.setCursor(endRow, endCol);
      this._mode = 'normal';
      this.clamp();
    } else if (parts.length === 1) this.setCursor(c.row, endCol - 1);
    else this.setCursor(c.row, col);
  }

  /** CTRL-A / CTRL-X on the number at or after the cursor. */
  private addToNumber(delta: number): void {
    const line = this.L[this.cur.row];
    const isDigit = (ch: string | undefined) => ch !== undefined && ch >= '0' && ch <= '9';
    const isHex = (ch: string | undefined) => ch !== undefined && /[0-9a-fA-F]/.test(ch);
    const isBin = (ch: string | undefined) => ch === '0' || ch === '1';
    let col = this.cur.col;

    // Are we on a 0x / 0b literal? Walk back over its digits to find the prefix.
    let hexCol = col;
    while (hexCol > 0 && isHex(line[hexCol])) hexCol--;
    let binCol = col;
    while (binCol > 0 && isBin(line[binCol])) binCol--;
    if (hexCol > 0 && /[xX]/.test(line[hexCol]) && line[hexCol - 1] === '0' && isHex(line[hexCol + 1])) {
      col = hexCol - 1;
    } else if (binCol > 0 && /[bB]/.test(line[binCol]) && line[binCol - 1] === '0' && isBin(line[binCol + 1])) {
      col = binCol - 1;
    } else {
      while (col < line.length && !isDigit(line[col])) col++;
      while (col > 0 && isDigit(line[col - 1])) col--;
      if (!isDigit(line[col])) {
        if (line.length > 0) this.bell = true;
        return;
      }
    }

    // 64-bit arithmetic, as in Vim (a double would lose digits past 2^53).
    const { line: next, start, end } = addAt(line, col, delta);
    this.beginChange();
    this.L[this.cur.row] = next;
    this.setChangeMarks({ row: this.cur.row, col: start }, { row: this.cur.row, col: end - 1 });
    this.setCursor(this.cur.row, end - 1);
  }

  // ------------------------------------------------------------ undo / redo

  private undo(n: number): void {
    this.closeUndo();
    for (let i = 0; i < n; i++) {
      const e = this.undoStack.pop();
      if (!e) {
        this.softBell = true;
        this._message = 'Already at oldest change';
        return;
      }
      this.setpcmark();
      const cursor = { ...this.cur };
      const marks = this.markSnapshot();
      const prev = this.L;
      this.L = e.lines.slice();
      if (this.gmarks) this.gmarks = this.L.map(() => false);
      this.placeAfterUndo(prev, e.cursor, e.top);
      const back = this.swapMarks(e.marks, marks);
      this.redoStack.push({ lines: prev, cursor, before: e.cursor, top: e.top, marks: back });
    }
  }

  private redo(n: number): void {
    this.closeUndo();
    for (let i = 0; i < n; i++) {
      const e = this.redoStack.pop();
      if (!e) {
        this.softBell = true;
        this._message = 'Already at newest change';
        return;
      }
      this.setpcmark();
      const marks = this.markSnapshot();
      const prev = this.L;
      this.L = e.lines.slice();
      if (this.gmarks) this.gmarks = this.L.map(() => false);
      this.placeAfterUndo(prev, e.before, e.top);
      this.undoStack.push({ lines: prev, cursor: e.before, top: e.top, marks: this.swapMarks(e.marks, marks) });
    }
  }

  /**
   * Cursor placement after undo/redo, following Vim's u_undoredo(): `uc` is
   * the cursor from before the original change, `prev` the text just replaced.
   */
  private placeAfterUndo(prev: readonly string[], uc: Pos, blockTop?: number): void {
    const now = this.L;
    const minLen = Math.min(prev.length, now.length);
    let prefix = 0;
    while (prefix < minLen && prev[prefix] === now[prefix]) prefix++;
    let suffix = 0;
    while (suffix < minLen && prev[prev.length - 1 - suffix] === now[now.length - 1 - suffix]) suffix++;
    // Identical neighbouring lines make the changed block ambiguous; prefer
    // the alignment that contains the remembered cursor line.
    let top = prefix;
    if (prefix + suffix > minLen) top = Math.max(minLen - suffix, Math.min(prefix, uc.row));
    if (blockTop !== undefined) top = Math.min(top, blockTop);
    const tail = Math.min(suffix, minLen - top);
    const newSize = now.length - top - tail;
    const oldSize = prev.length - top - tail;
    if (oldSize !== newSize) this.adjustMarks(top, top + oldSize - 1, null, newSize - oldSize);
    // Vim puts '[ and '] on the first and last changed line.
    this.setChangeMarks({ row: top, col: 0 }, { row: top + Math.max(0, newSize - 1), col: 0 });
    let row = uc.row >= top - 1 && uc.row <= top + newSize ? uc.row : top;
    if (uc.row + 1 === row && row > 0) row--;
    if (row > now.length - 1) this.toLine(now.length - 1);
    else if (row === uc.row) this.setCursor(row, uc.col);
    else this.toLine(row);
  }

  // ---------------------------------------------------------- normal mode

  private setDot(cmd: Cmd, visual: VisualShape | null = null): void {
    if (this.dotting) return;
    if (this._mode === 'insert') {
      this.dotBefore = this.dot;
      this.pendingDot = { cmd, visual, insertKeys: null };
    } else {
      this.dot = { cmd, visual, insertKeys: null };
    }
  }

  /** Refuse a real Vim command the emulator does not implement (see unsupported.ts). */
  private refuseMissing(cmd: Cmd): boolean {
    const why =
      (cmd.key === 'missing' && cmd.arg) ||
      (cmd.op && MISSING_OPERATORS[cmd.op]) ||
      (cmd.key === 'z' && cmd.arg === 'f' && MISSING_OPERATORS.zf) ||
      (cmd.reg && missingRegister(cmd.reg));
    if (!why) return false;
    this.fail(why);
    return true;
  }

  /** Refuse a pattern that could freeze the game (see patternRefusal()); true when refused. */
  private refusePattern(pat: string): boolean {
    const why = patternRefusal(pat);
    if (why) this.fail(why);
    return why !== null;
  }

  /** The match gn / gN works on, from the last search pattern. */
  private gnSelection(forward: boolean, count: number): { start: Pos; cursor: Pos } | null {
    const ls = this.lastSearch;
    if (!ls) {
      this.fail('E35: No previous regular expression');
      return null;
    }
    const sel = gnSelect(this.L, findMatches(this.L, ls.pat), this.cur, this.vstart, forward, count);
    if (!sel) this.fail('E486: Pattern not found: ' + ls.pat);
    else this.hl = true;
    return sel;
  }

  /** `!{motion}` opens the command line with the lines' range, as Vim does. */
  private filterPrompt(cmd: Cmd): void {
    const c = this.cur;
    const n = cmd.count ?? 1;
    let end: number;
    if (cmd.key === 'dbl') end = c.row + n - 1;
    else if (cmd.key === 'i' || cmd.key === 'a') {
      const obj = this.textObject(cmd.key, cmd.arg!, n);
      if (!obj) {
        this.bell = true;
        return;
      }
      this.cur = { ...obj.start };
      end = obj.end.row;
    } else {
      const r = this.motion(cmd.key, cmd.arg, cmd.count, '!');
      if (!r) {
        this.bell = true;
        return;
      }
      if (r.pos.row < c.row) this.cur = { ...r.pos };
      end = Math.max(r.pos.row, c.row);
    }
    end = Math.min(end, this.lastRow);
    const rows = end - this.cur.row;
    this.enterCmdline(':', rows > 0 ? `.,.+${rows}!` : '.!', null, null);
  }

  private applyMotion(r: MotionResult): void {
    if (r.bell) this.bell = true;
    // Even a jump that does not move goes in the jump list; checkpcmark() keeps the old '' then.
    if (r.jump) this.setpcmark();
    this.cur = { ...r.pos };
    if (r.want === Infinity) this.want = Infinity;
    else if (r.want !== 'keep') this.syncWant();
  }

  private execNormal(cmd: Cmd): void {
    const { op, key, arg, reg } = cmd;
    const cnt = cmd.count;
    const n = cnt ?? 1;
    const L = this.L;
    const c = this.cur;
    const line = L[c.row];
    const last = L.length - 1;

    if (this.refuseMissing(cmd)) return;
    if (this.ro && ((op && op !== 'y') || (!op && CHANGE_COMMANDS.has(key)))) {
      this.fail("E21: Cannot make changes, 'modifiable' is off");
      return;
    }

    if (op === '!') {
      this.filterPrompt(cmd);
      return;
    }
    if (op && (key === 'gn' || key === 'gN')) {
      const sel = this.gnSelection(key === 'gn', n);
      if (!sel) return;
      // The operator works on the match like on a Visual selection.
      this.lastVisual = { mode: 'visual', start: sel.start, end: sel.cursor, eol: false };
      this.marks.set('<', { ...sel.start });
      this.marks.set('>', { ...sel.cursor });
      if (this.operate(op, sel.start, sel.cursor, 'in', reg, { visual: true }) && op !== 'y') this.setDot(cmd);
      return;
    }

    if (op) {
      let ok = false;
      if (key === 'dbl') {
        if (n > 1 && c.row >= last) {
          this.bell = true;
          return;
        }
        const r2 = Math.min(last, c.row + n - 1);
        if (op === 'y') {
          ok = this.operate(op, c, { row: r2, col: c.col }, 'line', reg);
        } else {
          // Vim first moves to the first non-blank of the last line, so the
          // operator starts at whichever of the two positions comes first.
          ok = this.operate(op, c, { row: r2, col: firstNonBlank(L[r2]) }, 'line', reg);
        }
      } else if (key === 'i' || key === 'a') {
        const obj = this.textObject(key, arg!, n);
        if (!obj) {
          this.bell = true;
          return;
        }
        ok = this.operate(op, obj.start, obj.end, obj.type, reg, { force: cmd.force, noAdjust: obj.noAdjust });
      } else {
        if ((key === '/' || key === '?') && arg === null) {
          this.enterCmdline(key, '', cmd, null);
          return;
        }
        const r = this.motion(key, arg, cnt, op);
        if (!r) {
          this.bell = true;
          return;
        }
        if (r.jump) this.setpcmark();
        ok = this.operate(op, c, r.pos, r.type, reg, { force: cmd.force, noAdjust: r.noAdjust });
      }
      if (ok && op !== 'y') this.setDot(cmd);
      return;
    }

    switch (key) {
      case 'x':
      case '<Del>':
        // On an empty line there is nothing to delete, which is not an error in Vim.
        this.operate('d', c, { row: c.row, col: Math.min(c.col + n, line.length) }, 'ex', reg);
        this.setDot(cmd);
        return;
      case 'X':
        if (c.col === 0) {
          this.bell = true;
          return;
        }
        this.operate('d', { row: c.row, col: Math.max(0, c.col - n) }, c, 'ex', reg);
        this.setDot(cmd);
        return;
      case 's':
        this.operate('c', c, { row: c.row, col: Math.min(c.col + n, line.length) }, 'ex', reg);
        this.setDot(cmd);
        return;
      case 'S':
      case 'Y':
      case 'D':
      case 'C': {
        if (n > 1 && c.row >= last) {
          this.bell = true;
          return;
        }
        const r2 = Math.min(last, c.row + n - 1);
        // S is cc: Vim moves to the first non-blank of the last line first (nv_lineop()).
        if (key === 'S') this.operate('c', c, { row: r2, col: firstNonBlank(L[r2]) }, 'line', reg);
        else if (key === 'Y') this.operate('y', c, { row: r2, col: c.col }, 'line', reg);
        else {
          const end = { row: r2, col: Math.max(0, L[r2].length - 1) };
          this.operate(key === 'D' ? 'd' : 'c', c, end, 'in', reg);
        }
        if (key !== 'Y') this.setDot(cmd);
        return;
      }

      case 'r': {
        const ch = arg === '<CR>' ? '\n' : arg === '<Tab>' ? '\t' : arg!;
        if (!isChar(ch) || c.col + n > line.length) {
          this.bell = true;
          return;
        }
        this.beginChange();
        const at = { ...c };
        if (ch === '\n') {
          this.splice(c.row, 1, [line.slice(0, c.col), line.slice(c.col + n)]);
          this.setCursor(c.row + 1, 0);
          this.setChangeMarks(at, at);
        } else {
          L[c.row] = line.slice(0, c.col) + ch.repeat(n) + line.slice(c.col + n);
          this.setCursor(c.row, c.col + n - 1);
          this.setChangeMarks(at, this.cur, this.cur);
        }
        this.setDot(cmd);
        return;
      }

      case '~': {
        if (line.length === 0) {
          this.bell = true;
          return;
        }
        this.beginChange();
        const end = Math.min(c.col + n, line.length);
        L[c.row] = line.slice(0, c.col) + toggleCase(line.slice(c.col, end)) + line.slice(end);
        this.setChangeMarks({ ...c }, { row: c.row, col: end - 1 });
        this.setCursor(c.row, end);
        this.setDot(cmd);
        return;
      }

      case 'J':
      case 'gJ': {
        let count = Math.max(n, 2);
        if (c.row + count - 1 > last) {
          if (count <= 2) {
            this.bell = true;
            return;
          }
          count = last - c.row + 1;
        }
        this.joinLines(c.row, count, key === 'J');
        this.setDot(cmd);
        return;
      }

      case 'p':
      case 'P':
      case 'gp':
      case 'gP':
        // Vim makes it the command "." repeats before it even looks at the register.
        this.setDot(cmd);
        this.put(cmd, key === 'P' || key === 'gP', key[0] === 'g');
        return;

      case 'u':
        this.undo(n);
        return;
      case '<C-r>':
        this.redo(n);
        return;
      case '<C-o>':
      case '<Tab>':
        this.jumpTo(key === '<C-o>' ? -n : n);
        return;
      case 'g;':
      case 'g,':
        this.changeTo(key === 'g;' ? -n : n);
        return;
      case '.':
        this.repeatDot(cnt);
        return;

      case '<C-a>':
      case '<C-x>':
        this.addToNumber(key === '<C-a>' ? n : -n);
        if (!this.bell) this.setDot(cmd);
        return;

      case 'i':
        this.startInsert('i', n);
        this.setDot(cmd);
        return;
      case 'a':
        if (line.length > 0) this.cur.col++;
        this.startInsert('a', n);
        this.setDot(cmd);
        return;
      case 'I':
        this.cur.col = indentOf(line);
        this.startInsert('I', n);
        this.setDot(cmd);
        return;
      case 'gI':
        this.cur.col = 0;
        this.startInsert('I', n);
        this.setDot(cmd);
        return;
      case 'A':
        this.cur.col = line.length;
        this.startInsert('A', n);
        this.setDot(cmd);
        return;
      case 'o':
      case 'O': {
        this.beginChange();
        const at = key === 'o' ? c.row + 1 : c.row;
        this.splice(at, 0, ['']);
        this.cur = { row: at, col: 0 };
        this.setDotMark({ row: at, col: 0 });
        this.startInsert(key, n);
        this.setDot(cmd);
        return;
      }
      case 'R':
        this.startInsert('R', n);
        this.ins!.replace = true;
        this.setDot(cmd);
        return;
      case 'gi': {
        const p = this.marks.get('^');
        if (p) {
          const row = Math.min(p.row, last);
          this.cur = { row, col: Math.min(p.col, L[row].length) };
        }
        this.startInsert('i', n);
        this.setDot(cmd);
        return;
      }

      case 'v':
      case 'V':
      case '<C-v>':
        this.vstart = { ...c };
        this._mode = key === 'v' ? 'visual' : key === 'V' ? 'vline' : 'vblock';
        // A count selects that many characters / lines. Without one the remembered column stays, as in Vim:
        // after `$`, CTRL-V makes a block that reaches every line's end.
        if (key !== 'V') {
          if (n > 1) this.setCursor(c.row, c.col + n - 1);
        } else this.cur = { row: Math.min(last, c.row + n - 1), col: c.col };
        return;
      case 'gn':
      case 'gN': {
        const sel = this.gnSelection(key === 'gn', n);
        if (!sel) return;
        this.vstart = sel.start;
        this._mode = 'visual';
        this.cur = { ...sel.cursor };
        this.syncWant();
        return;
      }
      case 'gv': {
        const lv = this.lastVisual;
        if (!lv) {
          this.bell = true;
          return;
        }
        this.vstart = this.clampPos(lv.start);
        this._mode = lv.mode;
        this.cur = { ...lv.end };
        this.clamp();
        if (lv.eol) this.want = Infinity;
        else this.syncWant();
        return;
      }

      case ':':
        this.enterCmdline(':', cnt !== null ? (n === 1 ? '.' : `.,.+${n - 1}`) : '', null, null);
        return;
      case '&':
      case 'g&':
        this.hold++;
        if (key === '&') this.exSubstitute(c.row, c.row, '', false);
        else this.exSubstitute(0, last, '&', false);
        this.hold--;
        return;

      case 'm':
        if (!arg || !/^[a-zA-Z'`]$/.test(arg)) {
          this.bell = true;
          return;
        }
        if (arg === "'" || arg === '`') {
          // A jump to here that sticks even though the cursor does not move.
          this.setpcmark();
          this.prevPc = this.marks.get("'") ?? null;
        } else this.marks.set(arg, { ...c });
        return;

      case 'q':
        this.toggleRecording(arg);
        return;
      case '@':
        this.runMacro(arg!, n);
        return;

      case 'Z':
        if (arg === 'Z') this.exOut = 'x';
        else if (arg === 'Q') this.exOut = 'q!';
        else this.bell = true;
        return;
      case 'z':
        // Scrolling does nothing here; z<CR> z. z- also go to the first non-blank.
        if (arg === '<CR>' || arg === '.' || arg === '-') this.toLine(cnt !== null ? cnt - 1 : c.row);
        return;
      case '<C-l>':
      case '<C-g>':
      case '<C-e>':
      case '<C-y>':
        return;
    }

    // plain motion
    if ((key === '/' || key === '?') && arg === null) {
      this.enterCmdline(key, '', cmd, null);
      return;
    }
    const r = this.motion(key, arg, cnt, null);
    if (!r) {
      this.bell = true;
      return;
    }
    this.applyMotion(r);
  }

  private repeatDot(count: number | null): void {
    const d = this.insRestart?.old ? this.insRestart.dot : this.dot;
    if (!d) {
      this.bell = true;
      return;
    }
    // A Visual-mode change is redone on the same amount of text with its own count; Vim's
    // do_pending_operator() takes redo_VIsual_count, whatever count "." was given.
    if (count !== null && !d.visual) d.cmd = { ...d.cmd, count };
    this.hold++;
    this.dotting++;
    try {
      if (d.visual) {
        const v = d.visual;
        const start = { ...this.cur };
        const row = Math.min(this.lastRow, start.row + v.rows);
        this.vstart = start;
        if (v.block) {
          // The same width in screen columns, starting at the cursor.
          const left = cellsOf(this.L[start.row], start.col)[0];
          this.redoBlock = { start: left, end: left + v.cols - 1 };
          this._mode = 'vblock';
          this.cur = { row, col: colAtVcol(this.L[row], left + v.cols - 1) };
        } else {
          const col = v.rows === 0 ? start.col + v.cols - 1 : v.cols;
          this._mode = v.linewise ? 'vline' : 'visual';
          this.cur = { row, col: v.eol ? this.L[row].length : col };
        }
        this.clamp();
        if (v.eol) this.want = Infinity;
        else this.syncWant();
        this.execVisual(d.cmd);
        this.redoBlock = null;
        if (this.vstart) this.exitVisual();
      } else {
        this.execNormal(d.cmd);
      }
      if (d.insertKeys && this._mode === 'insert') {
        for (const k of d.insertKeys) this.insertKey(k);
      }
    } finally {
      this.dotting--;
      this.hold--;
    }
  }

  // ---------------------------------------------------------------- macros

  private toggleRecording(arg: string | null): void {
    if (this.recordReg !== null) {
      const toks = this.recBuf;
      if (toks[toks.length - 1] === 'q') toks.pop();
      const text = toks.map(encodeToken).join('');
      const name = this.recordReg;
      const lower = name.toLowerCase();
      const old = this.regs.get(lower);
      if (name !== lower && old) this.regs.set(lower, { text: old.text + text, linewise: old.linewise });
      else this.regs.set(lower, { text, linewise: false });
      this.recordReg = null;
      this.recBuf = [];
      return;
    }
    if (!arg || !/^[a-zA-Z0-9"]$/.test(arg)) {
      this.bell = true;
      return;
    }
    this.recordReg = arg;
    this.recBuf = [];
  }

  private runMacro(reg: string, n: number): void {
    // Run from Insert-mode CTRL-O, the register runs in Normal mode and is
    // followed by a fresh "i" (or "R"), like Vim's put_reedit_in_typebuf().
    const reedit = this.insRestart;
    this.insRestart = null;
    const ran = this.runRegister(reg, n);
    if (!ran) this.insRestart = reedit;
    else if (reedit && !this.bell) {
      const key = reedit.replace ? 'R' : 'i';
      this.process(key);
      // For onCommand the register run ends here and the typing that follows is that "i".
      this.resumedNow = true;
      this.resumedName = key;
    }
  }

  /** False when the register could not be run at all. */
  private runRegister(reg: string, n: number): boolean {
    let name = reg;
    if (name === '@') {
      if (this.lastMacro === null) {
        this.fail('E748: No previously used register');
        return false;
      }
      name = this.lastMacro;
    }
    if (name === ':') {
      if (this.lastEx === null) {
        this.fail('E30: No previous command line');
        return false;
      }
      const ex = this.lastEx;
      this.lastMacro = ':';
      for (let i = 0; i < n && !this.bell; i++) this.runExTop(ex);
      return true;
    }
    if (!/^[a-zA-Z0-9"]$/.test(name)) {
      this.fail(missingRegister(name) ?? undefined);
      return false;
    }
    const r = this.fetch(name);
    if (!r || r.text === '') {
      this.bell = true;
      return false;
    }
    this.lastMacro = name;
    if (this.macroDepth >= MAX_MACRO_DEPTH) {
      this.bell = true;
      return false;
    }
    const toks = decodeKeys(r.text);
    // Like Vim, everything a macro does is undone as a single step.
    this.macroDepth++;
    this.hold++;
    try {
      for (let i = 0; i < n && !this.bell; i++) this.replay(toks);
    } finally {
      this.hold--;
      this.macroDepth--;
    }
    return true;
  }

  // ----------------------------------------------------------- visual mode

  private orderedSelection(): [Pos, Pos] {
    const a = { ...this.vstart! };
    const b = { ...this.cur };
    return cmpPos(a, b) <= 0 ? [a, b] : [b, a];
  }

  private exitVisual(): void {
    const vs = this.visualState();
    if (vs && this.vstart) {
      const [s, e] = this.orderedSelection();
      const eol = this.want === Infinity && cmpPos(this.cur, this.vstart) >= 0;
      this.lastVisual = { mode: vs.mode, start: { ...this.vstart }, end: { ...this.cur }, eol };
      this.marks.set('<', this.clampPos(s));
      this.marks.set('>', this.clampPos(e));
    }
    this.vstart = null;
    this._mode = 'normal';
  }

  private execVisual(cmd: Cmd): void {
    const { key, arg, reg } = cmd;
    const cnt = cmd.count;
    const n = cnt ?? 1;
    const linewiseMode = this._mode === 'vline';
    const block = this._mode === 'vblock';

    if (this.refuseMissing(cmd)) return;

    switch (key) {
      case 'v':
      case 'V':
      case '<C-v>': {
        const target = key === 'v' ? 'visual' : key === 'V' ? 'vline' : 'vblock';
        if (this._mode === target) this.exitVisual();
        else this._mode = target;
        return;
      }
      case 'o':
      case 'O': {
        if (key === 'O' && block) {
          // The other corner on the same line: the two ends swap columns.
          const a = this.vstart!;
          const av = cellsOf(this.L[a.row], a.col)[0];
          const cv = cellsOf(this.L[this.cur.row], this.cur.col)[0];
          this.vstart = { row: a.row, col: colAtVcol(this.L[a.row], cv) };
          this.cur = { row: this.cur.row, col: colAtVcol(this.L[this.cur.row], av) };
          this.clamp();
          this.syncWant();
          return;
        }
        const tmp = this.vstart!;
        this.vstart = { ...this.cur };
        this.setCursor(tmp.row, tmp.col);
        return;
      }
      case 'gv':
        return;
      case ':':
      case '!':
        this.exitVisual();
        this.enterCmdline(':', key === '!' ? "'<,'>!" : "'<,'>", null, null);
        this.cmdFromVisual = true;
        return;
      case 'i':
      case 'a':
        this.visualObject(key, arg!, n);
        return;
      case 'gn':
      case 'gN': {
        const sel = this.gnSelection(key === 'gn', n);
        if (!sel) return;
        this._mode = 'visual';
        this.cur = { ...sel.cursor };
        this.syncWant();
        return;
      }
    }

    let op: string | null = null;
    let forceLine = false;
    let toEol = false;
    switch (key) {
      case 'd':
      case 'x':
      case '<Del>':
        op = 'd';
        break;
      case 'X':
      case 'D':
        // Linewise, except in a block, where D (and C) reach the end of each line.
        op = 'd';
        if (!block) forceLine = true;
        else toEol = key === 'D';
        break;
      case 'y':
        op = 'y';
        break;
      case 'Y':
        op = 'y';
        forceLine = !block;
        break;
      case 'c':
      case 's':
        op = 'c';
        break;
      case 'C':
        op = 'c';
        if (!block) forceLine = true;
        else toEol = true;
        break;
      case 'S':
      case 'R':
        op = 'c';
        forceLine = true;
        break;
      case '>':
      case '<':
        op = key;
        break;
      case '=':
        op = '=';
        forceLine = true;
        break;
      case '~':
      case 'g~':
        op = 'g~';
        break;
      case 'u':
      case 'gu':
        op = 'gu';
        break;
      case 'U':
      case 'gU':
        op = 'gU';
        break;
      case 'g?':
        op = 'g?';
        break;
      case 'J':
      case 'gJ':
      case 'r':
      case 'p':
      case 'P':
      case 'I':
      case 'A':
      case '<C-a>':
      case '<C-x>':
      case 'g<C-a>':
      case 'g<C-x>':
        op = key;
        break;
    }

    if (op === null) {
      // motion extending the selection
      if ((key === '/' || key === '?') && arg === null) {
        this.enterCmdline(key, '', cmd, this.visualState());
        return;
      }
      if (ARG_COMMANDS.has(key) || key === 'q') {
        if (key === 'q') this.toggleRecording(arg);
        else if (key === 'm' && arg && /^[a-zA-Z]$/.test(arg)) this.marks.set(arg, { ...this.cur });
        else if (key !== 'z') this.bell = true;
        return;
      }
      if (key === '<C-l>' || key === '<C-g>' || key === '<C-e>' || key === '<C-y>') return;
      const r = this.motion(key, arg, cnt, null);
      if (!r) {
        this.bell = true;
        return;
      }
      this.applyMotion(r);
      return;
    }

    if (this.ro && op !== 'y') {
      this.fail("E21: Cannot make changes, 'modifiable' is off");
      return;
    }
    if (block && !forceLine && op !== 'J' && op !== 'gJ') {
      this.execBlock(cmd, op, toEol);
      return;
    }

    const [s, e] = this.orderedSelection();
    if (op === '=') {
      // Refused before leaving Visual mode, like the commands that are not available.
      const problem = reindentProblem(this.L, e.row);
      if (problem) {
        this.fail(`= (re-indent) only works here on { } blocks of ; statements (${problem})`);
        return;
      }
    }
    // A selection reaching past the last character takes the line break along.
    const eol = !linewiseMode && e.col >= this.L[e.row].length;
    const linewise = linewiseMode || forceLine;
    const shape: VisualShape = {
      linewise,
      rows: e.row - s.row,
      cols: e.row === s.row ? e.col - s.col + 1 : e.col,
      eol: this.want === Infinity && cmpPos(this.cur, this.vstart!) >= 0,
    };
    const wantEol = this.want === Infinity;
    this.exitVisual();
    this.cur = { ...s };
    const type: MotionType = linewise ? 'line' : 'in';
    const L = this.L;

    switch (op) {
      case 'J':
      case 'gJ':
        if (s.row >= this.lastRow) {
          this.setCursor(s.row, linewise ? 0 : s.col);
          this.bell = true;
          return;
        }
        this.joinLines(s.row, Math.max(2, e.row - s.row + 1), op === 'J');
        break;
      case 'r': {
        const ch = arg === '<CR>' ? '\n' : arg === '<Tab>' ? '\t' : arg!;
        if (!isChar(ch) || ch === '\n') {
          this.bell = true;
          return;
        }
        this.beginChange();
        for (let r = s.row; r <= e.row; r++) {
          const from = linewise || r > s.row ? 0 : s.col;
          const to = linewise || r < e.row ? L[r].length : Math.min(L[r].length, e.col + 1);
          L[r] = L[r].slice(0, from) + ch.repeat(Math.max(0, to - from)) + L[r].slice(to);
        }
        this.setCursor(s.row, linewise ? 0 : s.col);
        this.setChangeMarks({ row: s.row, col: linewise ? 0 : s.col }, { row: e.row, col: linewise ? L[e.row].length : e.col });
        break;
      }
      case 'p':
      case 'P':
        this.visualPut(cmd, s, e, linewise, eol, op === 'p');
        break;
      case 'I':
      case 'A': {
        // Characterwise and linewise I / A insert at the start of the first
        // line, or after the end of the selection.
        if (op === 'I') this.cur = { row: s.row, col: 0 };
        else {
          const ec = Math.min(e.col, Math.max(0, L[e.row].length - 1));
          this.cur = { row: e.row, col: L[e.row].length > 0 && vcolOf(L[e.row], ec) !== 0 ? ec + 1 : ec };
        }
        this.startInsert(op, 1);
        break;
      }
      case '<C-a>':
      case '<C-x>':
      case 'g<C-a>':
      case 'g<C-x>': {
        const ranges: { row: number; col: number; len: number }[] = [];
        for (let r = s.row; r <= e.row; r++) {
          const from = linewise || r > s.row ? 0 : s.col;
          const to = linewise || r < e.row ? L[r].length : Math.min(L[r].length, e.col + 1);
          ranges.push({ row: r, col: from, len: to - from });
        }
        this.cur = { row: s.row, col: linewise ? 0 : s.col };
        this.visualAddSub(op, n, ranges, wantEol && !linewise);
        break;
      }
      default:
        this.operate(op, s, e, type, reg, { visual: true, eol, amount: n });
    }
    if (op !== 'y' && !this.bell) this.setDot(op === 'p' || op === 'P' ? putRedo(cmd, op) : cmd, shape);
  }

  /** Visual CTRL-A / CTRL-X: the first number in each line's part of the selection. */
  private visualAddSub(op: string, n: number, ranges: { row: number; col: number; len: number }[], toEol: boolean): void {
    const step = op.endsWith('<C-a>') ? n : -n;
    const progressive = op.startsWith('g');
    const cursor = { ...this.cur };
    let amount = step;
    let first: Pos | null = null;
    let last: Pos | null = null;
    for (const r of ranges) {
      const res = addInRange(this.L[r.row], r.col, r.len, amount, toEol);
      if (!res) continue;
      this.beginChange();
      this.L[r.row] = res.line;
      first ??= { row: r.row, col: res.start };
      last = { row: r.row, col: Math.max(res.start, res.end - 1) };
      if (progressive) amount += step;
    }
    this.cur = cursor;
    this.clamp();
    this.syncWant();
    if (!first || !last) {
      this.bell = true;
      return;
    }
    this.setChangeMarks(first, last);
  }

  /** An operator on a Visual block; block.ts does the work on each line. */
  private execBlock(cmd: Cmd, op: string, toEol: boolean): void {
    const L = this.L;
    const eolSel = this.want === Infinity;
    const b = blockOf(L, this.vstart!, this.cur, eolSel || toEol);
    if (this.redoBlock && !b.toEol) {
      b.start = this.redoBlock.start;
      b.end = this.redoBlock.end;
    }
    const [tl, br] = blockCorners(L, b);
    const shape: VisualShape = { linewise: false, block: true, rows: b.bottom - b.top, cols: b.end - b.start + 1, eol: eolSel };
    this.exitVisual();
    this.cur = { ...tl };
    const n = cmd.count ?? 1;
    const reg = cmd.reg;
    const blockEnd = { row: b.bottom, col: tl.col };

    if (readOnlyRegister(reg) && (op === 'y' || op === 'd' || op === 'c')) {
      // As in operate(): nothing is yanked or deleted, but c still inserts on every row of the block.
      this.fail();
      if (op === 'c') {
        this.startInsert('c', 1);
        this.ins!.block = { b, append: false, col: this.cur.col, before: L[b.top].length, indent: indentOf(L[b.top]), change: true };
      }
      return;
    }
    switch (op) {
      case 'y':
        this.store(reg, yankBlock(L, b).join('\n'), false, 'yank', yankWidth(b));
        this.setChangeMarks(tl, br, null);
        this.setCursor(tl.row, tl.col);
        return;
      case 'd':
      case 'c': {
        this.beginChange(false, b.top);
        this.store(reg, yankBlock(L, b).join('\n'), false, 'delete', yankWidth(b));
        const del = deleteBlock(L, b);
        this.replaceRows(b.top, del.rows);
        this.setCursor(b.top, del.col ?? tl.col);
        this.setChangeMarks(tl, blockEnd);
        if (op === 'c') {
          // Insert where the block was; Esc copies the text to the other rows.
          if (del.col !== null) this.cur.col = del.col;
          this.startInsert('c', 1);
          this.ins!.block = { b, append: false, col: this.cur.col, before: L[b.top].length, indent: indentOf(L[b.top]), change: true };
        }
        break;
      }
      case 'I':
      case 'A': {
        const first = blockPrep(L[b.top], b, true, op === 'I' ? 'insert' : 'append');
        let col = tl.col;
        if (op === 'A') {
          col = Math.min(first.textcol + first.textlen, L[b.top].length);
          if (first.isShort && !b.toEol && first.endspaces > 0) {
            // The first line is too short: pad it to the block's right edge.
            this.cur = { row: b.top, col: L[b.top].length };
            this.beginChange();
            L[b.top] += ' '.repeat(first.endspaces);
            col = L[b.top].length;
          }
        }
        this.cur = { row: b.top, col };
        // A count repeats the text on the first row before it is copied (Vim's op_insert()).
        this.startInsert(op, n);
        this.ins!.block = { b, append: op === 'A', col, before: L[b.top].length, indent: indentOf(L[b.top]), cursorCol: tl.col };
        break;
      }
      case 'r': {
        const ch = cmd.arg === '<Tab>' ? '\t' : cmd.arg!;
        if (!isChar(ch)) {
          this.bell = true;
          return;
        }
        this.beginChange();
        this.replaceRows(b.top, replaceBlock(L, b, ch));
        this.setCursor(tl.row, tl.col);
        this.setChangeMarks(tl, br);
        break;
      }
      case '>':
      case '<':
        if (op === '>' && this.tooLong(0, (b.bottom - b.top + 1) * n * this.sw)) return;
        this.beginChange();
        this.replaceRows(b.top, shiftBlock(L, b, (op === '>' ? 1 : -1) * n * this.sw));
        this.setCursor(tl.row, tl.col);
        this.setChangeMarks(tl, { row: b.bottom, col: L[b.bottom].length });
        break;
      case 'g~':
      case 'gu':
      case 'gU':
      case 'g?': {
        const fn = op === 'g~' ? toggleCase : op === 'gu' ? (x: string) => x.toLowerCase() : op === 'gU' ? (x: string) => x.toUpperCase() : rot13;
        this.beginChange();
        this.replaceRows(b.top, mapBlock(L, b, fn));
        this.setCursor(tl.row, tl.col);
        this.setChangeMarks(tl, br);
        break;
      }
      case 'p':
      case 'P':
        this.blockPut(cmd, b, tl, op === 'p');
        break;
      case '<C-a>':
      case '<C-x>':
      case 'g<C-a>':
      case 'g<C-x>': {
        const ranges: { row: number; col: number; len: number }[] = [];
        for (let r = b.top; r <= b.bottom; r++) {
          const bd = blockPrep(L[r], b, false, 'other');
          ranges.push({ row: r, col: bd.textcol, len: bd.textlen });
        }
        this.visualAddSub(op, n, ranges, b.toEol);
        break;
      }
    }
    if (!this.bell) this.setDot(op === 'p' || op === 'P' ? putRedo(cmd, op) : cmd, shape);
  }

  /**
   * p / P over a Visual block: the block is deleted, then the register put in
   * its place. With p (`after`) the deleted block becomes the unnamed register.
   */
  private blockPut(cmd: Cmd, b: Block, tl: Pos, after: boolean): void {
    const src = this.fetch(cmd.reg);
    if (!src) {
      // Vim's nv_put() deletes the block first (P into the black hole); only then is there nothing to put.
      const L = this.L;
      this.beginChange(false, b.top);
      if (after) this.store(null, yankBlock(L, b).join('\n'), false, 'delete', yankWidth(b));
      const del = deleteBlock(L, b);
      this.replaceRows(b.top, del.rows);
      this.setCursor(b.top, del.col ?? tl.col);
      this.setChangeMarks(tl, { row: b.bottom, col: tl.col });
      this.fail(`E353: Nothing in register ${cmd.reg ?? '"'}`);
      return;
    }
    const reg = { ...src };
    const n = cmd.count ?? 1;
    const L = this.L;
    this.beginChange(false, b.top);
    const saved = new Map(this.regs);
    this.store(null, yankBlock(L, b).join('\n'), false, 'delete', yankWidth(b));
    const deleted = this.regs.get('"');
    this.regs = saved;
    const del = deleteBlock(L, b);
    this.replaceRows(b.top, del.rows);
    this.setCursor(b.top, del.col ?? tl.col);
    // A cursor that had to move left of the block puts after itself.
    const forward = this.cur.col < tl.col;
    const parts = (reg.linewise ? reg.text.replace(/\n$/, '') : reg.text).split('\n');
    if (reg.block !== undefined) {
      const line = L[this.cur.row];
      const [first, lastCell] = cellsOf(line, this.cur.col);
      const vcol = forward && line.length > 0 ? lastCell + 1 : first;
      this.putBlockAt(this.cur.row, vcol, parts, reg.block, n, false);
    } else if (reg.linewise) {
      if (this.tooLong(parts.length * n, (reg.text.length + 1) * n)) return;
      const all = repeatLines(parts, n);
      const at = after ? b.bottom + 1 : b.top;
      this.splice(at, 0, all);
      this.setChangeMarks({ row: at, col: 0 }, { row: at + all.length - 1, col: 0 });
      this.toLine(at);
    } else if (parts.length === 1) {
      if (this.tooLong(0, (b.bottom - b.top + 1) * reg.text.length * n)) return;
      const text = reg.text.repeat(n);
      const col = forward && L[this.cur.row].length > 0 ? this.cur.col + 1 : this.cur.col;
      this.replaceRows(b.top, putOnEachRow(L, b, col, text));
      this.setCursor(b.top, col + text.length - 1);
      this.setChangeMarks({ row: b.top, col }, { row: b.bottom, col: col + text.length - 1 });
    } else {
      this.put({ ...cmd, count: n }, !forward, false);
    }
    if (after && deleted) this.regs.set('"', deleted);
  }

  /** Put a block register's rows at screen column `vcol`, adding lines at the end when needed. */
  private putBlockAt(row: number, vcol: number, parts: string[], width: number, count: number, cursorAfter: boolean): void {
    // Each row gets `count` copies padded to the block's width, after padding up to `vcol`.
    if (this.tooLong(Math.max(0, row + parts.length - this.L.length), parts.length * (count * (width + 1) + vcol + 1))) return;
    const res = putBlock(this.L, row, vcol, parts, width, count);
    this.beginChange();
    const existing = Math.min(res.rows.length, this.L.length - row);
    this.replaceRows(row, res.rows.slice(0, existing));
    if (existing < res.rows.length) this.splice(this.L.length, 0, res.rows.slice(existing));
    const lastRow = row + res.rows.length - 1;
    this.setChangeMarks({ row, col: res.col }, { row: lastRow, col: res.endCol });
    if (cursorAfter) {
      this._mode = 'insert'; // allow resting one past the end while clamping
      this.setCursor(lastRow, res.endCol + 1);
      this._mode = 'normal';
      this.clamp();
    } else this.setCursor(row, res.col);
  }

  /** Replace rows start.. with new text (same number of lines). */
  private replaceRows(start: number, rows: readonly string[]): void {
    rows.forEach((text, i) => {
      this.L[start + i] = text;
    });
  }

  private visualObject(key: string, obj: string, n: number): void {
    if (obj === 's') {
      const r = sentenceObject(this.L, this.cur, n, key === 'a', this.vstart, (p) => this.setpcmark(p));
      if (r.kind !== 'visual') return;
      // A new selection is charwise; an extended one keeps its start and mode.
      if (!r.extended) {
        this.vstart = r.start;
        this._mode = 'visual';
      }
      this.cur = r.cursor;
      this.clamp();
      this.syncWant();
      return;
    }
    const single = cmpPos(this.vstart!, this.cur) === 0;
    const isWord = obj === 'w' || obj === 'W';
    const [s, e] = this.orderedSelection();
    let o: TextObject | null;
    if (isWord && !single && cmpPos(this.cur, this.vstart!) > 0) {
      o = this.textObject(key, obj, n, this.vstart!);
    } else {
      o = this.textObject(key, obj, n);
      if (obj === 'p') {
        // A multi-line selection grows downward; so does a linewise one that
        // sits on the first line of its paragraph (Vim's "Vipip" rule).
        const atStart = o && this._mode === 'vline' && o.start.row === this.cur.row;
        if (s.row !== e.row || atStart) {
          const end = extendParagraph(this.L, e.row, n, key === 'a');
          o = end === null ? null : { start: { row: s.row, col: 0 }, end: { row: end, col: 0 }, type: 'line' };
        }
      } else if (o && !single && key === 'i' && (obj === '"' || obj === "'" || obj === '`')) {
        // i" on a selection that is already the inside of the quotes adds the quotes.
        if (cmpPos(o.start, s) === 0 && cmpPos(this.before(o.end), e) === 0) {
          o = { start: this.before(o.start), end: { row: o.end.row, col: o.end.col + 1 }, type: 'ex' };
        }
      } else if (o && !single && !isWord) {
        // Already covering this object: grow to the enclosing one.
        const end = o.type === 'ex' ? this.before(o.end) : o.end;
        if (cmpPos(o.start, s) >= 0 && cmpPos(end, e) <= 0) o = this.textObject(key, obj, n + 1) ?? o;
      }
    }
    // Nothing between the brackets: Vim's current_block() fails in Visual mode and the selection stays.
    if (o && key === 'i' && BRACKETS[obj] && o.type === 'ex' && cmpPos(o.start, o.end) === 0) o = null;
    if (!o) {
      this.bell = true;
      return;
    }
    let end = { ...o.end };
    if (o.type === 'ex' && !isWord) {
      if (end.col === 0 && end.row > o.start.row) {
        // Ends at a line break: select through the end of the previous line.
        end = { row: end.row - 1, col: this.L[end.row - 1].length };
      } else if (cmpPos(end, o.start) > 0) {
        end = this.before(end);
      }
    }
    if (this._mode !== 'vblock') this._mode = o.type === 'line' ? 'vline' : 'visual';
    const startRow = Math.min(o.start.row, this.lastRow);
    this.vstart = { row: startRow, col: Math.min(o.start.col, this.L[startRow].length) };
    this.cur = end;
    this.clamp();
    this.syncWant();
  }

  private before(p: Pos): Pos {
    if (p.col > 0) return { row: p.row, col: p.col - 1 };
    if (p.row > 0) return { row: p.row - 1, col: Math.max(0, this.L[p.row - 1].length - 1) };
    return { ...p };
  }

  private visualPut(cmd: Cmd, s: Pos, e: Pos, linewise: boolean, eol: boolean, saveDeleted: boolean): void {
    const src = this.fetch(cmd.reg);
    if (!src) {
      // Vim's nv_put() deletes the selection first (P into the black hole); only then is there nothing to put.
      this.beginChange();
      this.operate('d', s, e, linewise ? 'line' : 'in', saveDeleted ? null : '_', { visual: true, eol });
      this.fail(`E353: Nothing in register ${cmd.reg ?? '"'}`);
      return;
    }
    const n = cmd.count ?? 1;
    const L = this.L;
    this.beginChange();
    const reg = { ...src };
    // Delete the selection without disturbing the register we are pasting from.
    const saved = new Map(this.regs);
    this.operate('d', s, e, linewise ? 'line' : 'in', null, { visual: true, eol });
    const deleted = this.regs.get('"');
    this.regs = saved;
    if (saveDeleted && deleted) this.regs.set('"', deleted);

    const block = (reg.linewise ? reg.text.replace(/\n$/, '') : reg.text).split('\n');
    if (reg.block === undefined && this.tooLong((reg.linewise ? block.length : breaks(reg.text)) * n, reg.text.length * n)) return;
    if (linewise) {
      // The deleted lines left the cursor on the line that followed them.
      const emptied = L.length === 1 && L[0] === '' && s.row === 0;
      const all = repeatLines(block, n);
      if (emptied) this.splice(0, 1, all);
      else this.splice(Math.min(s.row, L.length), 0, all);
      const lastPut = s.row + all.length - 1;
      this.setChangeMarks({ row: s.row, col: 0 }, { row: lastPut, col: Math.max(0, L[lastPut].length - 1) });
      this.toLine(s.row);
    } else if (reg.block !== undefined) {
      // A block register goes in as a block where the selection started.
      this.putBlockAt(s.row, cellsOf(L[s.row], s.col)[0], block, reg.block, n, false);
    } else if (reg.linewise) {
      const line = L[s.row];
      this.splice(s.row, 1, [line.slice(0, s.col), ...repeatLines(block, n), line.slice(s.col)]);
      const lastPut = s.row + block.length * n;
      this.setChangeMarks({ row: s.row + 1, col: 0 }, { row: lastPut, col: Math.max(0, L[lastPut].length - 1) });
      this.toLine(s.row + 1);
    } else {
      const text = reg.text.repeat(n);
      const line = L[s.row];
      const col = Math.min(s.col, line.length);
      const parts = (line.slice(0, col) + text).split('\n');
      const endCol = parts[parts.length - 1].length;
      parts[parts.length - 1] += line.slice(col);
      this.splice(s.row, 1, parts);
      this.setChangeMarks({ row: s.row, col }, { row: s.row + parts.length - 1, col: Math.max(0, endCol - 1) });
      if (parts.length === 1) this.setCursor(s.row, Math.max(col, endCol - 1));
      else this.setCursor(s.row, col);
    }
  }

  // ----------------------------------------------------------- insert mode

  private startInsert(kind: string, count: number): void {
    // An insert typed after CTRL-O is a fresh one; one replayed by "." still returns to Insert mode.
    if (!this.dotting) this.insRestart = null;
    this.ins = { kind, count, keys: [], replace: false, replaced: [], start: { ...this.cur } };
    this._mode = 'insert';
    this.insRegPending = false;
    this.insWait = null;
  }

  private insertText(text: string): void {
    const c = this.cur;
    const line = this.L[c.row];
    this.setDotMark(c);
    const parts = (line.slice(0, c.col) + text).split('\n');
    const endCol = parts[parts.length - 1].length;
    parts[parts.length - 1] += line.slice(c.col);
    this.splice(c.row, 1, parts);
    this.cur = { row: c.row + parts.length - 1, col: endCol };
  }

  private insertKey(key: string): void {
    const s = this.ins!;
    const L = this.L;
    const c = this.cur;
    const line = L[c.row];
    if (!this.insRepeating) s.keys.push(key);
    if (this.insertPending(key)) return;

    if (this.insRegPending) {
      // Ctrl-R Ctrl-R / Ctrl-O / Ctrl-P {reg} insert literally, which Ctrl-R already does.
      if (key === '<C-r>' || key === '<C-o>' || key === '<C-p>') return;
      this.insRegPending = false;
      if (key === '<Esc>') return;
      if (key === '=') {
        // Vim asks for an expression; the prompt is shown, then refused.
        if (this.dotting || this.insRepeating) this.fail(MISSING_EXPR);
        else {
          this.enterCmdline('=', '', null, null);
          this.cmdToInsert = true;
        }
        return;
      }
      const why = missingRegister(key);
      const r = isChar(key) ? this.fetch(key) : null;
      if (!r) {
        // ins_reg(): an empty or unknown register only beeps.
        this.softFail(why ?? undefined);
        return;
      }
      if (this.tooLong(breaks(r.text), r.text.length)) return;
      this.beginChange();
      this.insertText(r.text);
      return;
    }

    switch (key) {
      case '<Esc>':
        this.finishInsert();
        return;
      case '<CR>':
        this.beginChange();
        this.splice(c.row, 1, [line.slice(0, c.col), line.slice(c.col)]);
        // Vim's open_line() reports the change where the line was split.
        this.setDotMark(c);
        this.cur = { row: c.row + 1, col: 0 };
        return;
      case '<C-v>':
        this.insWait = { kind: 'literal', hex: false, octal: false, unicode: '', code: 0, digits: 0 };
        return;
      case '<C-t>':
      case '<C-d>':
        this.insertIndent(key === '<C-t>');
        return;
      case '<C-e>':
      case '<C-y>': {
        // The character at the same screen column in the line below / above.
        const other = L[c.row + (key === '<C-e>' ? 1 : -1)];
        const oc = other === undefined ? -1 : colAtVcol(other, cellsOf(line, c.col)[0]);
        if (other === undefined || oc >= other.length) {
          this.softFail();
          return;
        }
        this.typeChars(other[oc]);
        return;
      }
      case '<C-a>':
      case '<C-@>': {
        const keys = this.lastInsertKeys;
        if (!keys) {
          this.fail('E29: No inserted text yet');
          return;
        }
        const was = this.insRepeating;
        this.insRepeating = true;
        for (const k of keys) this.insertKey(k);
        this.insRepeating = was;
        if (key === '<C-@>') this.finishInsert();
        return;
      }
      case '<C-]>':
        return; // no abbreviations to expand
      case '<C-o>':
        this.insertCtrlO();
        return;
      case '<BS>':
        if (s.replace) {
          this.replaceBackspace();
          return;
        }
        if (c.col > 0) {
          this.beginChange();
          L[c.row] = line.slice(0, c.col - 1) + line.slice(c.col);
          c.col--;
          this.setDotMark(c);
        } else if (c.row > 0) {
          this.insertKeyAsBackspace();
        }
        return;
      case '<Del>':
        if (c.col < line.length) {
          this.beginChange();
          L[c.row] = line.slice(0, c.col) + line.slice(c.col + 1);
          this.setDotMark(c);
        } else if (c.row < L.length - 1) {
          this.beginChange();
          this.joinMarks(c.row + 1, c.row, line.length);
          this.splice(c.row, 2, [line + L[c.row + 1]]);
          this.joinDotMarks(c.row, line.length);
        }
        return;
      case '<C-w>': {
        if (c.col === 0) {
          if (s.replace) this.replaceBackspace();
          else this.insertKeyAsBackspace();
          return;
        }
        const stop = s.start.row === c.row && s.start.col < c.col ? s.start.col : 0;
        let i = c.col;
        while (i > stop && isBlank(line[i - 1])) i--;
        if (i > stop) {
          const word = isWordChar(line[i - 1]);
          while (i > stop && !isBlank(line[i - 1]) && isWordChar(line[i - 1]) === word) i--;
        }
        if (s.replace) {
          // Replace mode only steps back, putting back what was typed over.
          for (let n = c.col - i; n > 0; n--) this.replaceBackspace();
          return;
        }
        this.beginChange();
        L[c.row] = line.slice(0, i) + line.slice(c.col);
        c.col = i;
        this.setDotMark(c);
        return;
      }
      case '<C-u>': {
        if (c.col === 0) {
          if (s.replace) this.replaceBackspace();
          else this.insertKeyAsBackspace();
          return;
        }
        const to = s.start.row === c.row && s.start.col < c.col ? s.start.col : 0;
        if (s.replace) {
          for (let n = c.col - to; n > 0; n--) this.replaceBackspace();
          return;
        }
        this.beginChange();
        L[c.row] = line.slice(0, to) + line.slice(c.col);
        c.col = to;
        this.setDotMark(c);
        return;
      }
      case '<C-r>':
        this.insRegPending = true;
        return;
      case '<Tab>':
        this.typeChars('  ');
        return;
      case '<Left>':
      case '<Right>':
      case '<Up>':
      case '<Down>':
      case '<Home>':
      case '<End>': {
        const before = { ...c };
        if (key === '<Left>') {
          if (c.col > 0) c.col--;
        } else if (key === '<Right>') {
          if (c.col < line.length) c.col++;
        } else if (key === '<Up>') {
          if (c.row > 0) this.cur = { row: c.row - 1, col: Math.min(c.col, L[c.row - 1].length) };
        } else if (key === '<Down>') {
          if (c.row < L.length - 1) this.cur = { row: c.row + 1, col: Math.min(c.col, L[c.row + 1].length) };
        } else if (key === '<Home>') {
          c.col = 0;
        } else {
          c.col = line.length;
        }
        // An arrow that cannot move only beeps; <Home> and <End> always split the insert.
        if (key === '<Home>' || key === '<End>' || cmpPos(before, this.cur) !== 0) this.restartInsert(before);
        else this.softBell = true;
        return;
      }
    }
    // Refused or unknown Insert-mode keys beep without stopping a macro, as Insert mode does in Vim.
    const missing = MISSING_INSERT[key];
    if (missing) {
      this.softFail(missing.message);
      if (missing.swallow > 0) this.insWait = { kind: 'swallow', left: missing.swallow, ctrlOnly: key === '<C-x>' };
      return;
    }
    if (!isChar(key)) {
      this.softFail();
      return;
    }
    this.typeChars(key);
  }

  /**
   * Keys owed to an Insert-mode command still being typed: Ctrl-V's character
   * or code, or the rest of a refused command. True when `key` was used up.
   */
  private insertPending(key: string): boolean {
    const w = this.insWait;
    if (!w) return false;
    if (w.kind === 'literal') {
      // A line break typed literally goes in as a NUL, as in Vim (NL-used-for-Nul): a line never holds one.
      const literal = (ch: string) => (ch === '\n' ? '\u0000' : ch);
      // Port of get_literal(): x o u U pick the base (even after digits), digits build the code.
      if (key === 'x' || key === 'X') w.hex = true;
      else if (key === 'o' || key === 'O') w.octal = true;
      else if (key === 'u' || key === 'U') w.unicode = key;
      else {
        const hexLike = w.hex || w.unicode !== '';
        const digit = hexLike ? /^[0-9a-fA-F]$/ : w.octal ? /^[0-7]$/ : /^[0-9]$/;
        if (!digit.test(key)) {
          this.insWait = null;
          if (w.digits === 0) {
            // No number: the key itself goes in literally.
            const enc = encodeToken(key);
            this.typeChars(isChar(key) ? key : enc.length === 1 && enc.charCodeAt(0) < 32 ? literal(enc) : key);
            return true;
          }
          this.typeChars(literal(String.fromCodePoint(w.code)));
          return false;
        }
        w.code = w.code * (hexLike ? 16 : w.octal ? 8 : 10) + parseInt(key, 16);
        w.digits++;
      }
      if (w.code > 255 && w.unicode === '') w.code = 255;
      const done = w.hex
        ? w.digits >= 2
        : w.unicode
          ? w.digits >= (w.unicode === 'u' ? 4 : 8)
          : w.digits >= 3;
      if (done) {
        this.insWait = null;
        this.typeChars(literal(String.fromCodePoint(w.code)));
      }
      return true;
    }
    if (w.kind === 'swallow') {
      if (w.ctrlOnly && !/^<C-.>$/.test(key)) {
        this.insWait = null;
        return false;
      }
      if (--w.left <= 0) this.insWait = null;
      return true;
    }
    return false;
  }

  /** Insert-mode CTRL-T / CTRL-D: one 'shiftwidth' more or less indent, rounded to it. */
  private insertIndent(more: boolean): void {
    const c = this.cur;
    const s = this.ins!;
    let line = this.L[c.row];
    // "0 CTRL-D" and "^ CTRL-D" delete all indent, and the 0 or ^ just typed.
    let all = false;
    const prev = line[c.col - 1];
    if (!more && (prev === '0' || prev === '^') && s.keys[s.keys.length - 2] === prev) {
      line = line.slice(0, c.col - 1) + line.slice(c.col);
      c.col--;
      all = true;
    }
    const lead = indentOf(line);
    const width = indentWidth(line);
    const sw = this.sw;
    let target: number;
    if (all) target = 0;
    else if (more) target = (Math.floor(width / sw) + 1) * sw;
    else target = width % sw ? Math.floor(width / sw) * sw : Math.max(0, width - sw);
    this.beginChange();
    this.L[c.row] = ' '.repeat(target) + line.slice(lead);
    c.col = c.col >= lead ? c.col + target - lead : Math.min(c.col, target);
    this.setDotMark({ row: c.row, col: target });
  }

  /**
   * Moving the cursor with an arrow key starts a new insert: what was typed
   * so far becomes its own undo step and "." only repeats what follows.
   */
  private restartInsert(before: Pos): void {
    const s = this.ins!;
    // Vim's start_arrow(): '[ and '] go around what was typed, unless nothing was.
    if (!s.restarted) this.setChangeMarks(s.start, before, null);
    s.start = { ...this.cur };
    if (this.insRepeating || this.dotting) return;
    // What was typed so far is what "." repeats, until something new is typed.
    this.commitInsertDot(s.keys.slice(0, -1));
    s.keys = [];
    s.count = 1;
    s.kind = 'i';
    s.restarted = true;
    if (this.hold === 0) this.closeUndo();
  }

  /** Vim's stop_arrow(): the first change after an arrow key or CTRL-O starts a new "i" for ".". */
  private stopArrow(): void {
    const s = this.ins;
    if (!s?.restarted) return;
    s.restarted = false;
    if (this.insRepeating || this.dotting) return;
    this.dotBefore = this.dot;
    const blank: Cmd = { reg: null, count: null, op: null, key: 'i', arg: null };
    this.pendingDot = { cmd: blank, visual: null, insertKeys: null };
  }

  private commitInsertDot(keys: readonly string[]): void {
    if (this.pendingDot && !this.dotting) this.dot = { ...this.pendingDot, insertKeys: [...keys, '<Esc>'] };
    this.pendingDot = null;
  }

  /**
   * Insert-mode CTRL-O: leave Insert mode like <Esc>, but without the count
   * and without stepping left unless past the end of the line; Insert mode
   * resumes once the next Normal-mode command is done.
   */
  private insertCtrlO(): void {
    const s = this.ins!;
    const row = this.cur.row;
    const atEol = this.cur.col >= this.L[row].length;
    // "." repeats the change before this insert, unless nothing was typed since a restart.
    const old = !s.restarted;
    const dot = this.dotBefore;
    this.syncWant();
    this.finishInsert(true);
    this.insRestart = { replace: s.replace, atEol, row, old, dot, armed: false };
  }

  /** Back to Insert mode after the CTRL-O command (the end of Vim's normal_cmd()). */
  private resumeInsert(): void {
    const r = this.insRestart!;
    this.insRestart = null;
    const line = this.L[this.cur.row];
    // Past the end again if it was there before, or after "$" or "80|".
    const back = (r.atEol && this.cur.row === r.row) || this.want > vcolOf(line, this.cur.col);
    if (back && line.length > 0 && this.cur.col === line.length - 1) this.cur.col++;
    this.startInsert(r.replace ? 'R' : 'i', 1);
    this.ins!.replace = r.replace;
    this.ins!.restarted = true;
    this.resumedNow = true;
    this.resumedName = r.replace ? 'R' : 'i';
  }

  /** <BS> in Replace mode: put back what the last typed character replaced, or just step back. */
  private replaceBackspace(): void {
    const s = this.ins!;
    const c = this.cur;
    const L = this.L;
    if (!s.replaced.length || c.col === 0) {
      if (c.col > 0) c.col--;
      else if (c.row > 0) this.cur = { row: c.row - 1, col: L[c.row - 1].length };
      s.replaced = [];
      return;
    }
    const orig = s.replaced.pop()!;
    const line = L[c.row];
    L[c.row] = line.slice(0, c.col - 1) + (orig ?? '') + line.slice(c.col);
    c.col--;
  }

  private insertKeyAsBackspace(): void {
    // At column 0 the word/line erasers fall back to joining with the previous line.
    const c = this.cur;
    if (c.row === 0) return;
    this.beginChange();
    const prev = this.L[c.row - 1];
    this.joinMarks(c.row, c.row - 1, prev.length);
    this.splice(c.row - 1, 2, [prev + this.L[c.row]]);
    this.joinDotMarks(c.row - 1, prev.length);
    this.cur = { row: c.row - 1, col: prev.length };
  }

  private typeChars(text: string): void {
    const s = this.ins!;
    const c = this.cur;
    this.beginChange();
    for (const ch of text) {
      const line = this.L[c.row];
      if (s.replace) {
        s.replaced.push(c.col < line.length ? line[c.col] : null);
        this.L[c.row] = line.slice(0, c.col) + ch + line.slice(c.col + 1);
      } else {
        this.L[c.row] = line.slice(0, c.col) + ch + line.slice(c.col);
      }
      this.setDotMark(c);
      c.col += ch.length;
    }
  }

  private finishInsert(ctrlO = false): void {
    const s = this.ins!;
    // A count repeats what was typed; 3o<Esc> still opens three lines.
    if (!ctrlO && s.count > 1 && !this.insRepeating && (s.keys.length > 1 || s.kind === 'o' || s.kind === 'O')) {
      const body = s.keys.slice(0, -1);
      // Each round adds about what this one did: refuse up front what would pass the limits (E1240).
      const opens = s.kind === 'o' || s.kind === 'O' ? 1 : 0;
      const typed = cmpPos(s.start, this.cur) < 0 ? this.textBetween(s.start, this.cur).length : 0;
      const rows = Math.max(0, this.cur.row - s.start.row) + opens;
      const rounds = this.tooLong(rows * (s.count - 1), (typed + opens) * (s.count - 1)) ? 1 : s.count;
      this.insRepeating = true;
      for (let i = 1; i < rounds; i++) {
        if (s.kind === 'o' || s.kind === 'O') {
          this.splice(this.cur.row + 1, 0, ['']);
          this.cur = { row: this.cur.row + 1, col: 0 };
        }
        for (const k of body) this.insertKey(k);
      }
      this.insRepeating = false;
    }
    const end = { ...this.cur };
    this.lastInsertKeys = s.keys.slice(0, -1).filter((k) => k !== '<C-a>' && k !== '<C-@>');
    this.insWait = null;
    this.marks.set('^', { ...this.cur });
    this.ins = null;
    this.insRegPending = false;
    this._mode = 'normal';
    // Going back to Insert mode, the cursor only steps left from past the end of the
    // line; so does a change ("c") that "." replays during a CTRL-O command.
    if (!ctrlO && !(this.insRestart && s.kind === 'c')) this.setCursor(this.cur.row, Math.max(0, this.cur.col - 1));
    else if (this.cur.col >= this.L[this.cur.row].length) this.cur.col = Math.max(0, this.cur.col - 1);
    if (!s.restarted) this.setChangeMarks(s.start, end, null);
    if (s.block) this.finishBlockInsert(s.block, end);
    this.commitInsertDot(s.keys.slice(0, -1));
  }

  /** Esc after I, A or c on a block: what was typed on the first row goes on the others too. */
  private finishBlockInsert(bi: BlockInsert, end: Pos): void {
    // Like Vim's op_insert(), only when Insert mode ended on the block's first line: typing may have
    // joined lines (<BS> in column 0, <Del> at the end, CTRL-W, CTRL-U) or split them.
    if (end.row !== bi.b.top) return;
    const first = this.L[bi.b.top];
    // CTRL-T / CTRL-D moved the text after the indent: what was typed starts that much further.
    // c follows any indent change, I and A only one that grew (op_change() / op_insert()).
    const shift = indentOf(first) - bi.indent;
    const moved = bi.col > bi.indent && (bi.change ? shift !== 0 : shift > 0) ? shift : 0;
    const added = first.length - bi.before - moved;
    if (added <= 0 || this.tooLong(0, added * (bi.b.bottom - bi.b.top))) return;
    const text = first.slice(bi.col + moved, bi.col + moved + added);
    const res = insertIntoBlock(this.L, bi.b, text, bi.append);
    this.beginChange();
    this.replaceRows(bi.b.top + 1, res.rows);
    if (bi.cursorCol !== undefined) this.setCursor(bi.b.top, bi.cursorCol);
    this.setChangeMarks({ row: bi.b.top, col: bi.col }, res.end ?? end, null);
  }

  // ---------------------------------------------------------- command line

  private enterCmdline(prefix: string, initial: string, cmd: Cmd | null, visual: VisualState | null): void {
    this.cmdPrefix = prefix;
    this.cmdText = initial;
    this.cmdCmd = cmd;
    this.cmdVisual = visual ? { mode: visual.mode, start: { ...visual.start } } : null;
    this.cmdLiteral = false;
    this.cmdRegPending = false;
    this.cmdFromVisual = false;
    this.cmdPendingKeys = null;
    this.cmdToInsert = false;
    this.cmdSwallow = 0;
    this.histPos = null;
    this.vstart = null;
    this._mode = 'cmdline';
  }

  private leaveCmdline(): VisualState | null {
    const v = this.cmdVisual;
    this.cmdVisual = null;
    this.cmdCmd = null;
    this._mode = this.cmdToInsert ? 'insert' : 'normal';
    this.cmdToInsert = false;
    if (v) {
      this._mode = v.mode;
      this.vstart = v.start;
    }
    return v;
  }

  /** The Visual selection to come back to after a command line, if any. */
  private visualState(): VisualState | null {
    const m = this._mode;
    if (!this.vstart || (m !== 'visual' && m !== 'vline' && m !== 'vblock')) return null;
    return { mode: m, start: { ...this.vstart } };
  }

  /** Text under the cursor for Ctrl-R Ctrl-W (word) and Ctrl-R Ctrl-A (WORD). */
  private wordUnderCursor(big: boolean): string {
    const line = this.L[this.cur.row];
    const inWord = (ch: string | undefined) => (big ? ch !== undefined && !isBlank(ch) : isWordChar(ch));
    let s = this.cur.col;
    while (s < line.length && !inWord(line[s])) s++;
    while (s > 0 && inWord(line[s - 1])) s--;
    let e = s;
    while (e < line.length && inWord(line[e])) e++;
    return line.slice(s, e);
  }

  /** Vim's add_to_history(): a repeated entry moves to the end; at most 50 are kept. */
  private addHistory(kind: ':' | '/', text: string): void {
    if (text === '') return;
    const list = this.history[kind];
    const old = list.indexOf(text);
    if (old >= 0) list.splice(old, 1);
    list.push(text);
    if (list.length > 50) list.shift();
  }

  /** <Up> / <Down>: older or newer history entries that start with what was typed. */
  private recallHistory(older: boolean, prefixMatch: boolean): void {
    const list = this.history[this.cmdPrefix === ':' ? ':' : '/'];
    if (this.histPos === null) {
      this.histPos = list.length;
      this.histPrefix = prefixMatch ? this.cmdText : '';
    }
    let i = this.histPos;
    for (;;) {
      i += older ? -1 : 1;
      if (i < 0) {
        this.bell = true;
        return;
      }
      if (i >= list.length) {
        if (this.histPos >= list.length) {
          this.bell = true;
          return;
        }
        this.histPos = list.length;
        this.cmdText = this.histPrefix;
        return;
      }
      if (list[i].startsWith(this.histPrefix)) break;
    }
    this.histPos = i;
    this.cmdText = list[i];
  }

  private cmdKey(key: string): void {
    if (this.cmdSwallow > 0) {
      this.cmdSwallow--;
      return;
    }
    if (this.cmdLiteral) {
      this.cmdLiteral = false;
      this.cmdText += encodeToken(key);
      return;
    }
    if (this.cmdRegPending) {
      if (key === '<C-r>' || key === '<C-o>' || key === '<C-p>') return; // literal variants
      this.cmdRegPending = false;
      if (key === '<Esc>') return;
      if (key === '<C-w>' || key === '<C-a>') {
        this.cmdText += this.wordUnderCursor(key === '<C-a>');
        return;
      }
      if (key === '<C-l>') {
        this.cmdText += this.L[this.cur.row];
        return;
      }
      if (key === '=') {
        this.fail(MISSING_EXPR);
        return;
      }
      const r = isChar(key) ? this.fetch(key) : null;
      if (!r) {
        this.fail(missingRegister(key) ?? undefined);
        return;
      }
      if (this.cmdText.length + r.text.length > MAX_CHARS) {
        this.fail(E1240);
        return;
      }
      // Lines are separated by CR, and a linewise register ends in one too (Vim's cmdline_paste_reg()).
      this.cmdText += r.text.replace(/\n/g, '\r');
      return;
    }
    switch (key) {
      case '<Esc>':
        this.leaveCmdline();
        return;
      case '<CR>':
      case '<C-j>': {
        const text = this.cmdText;
        const prefix = this.cmdPrefix;
        const cmd = this.cmdCmd;
        const fromVisual = this.cmdFromVisual;
        const pending = this.cmdPendingKeys;
        const toInsert = this.cmdToInsert;
        this.leaveCmdline();
        if (prefix === ':' || prefix === '/' || prefix === '?') this.addHistory(prefix === ':' ? ':' : '/', text);
        if (prefix === '=') {
          // The expression itself cannot be evaluated; the command using it is refused later.
          if (toInsert) this.fail(MISSING_EXPR);
          else this.keys = pending ?? [];
        } else if (prefix === ':') {
          if (this.draft?.name === ':') this.draft.name = exCommandName(text);
          // A command typed from Visual mode starts at the top of the selection.
          const top = this.marks.get('<');
          if (fromVisual && top) this.setCursor(top.row, top.col);
          this.runExTop(text);
        } else if (cmd) {
          const full = { ...cmd, arg: text };
          if (this._mode === 'normal') this.execNormal(full);
          else this.execVisual(full);
        }
        this.clamp();
        this.checkpcmark();
        return;
      }
      case '<BS>':
        if (this.cmdText === '') this.leaveCmdline();
        else this.cmdText = this.cmdText.slice(0, -1);
        return;
      case '<Del>':
        this.cmdText = this.cmdText.slice(0, -1);
        return;
      case '<C-w>':
        this.cmdText = this.cmdText.replace(/(\w+|[^\w\s]+)?\s*$/, '');
        return;
      case '<C-u>':
        this.cmdText = '';
        return;
      case '<C-v>':
        this.cmdLiteral = true;
        return;
      case '<C-r>':
        this.cmdRegPending = true;
        return;
      case '<Up>':
      case '<Down>':
      case '<C-p>':
      case '<C-n>':
        if (this.cmdPrefix === '=') this.bell = true;
        else this.recallHistory(key === '<Up>' || key === '<C-p>', key === '<Up>' || key === '<Down>');
        return;
      case '<End>':
      case '<C-e>':
        return; // the cursor is always at the end already
      case '<Left>':
      case '<Right>':
      case '<Home>':
      case '<C-b>':
        this.fail('Moving the cursor inside the command line is not available here');
        return;
      case '<Tab>':
        this.fail('Command-line completion (Tab) is not available here');
        return;
      case '<C-k>':
        this.fail('Digraphs (Ctrl-K) are not available here');
        this.cmdSwallow = 2;
        return;
    }
    if (isChar(key)) this.cmdText += key;
    else this.bell = true;
  }

  // ----------------------------------------------------------- ex commands

  private runExTop(text: string): void {
    this.lastEx = text;
    this.hold++;
    try {
      this.runEx(text);
    } finally {
      this.hold--;
    }
  }

  /** Parse one address at s[i]; returns [row | null (absent), next index], or an error message ('' for the usual one). */
  private parseAddress(s: string, i: number): [number | null, number] | string {
    let base: number | null = null;
    const digits = /^\d+/.exec(s.slice(i));
    if (digits) {
      base = Number(digits[0]) - 1;
      i += digits[0].length;
    } else if (s[i] === '.') {
      base = this.cur.row;
      i++;
    } else if (s[i] === '$') {
      base = this.lastRow;
      i++;
    } else if (s[i] === "'") {
      const mark = this.marks.get(s[i + 1] === '`' ? "'" : s[i + 1]);
      if (!mark) return '';
      base = Math.min(mark.row, this.lastRow);
      i += 2;
    } else if (s[i] === '/' || s[i] === '?') {
      const delim = s[i];
      let j = i + 1;
      while (j < s.length && s[j] !== delim) j += s[j] === '\\' ? 2 : 1;
      const pat = s.slice(i + 1, j) || this.lastSearch?.pat || '';
      const why = patternRefusal(pat);
      if (why) return why;
      const re = compilePattern(pat);
      const n = this.L.length;
      base = null;
      for (let k = 1; k <= n; k++) {
        const row = (((this.cur.row + (delim === '/' ? k : -k)) % n) + n) % n;
        re.lastIndex = 0;
        if (re.test(this.L[row])) {
          base = row;
          break;
        }
      }
      if (base === null) return '';
      i = Math.min(s.length, j + 1);
    }
    for (;;) {
      const m = /^\s*([+-])(\d*)/.exec(s.slice(i));
      if (!m) break;
      const delta = (m[2] === '' ? 1 : Number(m[2])) * (m[1] === '+' ? 1 : -1);
      base = (base ?? this.cur.row) + delta;
      i += m[0].length;
    }
    return [base, i];
  }

  private parseRange(s: string): { rows: number[]; rest: string } | string {
    let i = 0;
    const rows: number[] = [];
    const skip = () => {
      while (s[i] === ' ' || s[i] === '\t') i++;
    };
    skip();
    if (s[i] === '%') {
      return { rows: [0, this.lastRow], rest: s.slice(i + 1) };
    }
    for (;;) {
      skip();
      const a = this.parseAddress(s, i);
      if (typeof a === 'string') return a;
      const [row, next] = a;
      i = next;
      skip();
      const sep = s[i] === ',' || s[i] === ';';
      if (row !== null) rows.push(row);
      else if (sep || rows.length) rows.push(this.cur.row);
      if (!sep) break;
      if (s[i] === ';' && row !== null) this.cur = this.clampPos({ row, col: 0 });
      i++;
    }
    return { rows, rest: s.slice(i) };
  }

  private runEx(input: string): void {
    const s = input.replace(/^[ \t:]+/, '');
    if (s === '') return;
    const R = this.parseRange(s);
    if (typeof R === 'string') {
      this.fail(R || 'E16: Invalid range');
      return;
    }
    const last = this.lastRow;
    const has = R.rows.length > 0;
    let r1 = has ? R.rows[R.rows.length >= 2 ? R.rows.length - 2 : 0] : this.cur.row;
    let r2 = has ? R.rows[R.rows.length - 1] : this.cur.row;
    if (r1 > r2) {
      this.fail('E493: Backwards range given');
      return;
    }
    let rest = R.rest.replace(/^[ \t]+/, '');
    // "|" chains commands, except after :global and :normal which take it as argument.
    let chained: string | null = null;
    if (!/^(g|gl|glo|glob|globa|global|v|vg|vgl|vglo|vglob|vgloba|vglobal|norm|norma|normal|s|&&?)(?![a-zA-Z])/.test(rest)) {
      for (let i = 0; i < rest.length; i++) {
        if (rest[i] === '\\') i++;
        else if (rest[i] === '\x16') i++;
        else if (rest[i] === '|') {
          chained = rest.slice(i + 1);
          rest = rest.slice(0, i);
          break;
        }
      }
    }
    if (chained !== null) {
      this.runEx(s.slice(0, s.length - chained.length - 1));
      if (!this.bell) this.runEx(chained);
      return;
    }
    const m = /^([a-zA-Z]+|[&<>~!=#@*])([\s\S]*)$/.exec(rest);

    if (rest === '') {
      // Not a jump: only Vim's Ex mode turns ":3" into ":3print", which is one.
      if (r2 > last) r2 = last;
      this.toLine(Math.max(0, r2));
      return;
    }
    if (!m) {
      if (!this.globalBusy) this.exOut = s.trim();
      return;
    }
    let name = m[1];
    let arg = m[2];
    // ":s" may be followed directly by its delimiter, flags or nothing; split
    // names like "sgi" are not supported, but "s#a#b#" and "g/re/" are.
    const destZeroOk =
      name === 't' || isAbbrev(name, 'move', 1) || isAbbrev(name, 'copy', 2) || isAbbrev(name, 'put', 2);
    if (r1 < 0) r1 = 0;
    if (r2 < 0 && !destZeroOk) r2 = 0;
    if (r1 > last || r2 > last) {
      this.fail('E16: Invalid range');
      return;
    }

    if (isAbbrev(name, 'substitute', 1) || name === '&') {
      this.exSubstitute(r1, r2, arg, this.globalBusy > 0);
    } else if (isAbbrev(name, 'global', 1) || isAbbrev(name, 'vglobal', 1)) {
      this.exGlobal(has, has ? r1 : 0, has ? r2 : last, arg, name[0] === 'v');
    } else if (isAbbrev(name, 'delete', 1) || isAbbrev(name, 'yank', 1)) {
      const dm = /^\s*([a-zA-Z"_]?)\s*(\d*)\s*$/.exec(arg);
      if (!dm) {
        this.fail('E488: Trailing characters');
        return;
      }
      if (dm[2] !== '') {
        r1 = r2;
        r2 = Math.min(last, r1 + Math.max(1, Number(dm[2])) - 1);
      }
      const yank = name[0] === 'y';
      if (!yank && this.ro) {
        this.fail("E21: Cannot make changes, 'modifiable' is off");
        return;
      }
      const save = { ...this.cur };
      if (!yank) this.setpcmark(); // Vim's ex_operators()
      this.operate(yank ? 'y' : 'd', { row: r1, col: 0 }, { row: r2, col: 0 }, 'line', dm[1] || null);
      if (yank) this.cur = save;
    } else if (isAbbrev(name, 'normal', 4)) {
      this.exNormal(has, r1, r2, arg);
    } else if (isAbbrev(name, 'nohlsearch', 3)) {
      this.hl = false;
    } else if (name === '!') {
      this.fail(MISSING_FILTER);
    } else if (this.ro && !isAbbrev(name, 'undo', 99)) {
      if (/^(m|mo|mov|move|t|co|cop|copy|j|jo|joi|join|sor|sort|pu|put|u|un|und|undo|red|redo|[<>])$/.test(name)) {
        this.fail("E21: Cannot make changes, 'modifiable' is off");
      } else if (!this.globalBusy) this.exOut = s.trim();
    } else if (isAbbrev(name, 'move', 1) || name === 't' || isAbbrev(name, 'copy', 2)) {
      this.exMoveCopy(r1, r2, arg, name[0] === 'm');
    } else if (isAbbrev(name, 'join', 1)) {
      const spaces = !arg.startsWith('!');
      const cm = /(\d+)\s*$/.exec(arg);
      if (cm) {
        r1 = r2;
        r2 = r1 + Number(cm[1]) - 1;
      } else if (r1 === r2) r2 = r1 + 1;
      if (r2 > last) r2 = last;
      if (r2 > r1) {
        if (has) this.cur = { row: r1, col: 0 };
        this.joinLines(r1, r2 - r1 + 1, spaces);
        this.toLine(r1);
      } else if (has) {
        this.setCursor(r1, this.cur.col);
      }
    } else if (isAbbrev(name, 'sort', 3)) {
      this.exSort(has ? r1 : 0, has ? r2 : last, arg);
    } else if (name === '>' || name === '<') {
      // ":> 3" shifts three lines, starting at the last line of the range.
      const sm = /^([<>]*)\s*(\d*)\s*$/.exec(arg);
      if (!sm) {
        this.fail('E488: Trailing characters: ' + arg.trim());
        return;
      }
      const amount = 1 + sm[1].length;
      if (sm[2] !== '') {
        r1 = r2;
        r2 = Math.min(last, r1 + Math.max(1, Number(sm[2])) - 1);
      }
      const from = firstNonBlank(this.L[r1]);
      this.setpcmark();
      this.operate(name, { row: r1, col: from }, { row: r2, col: this.L[r2].length + from }, 'line', null, { amount });
      this.toLine(r2);
    } else if (isAbbrev(name, 'put', 2)) {
      const before = arg.startsWith('!');
      const regName = arg.replace(/^!/, '').trim() || null;
      const r = this.fetch(regName);
      if (!r) {
        this.fail(`E353: Nothing in register ${regName ?? '"'}`);
        return;
      }
      const block = r.text.replace(/\n$/, '').split('\n');
      if (this.tooLong(block.length, r.text.length + 1)) return;
      this.beginChange();
      const at = before ? r2 : r2 + 1;
      this.splice(at, 0, block);
      this.setChangeMarks({ row: at, col: 0 }, { row: at + block.length - 1, col: 0 });
      this.toLine(at + block.length - 1);
    } else if (isAbbrev(name, 'undo', 1)) {
      this.hold--;
      this.undo(1);
      this.hold++;
    } else if (isAbbrev(name, 'redo', 3)) {
      this.hold--;
      this.redo(1);
      this.hold++;
    } else if (!this.globalBusy) {
      this.exOut = s.trim();
    }
  }

  private splitDelimited(s: string, delim: string, from: number): [string, number] {
    let i = from;
    while (i < s.length && s[i] !== delim) i += s[i] === '\\' ? 2 : 1;
    return [s.slice(from, Math.min(i, s.length)), Math.min(i, s.length) + 1];
  }

  private expandReplacement(rep: string, m: RegExpExecArray): string {
    let out = '';
    let once: 'u' | 'l' | null = null;
    let sticky: 'U' | 'L' | null = null;
    const emit = (text: string) => {
      if (text === '') return;
      if (sticky) text = sticky === 'U' ? text.toUpperCase() : text.toLowerCase();
      if (once) {
        text = (once === 'u' ? text[0].toUpperCase() : text[0].toLowerCase()) + text.slice(1);
        once = null;
      }
      out += text;
    };
    for (let i = 0; i < rep.length; i++) {
      const ch = rep[i];
      if (ch === '&') emit(m[0]);
      else if (ch === '\r') out += '\n';
      else if (ch === '\\' && i + 1 < rep.length) {
        const n = rep[++i];
        if (n >= '0' && n <= '9') emit(n === '0' ? m[0] : (m[Number(n)] ?? ''));
        // \r breaks the line; \n inserts a NUL, as in Vim.
        else if (n === 'r') out += '\n';
        else if (n === 'n') out += '\0';
        else if (n === 't') out += '\t';
        else if (n === 'u' || n === 'l') once = n;
        else if (n === 'U' || n === 'L') sticky = n;
        else if (n === 'e' || n === 'E') {
          sticky = null;
          once = null;
        } else emit(n);
      } else emit(ch);
    }
    return out;
  }

  /** `~` in a replacement stands for the previous replacement (Vim's regtilde()). */
  private expandTilde(rep: string): string {
    let out = '';
    for (let i = 0; i < rep.length; i++) {
      if (rep[i] === '~') out += this.prevSub;
      else if (rep[i] === '\\' && i + 1 < rep.length) out += rep[i] + rep[++i];
      else out += rep[i];
    }
    this.prevSub = out;
    return out;
  }

  private exSubstitute(r1: number, r2: number, arg: string, quiet: boolean): void {
    if (this.ro) {
      this.fail("E21: Cannot make changes, 'modifiable' is off");
      return;
    }
    let pat: string;
    let rep: string;
    let flags: string;
    let chained: string | null = null;
    const delim = arg[0];
    if (delim === undefined || /[a-zA-Z0-9&\s]/.test(delim)) {
      // ":s", ":s g", ":&&" — repeat the last substitution.
      if (!this.lastSub) {
        this.fail('E35: No previous regular expression');
        return;
      }
      pat = this.lastSub.pat;
      rep = this.lastSub.rep;
      flags = arg.trim();
      if (flags.startsWith('&')) flags = this.lastSub.flags + flags.replace(/^&+/, '');
    } else {
      if (delim === '\\' || delim === '"' || delim === '|') {
        this.fail('E146: Regular expressions can\'t be delimited by letters');
        return;
      }
      let next: number;
      [pat, next] = this.splitDelimited(arg, delim, 1);
      this.addHistory('/', pat);
      [rep, next] = this.splitDelimited(arg, delim, next);
      flags = arg.slice(next).trim();
      const bar = flags.indexOf('|');
      if (bar >= 0) {
        chained = flags.slice(bar + 1);
        flags = flags.slice(0, bar).trim();
      }
      if (delim !== '/') {
        // An escaped custom delimiter is just that character.
        const esc = new RegExp('\\\\' + delim.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&'), 'g');
        if (!/[.*[\]^$~]/.test(delim)) pat = pat.replace(esc, delim);
        rep = rep.replace(esc, delim);
      } else {
        rep = rep.replace(/\\\//g, '/');
      }
      if (pat === '') {
        if (!this.lastSearch) {
          this.fail('E35: No previous regular expression');
          return;
        }
        pat = this.lastSearch.pat;
      }
    }
    // Flags may end in a count: that many lines, from the last line of the range.
    const fm = /^([&cegiInp#lr]*)\s*(\d*)\s*$/.exec(flags);
    if (!fm) {
      this.fail('E488: Trailing characters: ' + flags);
      return;
    }
    flags = fm[1];
    if (fm[2] !== '') {
      r1 = r2;
      r2 = Math.min(this.lastRow, r1 + Math.max(1, Number(fm[2])) - 1);
    }
    if (flags.includes('c')) {
      this.fail('The c flag (confirm each substitution) is not available here');
      return;
    }
    if (rep.startsWith('\\=')) {
      this.fail('\\= (an expression as replacement) is not available here');
      return;
    }
    if (this.refusePattern(pat)) return;
    this.lastSub = { pat, rep, flags };
    rep = this.expandTilde(rep);
    this.lastSearch = { pat, forward: true, off: this.lastSearch?.off ?? NO_OFFSET };
    this.hl = true;
    const global = flags.includes('g');
    const countOnly = flags.includes('n');
    const L = this.L;
    let subs = 0;
    let hitLines = 0;
    let lastHit = -1;
    let firstHit = -1;
    let rangeEnd = r2;

    if (patternSpansLines(pat)) {
      const re = compilePattern(pat, { ignoreCase: flags.includes('i'), multiline: true });
      // Every line, including the last one of the buffer, ends in a line break.
      const text = L.slice(r1, r2 + 1).join('\n') + '\n';
      let out = '';
      let pos = 0;
      let lastLineStart = -1;
      let lastOut = 0;
      let m: RegExpExecArray | null;
      re.lastIndex = 0;
      while ((m = re.exec(text))) {
        if (m.index >= text.length) break;
        const lineStart = text.lastIndexOf('\n', m.index - 1) + 1;
        if (global || lineStart !== lastLineStart) {
          subs++;
          lastLineStart = lineStart;
          out += text.slice(pos, m.index) + this.expandReplacement(rep, m);
          lastOut = out.length;
          pos = m.index + m[0].length;
          if (out.length > MAX_CHARS) {
            this.fail(E1240);
            return;
          }
        }
        if (m[0].length === 0) re.lastIndex++;
      }
      if (subs) this.setpcmark(); // the first match makes :s a jump
      if (subs && !countOnly) {
        const ateFinalBreak = pos >= text.length;
        out += text.slice(pos);
        if (!ateFinalBreak) {
          out = out.slice(0, -1);
        } else if (r2 < L.length - 1) {
          // The line break after the range was replaced: the next line joins in.
          out += L[r2 + 1];
          r2++;
        }
        const parts = out.split('\n');
        if (this.tooLong(parts.length - (r2 - r1 + 1), out.length - text.length)) return;
        if (!this.undoOpen) this.cur = { row: r1, col: 0 };
        this.beginChange();
        this.splice(r1, r2 - r1 + 1, parts);
        const head = out.slice(0, lastOut).split('\n');
        lastHit = r1 + head.length - 1;
        firstHit = r1;
        rangeEnd = r1 + parts.length - 1;
        hitLines = subs;
      }
    } else {
      const re = compilePattern(pat, { ignoreCase: flags.includes('i') });
      let row = r1;
      let end = r2;
      // The buffer's size as lines change, against Vim's E1240 (with this game's limits).
      let total = countOnly ? 0 : this.size();
      let tooLong = false;
      while (row <= end && !tooLong) {
        const line = L[row];
        re.lastIndex = 0;
        let out = '';
        let pos = 0;
        let hit = false;
        let m: RegExpExecArray | null;
        let from = 0;
        let prevEnd = -1;
        while (from <= line.length) {
          re.lastIndex = from;
          m = re.exec(line);
          if (!m) break;
          if (m[0].length === 0 && m.index === prevEnd) {
            // No empty match directly after the previous match.
            from = m.index + 1;
            if (from >= line.length) break;
            continue;
          }
          hit = true;
          subs++;
          out += line.slice(pos, m.index) + this.expandReplacement(rep, m);
          pos = m.index + m[0].length;
          prevEnd = pos;
          if (out.length > MAX_CHARS) break;
          if (m[0].length === 0) {
            if (m.index >= line.length) break;
            out += line[m.index];
            pos = m.index + 1;
          }
          from = pos;
          // Once the end of the line is consumed there is nothing left to match.
          if (!global || pos >= line.length) break;
        }
        if (hit) {
          hitLines++;
          if (firstHit < 0) {
            firstHit = row;
            this.setpcmark(); // the first match makes :s a jump
          }
          if (!countOnly) {
            const next = out + line.slice(pos);
            total += next.length - line.length;
            const parts = next.split('\n');
            if (total > MAX_CHARS || L.length + parts.length - 1 > MAX_LINES) {
              // Lines already changed stay changed; the rest is refused.
              this.fail(E1240);
              tooLong = true;
              break;
            }
            if (!this.undoOpen) this.cur = { row, col: 0 };
            this.beginChange();
            this.splice(row, 1, parts);
            row += parts.length - 1;
            end += parts.length - 1;
          }
          lastHit = row;
        }
        row++;
      }
      rangeEnd = end;
    }

    if (subs === 0) {
      if (!quiet && !flags.includes('e')) this.fail('E486: Pattern not found: ' + pat);
    } else if (countOnly) {
      this._message = `${subs} match${subs === 1 ? '' : 'es'} on ${hitLines} line${hitLines === 1 ? '' : 's'}`;
    } else {
      if (subs > 2) {
        this._message = `${subs} substitutions on ${hitLines} line${hitLines === 1 ? '' : 's'}`;
      }
      this.toLine(Math.min(lastHit, L.length - 1));
      this.setChangeMarks({ row: r1, col: 0 }, { row: Math.min(rangeEnd, L.length - 1), col: 0 }, { row: firstHit, col: 0 });
    }
    if (chained !== null && !this.bell) this.runEx(chained);
  }

  private exGlobal(has: boolean, r1: number, r2: number, arg: string, invert: boolean): void {
    if (this.globalBusy && has) {
      this.fail('E147: Cannot do :global recursive with a range');
      return;
    }
    if (arg.startsWith('!')) {
      invert = !invert;
      arg = arg.slice(1);
    }
    const delim = arg[0];
    if (delim === undefined || /[a-zA-Z0-9\s]/.test(delim)) {
      this.fail('E35: No previous regular expression');
      return;
    }
    let [pat, next] = this.splitDelimited(arg, delim, 1);
    this.addHistory('/', pat);
    // as in Vim, the command keeps its trailing blanks: `:g/x/norm I# ` types "# ", `:g/x/s/^/- ` puts "- "
    const cmd = arg.slice(next).replace(/^\s+/, '');
    if (pat === '') {
      if (!this.lastSearch) {
        this.fail('E35: No previous regular expression');
        return;
      }
      pat = this.lastSearch.pat;
    }
    if (this.refusePattern(pat)) return;
    this.lastSearch = { pat, forward: true, off: this.lastSearch?.off ?? NO_OFFSET };
    this.hl = true;
    const re = compilePattern(pat);
    const matches = (line: string): boolean => {
      re.lastIndex = 0;
      return re.test(line) !== invert;
    };
    const isPrint = cmd.trim() === '' || /^(p|pr|pri|prin|print|nu|num|numb|numbe|number|#)$/.test(cmd.trim());

    if (this.globalBusy) {
      // Nested without a range: acts as a second filter on the current line.
      if (matches(this.L[this.cur.row]) && !isPrint) this.runEx(cmd);
      return;
    }

    const rows: number[] = [];
    for (let r = r1; r <= r2; r++) if (matches(this.L[r])) rows.push(r);
    if (!rows.length) {
      this.fail('E486: Pattern not found: ' + pat);
      return;
    }
    this.setpcmark(); // once for the whole :global
    if (isPrint) {
      this.toLine(rows[rows.length - 1]);
      return;
    }

    // Marks follow their lines while the command adds, removes and moves lines.
    const marks = this.L.map(() => false);
    for (const r of rows) marks[r] = true;
    this.gmarks = marks;
    this.globalBusy++;
    const savedBell = this.bell;
    try {
      for (let guard = 0; guard < rows.length; guard++) {
        const row = this.gmarks.indexOf(true);
        if (row < 0) break;
        this.gmarks[row] = false;
        this.cur = { row, col: 0 };
        this.want = 0;
        this.bell = false;
        this.runEx(cmd);
      }
    } finally {
      this.globalBusy--;
      this.gmarks = null;
      this.bell = savedBell || this.roRefused;
    }
  }

  private exNormal(has: boolean, r1: number, r2: number, arg: string): void {
    const toks = decodeKeys(arg.replace(/^!/, '').replace(/^[ \t]+/, ''));
    if (!toks.length) {
      this.fail('E471: Argument required');
      return;
    }
    // A pending Insert-mode CTRL-O waits until :normal is done.
    const reedit = this.insRestart;
    this.insRestart = null;
    try {
      this.runNormal(has, r1, r2, toks);
    } finally {
      this.insRestart = reedit;
    }
  }

  private runNormal(has: boolean, r1: number, r2: number, toks: readonly string[]): void {
    const savedBell = this.bell;
    const once = () => {
      this.bell = false;
      this.replay(toks);
      // An unfinished command is abandoned as if <Esc> had been typed.
      this.keys = [];
      if (this._mode === 'insert') this.process('<Esc>');
      else if (this._mode === 'cmdline') this.leaveCmdline();
      if (has && this.vstart) this.exitVisual();
    };
    if (!has) {
      once();
    } else {
      for (let row = r1; row <= r2; row++) {
        // Vim walks plain line numbers; past the end it stays on the last line.
        this.cur = { row: Math.min(row, this.lastRow), col: 0 };
        this.want = 0;
        once();
      }
    }
    this.bell = savedBell || this.roRefused;
  }

  private exMoveCopy(r1: number, r2: number, arg: string, move: boolean): void {
    const a = this.parseAddress(arg.trim(), 0);
    if (typeof a === 'string' || a[0] === null || a[0] < -1 || a[0] > this.lastRow) {
      this.fail((typeof a === 'string' && a) || 'E14: Invalid address');
      return;
    }
    const dest = a[0];
    const n = r2 - r1 + 1;
    const L = this.L;
    if (!move) {
      const lines = L.slice(r1, r2 + 1);
      if (this.tooLong(n, lines.reduce((k, l) => k + l.length + 1, 0))) return;
      this.beginChange();
      this.splice(dest + 1, 0, lines);
      this.setChangeMarks({ row: dest + 1, col: 0 }, { row: dest + n, col: 0 });
      this.toLine(dest + n);
      return;
    }
    if (dest >= r1 && dest < r2) {
      this.fail('E134: Cannot move a range of lines into itself');
      return;
    }
    if (dest === r2 || dest === r1 - 1) {
      this.toLine(r2);
      return;
    }
    this.beginChange();
    const block = this.spliceRaw(r1, n, []);
    const at = dest > r2 ? dest - n : dest;
    this.spliceRaw(at + 1, 0, block);
    // Marks travel with the moved lines; the lines in between shift (Vim's do_move()).
    this.mapMarks((p) => {
      if (p.row >= r1 && p.row <= r2) return { row: p.row - r1 + at + 1, col: p.col };
      if (dest > r2 && p.row > r2 && p.row <= dest) return { row: p.row - n, col: p.col };
      if (dest < r1 && p.row > dest && p.row < r1) return { row: p.row + n, col: p.col };
      return p;
    });
    this.setChangeMarks({ row: at + 1, col: 0 }, { row: at + n, col: 0 }, { row: Math.min(r1, at + 1), col: 0 });
    this.toLine(at + n);
  }

  private exSort(r1: number, r2: number, arg: string): void {
    if (r1 >= r2) return;
    const reverse = arg.startsWith('!');
    const flags = new Set<string>();
    let pat: string | null = null;
    for (let p = reverse ? 1 : 0; p < arg.length; ) {
      const ch = arg[p];
      if (ch === ' ' || ch === '\t') p++;
      else if (ch === '"') break;
      else if ('inrul'.includes(ch)) {
        flags.add(ch);
        p++;
      } else if ('xbof'.includes(ch)) {
        this.fail(`:sort ${ch} is not available here`);
        return;
      } else if (!/[a-zA-Z]/.test(ch) && pat === null) {
        const [body, next] = this.splitDelimited(arg, ch, p + 1);
        pat = body || this.lastSearch?.pat || '';
        if (pat === '') {
          this.fail('E35: No previous regular expression');
          return;
        }
        if (this.refusePattern(pat)) return;
        p = next;
      } else {
        this.fail('E474: Invalid argument');
        return;
      }
    }
    const icase = flags.has('i');
    const re = pat === null ? null : compilePattern(pat);
    // With a pattern the key is what follows the match (the match itself with r);
    // lines without a match sort first, in their original order.
    const keyOf = (t: string): string => {
      let k = t;
      if (re) {
        re.lastIndex = 0;
        const m = re.exec(t);
        k = m ? (flags.has('r') ? m[0] : t.slice(m.index + m[0].length)) : '';
      }
      return icase ? k.toLowerCase() : k;
    };
    const numOf = (t: string): number | null => {
      const m = /-?\d+/.exec(t);
      return m ? Number(m[0]) : null;
    };
    const block = this.L.slice(r1, r2 + 1).map((text, idx) => ({ text, idx, key: keyOf(text) }));
    // Stable ascending sort; "!" then reverses the whole result, as Vim does.
    block.sort((a, b) => {
      let c: number;
      if (flags.has('n')) {
        const x = numOf(a.key);
        const y = numOf(b.key);
        c = x === y ? 0 : x === null ? -1 : y === null ? 1 : x - y;
      } else {
        c = a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
      }
      return c !== 0 ? c : a.idx - b.idx;
    });
    if (reverse) block.reverse();
    let out = block.map((b) => b.text);
    const same = (x: string, y: string) => (icase ? x.toLowerCase() === y.toLowerCase() : x === y);
    if (flags.has('u')) out = out.filter((t, i) => i === 0 || !same(t, out[i - 1]));
    this.beginChange();
    // Marks keep their line numbers; Vim's ex_sort() deletes those on the last
    // lines (one more than were removed) when u dropped duplicates.
    this.spliceRaw(r1, r2 - r1 + 1, out);
    const deleted = r2 - r1 + 1 - out.length;
    if (deleted > 0) this.adjustMarks(r2 - deleted, r2, null, -deleted);
    this.toLine(r1);
    this.setChangeMarks({ row: r1, col: 0 }, { row: r1 + out.length - 1, col: 0 });
  }

}
