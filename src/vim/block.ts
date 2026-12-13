import type { Pos } from './types';
import { colAtVcol } from './motions';

/**
 * Blockwise Visual mode (CTRL-V) as pure functions over lines, ported from
 * Vim's ops.c: block_prep(), op_delete(), op_yank(), block_insert(),
 * op_replace(), shift_block(), op_tilde() and the MBLOCK part of do_put().
 * Columns are screen columns ("vcols"); a tab counts up to the next tabstop.
 */

const TABSTOP = 8;

/** A rectangle: rows top..bottom, screen columns start..end (inclusive). */
export interface Block {
  top: number;
  bottom: number;
  start: number;
  end: number;
  /** Selected with `$`: every line to its own end. */
  toEol: boolean;
}

/** What block_prep() is preparing for: it changes how partly covered tabs and short lines count. */
export type BlockOp = 'delete' | 'yank' | 'insert' | 'append' | 'replace' | 'lshift' | 'other';

/** One line's part of a block (Vim's struct block_def). */
export interface BlockLine {
  /** Index of the first character in the block, and how many characters it covers. */
  textcol: number;
  textlen: number;
  /** Spaces standing in for a character only partly inside the block, at either edge. */
  startspaces: number;
  endspaces: number;
  /** The line ends before the block does (or before it starts). */
  isShort: boolean;
  startVcol: number;
  endVcol: number;
  /** Whitespace (in screen columns, and in characters) right before the block. */
  preWhitesp: number;
  preWhitespC: number;
  startCharVcols: number;
  endCharVcols: number;
}

function cellWidth(ch: string, vcol: number): number {
  return ch === '\t' ? TABSTOP - (vcol % TABSTOP) : 1;
}

/** Screen columns [first, last] of the character at `col`; the line end counts as one cell. */
export function cellsOf(line: string, col: number): [number, number] {
  let v = 0;
  for (let i = 0; i < line.length; i++) {
    const w = cellWidth(line[i], v);
    if (i === col) return [v, v + w - 1];
    v += w;
  }
  return [v, v];
}

/** Width of a line in screen columns. */
export function widthOf(line: string): number {
  return cellsOf(line, line.length)[0];
}

/** The block spanned by the Visual start and the cursor (do_pending_operator()). */
export function blockOf(lines: readonly string[], a: Pos, b: Pos, toEol: boolean): Block {
  const [as, ae] = cellsOf(lines[a.row], a.col);
  const [bs, be] = cellsOf(lines[b.row], b.col);
  const top = Math.min(a.row, b.row);
  const bottom = Math.max(a.row, b.row);
  let end = Math.max(ae, be);
  if (toEol) {
    end = 0;
    for (let r = top; r <= bottom; r++) end = Math.max(end, widthOf(lines[r]));
  }
  return { top, bottom, start: Math.min(as, bs), end, toEol };
}

/** The block's upper-left and lower-right corners as character positions. */
export function blockCorners(lines: readonly string[], b: Block): [Pos, Pos] {
  const left = { row: b.top, col: colAtVcol(lines[b.top], b.start) };
  const right = { row: b.bottom, col: colAtVcol(lines[b.bottom], b.end) };
  return [left, right];
}

/** Port of block_prep(): how the block falls on one line. */
export function blockPrep(line: string, b: Block, isDel: boolean, op: BlockOp): BlockLine {
  const bd: BlockLine = {
    textcol: 0,
    textlen: 0,
    startspaces: 0,
    endspaces: 0,
    isShort: false,
    startVcol: 0,
    endVcol: 0,
    preWhitesp: 0,
    preWhitespC: 0,
    startCharVcols: 0,
    endCharVcols: 0,
  };
  let p = 0;
  let vcol = 0;
  let incr = 0;
  let prevPstart = 0;
  while (vcol < b.start && p < line.length) {
    incr = cellWidth(line[p], vcol);
    vcol += incr;
    if (line[p] === ' ' || line[p] === '\t') {
      bd.preWhitesp += incr;
      bd.preWhitespC++;
    } else {
      bd.preWhitesp = 0;
      bd.preWhitespC = 0;
    }
    prevPstart = p;
    p++;
  }
  bd.startVcol = vcol;
  let pstart = p;
  bd.startCharVcols = incr;
  if (bd.startVcol < b.start) {
    bd.endVcol = bd.startVcol;
    bd.isShort = true;
    if (!isDel || op === 'append') bd.endspaces = b.end - b.start + 1;
  } else {
    // A character only partly inside the block is converted to spaces.
    bd.startspaces = bd.startVcol - b.start;
    if (isDel && bd.startspaces) bd.startspaces = bd.startCharVcols - bd.startspaces;
    let pend = pstart;
    bd.endVcol = bd.startVcol;
    if (bd.endVcol > b.end) {
      // The whole block is inside one character.
      if (op === 'insert') bd.endspaces = bd.startCharVcols - bd.startspaces;
      else if (op === 'append') {
        bd.startspaces += b.end - b.start + 1;
        bd.endspaces = bd.startCharVcols - bd.startspaces;
      } else {
        bd.startspaces = b.end - b.start + 1;
        if (isDel && op !== 'lshift') {
          bd.startspaces = bd.startCharVcols - (bd.startVcol - b.start);
          bd.endspaces = bd.endVcol - b.end - 1;
        }
      }
    } else {
      let v = bd.endVcol;
      let prevPend = pend;
      while (v <= b.end && pend < line.length) {
        prevPend = pend;
        incr = cellWidth(line[pend], v);
        v += incr;
        pend++;
      }
      bd.endVcol = v;
      if (bd.endVcol <= b.end && (!isDel || op === 'append' || op === 'replace')) {
        bd.isShort = true;
        bd.endspaces = op === 'append' ? b.end - bd.endVcol + 1 : 0;
      } else if (bd.endVcol > b.end) {
        bd.endspaces = bd.endVcol - b.end - 1;
        if (!isDel && bd.endspaces) {
          bd.endspaces = incr - bd.endspaces;
          if (pend !== pstart) pend = prevPend;
        }
      }
    }
    bd.endCharVcols = incr;
    if (isDel && bd.startspaces) pstart = prevPstart;
    bd.textlen = pend - pstart;
  }
  bd.textcol = pstart;
  return bd;
}

/** Characters of each row touched by the block, as [start, end) ranges (for drawing). */
export function blockRanges(lines: readonly string[], b: Block): { row: number; start: number; end: number }[] {
  const out: { row: number; start: number; end: number }[] = [];
  for (let r = b.top; r <= b.bottom; r++) {
    const line = lines[r];
    let v = 0;
    let start = -1;
    let end = -1;
    for (let i = 0; i < line.length; i++) {
      const w = cellWidth(line[i], v);
      if (v + w - 1 >= b.start && (b.toEol || v <= b.end)) {
        if (start < 0) start = i;
        end = i + 1;
      }
      v += w;
    }
    // A row that ends before the block gets an empty range at its end.
    if (start < 0) start = end = line.length;
    out.push({ row: r, start, end });
  }
  return out;
}

/** The text a block yank stores: one string per row, padded where tabs are split. */
export function yankBlock(lines: readonly string[], b: Block): string[] {
  const out: string[] = [];
  for (let r = b.top; r <= b.bottom; r++) {
    const bd = blockPrep(lines[r], b, false, 'yank');
    out.push(' '.repeat(bd.startspaces) + lines[r].substr(bd.textcol, bd.textlen) + ' '.repeat(bd.endspaces));
  }
  return out;
}

/** Width of a yanked block minus one (Vim's y_width). */
export function yankWidth(b: Block): number {
  const w = b.end - b.start;
  return b.toEol && w > 0 ? w - 1 : w;
}

/** Delete the block; returns the new rows and where the cursor goes on the top row (or null). */
export function deleteBlock(lines: readonly string[], b: Block): { rows: string[]; col: number | null } {
  const rows: string[] = [];
  let col: number | null = null;
  for (let r = b.top; r <= b.bottom; r++) {
    const line = lines[r];
    const bd = blockPrep(line, b, true, 'delete');
    if (bd.textlen === 0) {
      rows.push(line);
      continue;
    }
    if (r === b.top) col = bd.textcol + bd.startspaces;
    rows.push(line.slice(0, bd.textcol) + ' '.repeat(bd.startspaces + bd.endspaces) + line.slice(bd.textcol + bd.textlen));
  }
  return { rows, col };
}

/** `r{char}` over the block: only characters that exist are replaced. */
export function replaceBlock(lines: readonly string[], b: Block, ch: string): string[] {
  const rows: string[] = [];
  for (let r = b.top; r <= b.bottom; r++) {
    const line = lines[r];
    const bd = blockPrep(line, b, true, 'replace');
    if (bd.textlen === 0) {
      rows.push(line);
      continue;
    }
    let numc = b.end - b.start + 1;
    if (bd.isShort) numc -= b.end - bd.endVcol + 1;
    let out = line.slice(0, bd.textcol) + ' '.repeat(bd.startspaces) + ch.repeat(Math.max(0, numc));
    if (!bd.isShort) out += ' '.repeat(bd.endspaces) + line.slice(bd.textcol + bd.textlen);
    rows.push(out);
  }
  return rows;
}

/** ~ u U g? over the block. */
export function mapBlock(lines: readonly string[], b: Block, fn: (s: string) => string): string[] {
  const rows: string[] = [];
  for (let r = b.top; r <= b.bottom; r++) {
    const line = lines[r];
    const bd = blockPrep(line, b, false, 'other');
    const end = bd.textcol + bd.textlen;
    rows.push(line.slice(0, bd.textcol) + fn(line.slice(bd.textcol, end)) + line.slice(end));
  }
  return rows;
}

/** > and < on a block: `cols` screen columns of spaces are added or taken at the block's left edge. */
export function shiftBlock(lines: readonly string[], b: Block, cols: number): string[] {
  const rows: string[] = [];
  for (let r = b.top; r <= b.bottom; r++) {
    const line = lines[r];
    const bd = blockPrep(line, b, true, cols < 0 ? 'lshift' : 'other');
    if (bd.isShort) {
      rows.push(line);
      continue;
    }
    // Skip to the first non-blank at or after the block's left edge.
    let i = bd.textcol + (bd.startspaces ? 1 : 0);
    let v = bd.startVcol;
    while (i < line.length && (line[i] === ' ' || line[i] === '\t')) v += cellWidth(line[i++], v);
    if (cols > 0) {
      // The blanks around the block's edge are rewritten as one run of spaces.
      const from = bd.textcol - bd.preWhitespC + (bd.startspaces ? 1 : 0);
      const wsStart = bd.startVcol - bd.preWhitesp;
      rows.push(line.slice(0, Math.max(0, from)) + ' '.repeat(v - wsStart + cols) + line.slice(i));
    } else {
      const amount = Math.min(v - b.start, -cols);
      const dest = v - amount;
      // Copy what lies before the destination column, then fill with spaces.
      let j = 0;
      let w = 0;
      while (j < line.length && w + cellWidth(line[j], w) <= dest) w += cellWidth(line[j++], w);
      rows.push(line.slice(0, j) + ' '.repeat(dest - w) + line.slice(i));
    }
  }
  return rows;
}

/**
 * Text typed by I or A on the block's first line, copied to the other rows
 * (block_insert()). `append`: after the block, padding short rows with spaces
 * unless the block was selected with `$`. Rows the typing joined away are
 * skipped, so `rows` may be shorter than the block.
 */
export function insertIntoBlock(
  lines: readonly string[],
  b: Block,
  text: string,
  append: boolean,
): { rows: string[]; end: Pos | null } {
  const rows: string[] = [];
  let end: Pos | null = null;
  for (let r = b.top + 1; r <= Math.min(b.bottom, lines.length - 1); r++) {
    const line = lines[r];
    const bd = blockPrep(line, b, true, append ? 'append' : 'insert');
    if (bd.isShort && !append) {
      rows.push(line);
      continue;
    }
    let spaces = 0;
    let offset: number;
    let splitTab = false;
    if (!append) {
      spaces = bd.startspaces;
      offset = bd.textcol;
      splitTab = spaces !== 0;
    } else if (!bd.isShort) {
      spaces = bd.endspaces ? bd.endCharVcols - bd.endspaces : 0;
      offset = bd.textcol + bd.textlen - (spaces !== 0 ? 1 : 0);
      splitTab = spaces !== 0;
    } else {
      if (!b.toEol) spaces = b.end - bd.endVcol + 1;
      offset = bd.textcol + bd.textlen;
    }
    let rest = line.slice(offset);
    let post = '';
    if (splitTab && rest[0] === '\t') {
      // A tab cut by the block's edge becomes spaces on both sides of the text.
      post = ' '.repeat(append ? bd.endCharVcols - spaces : bd.startCharVcols - spaces);
      rest = rest.slice(1);
    }
    rows.push(line.slice(0, offset) + ' '.repeat(Math.max(0, spaces)) + text + post + rest);
    end = { row: r, col: offset + Math.max(0, spaces) + text.length };
  }
  return { rows, end };
}

/** Charwise-insert `text` at the block's left column on every row that reaches it (put over a block). */
export function putOnEachRow(lines: readonly string[], b: Block, col: number, text: string): string[] {
  const rows: string[] = [];
  for (let r = b.top; r <= b.bottom; r++) {
    const line = lines[r];
    const at = r === b.top ? col : colAtVcol(line, cellsOf(lines[b.top], col)[0]);
    rows.push(at > line.length ? line : line.slice(0, at) + text + line.slice(at));
  }
  return rows;
}

export interface BlockPut {
  /** New text for rows row.. (rows past the buffer end are new lines). */
  rows: string[];
  /** Cursor column on the first row, and the end of the put text on the last row ('] mark). */
  col: number;
  endCol: number;
}

/**
 * Put a block register at screen column `vcol` of `row`, `count` times side
 * by side (the MBLOCK part of do_put()).
 */
export function putBlock(
  lines: readonly string[],
  row: number,
  vcol: number,
  block: readonly string[],
  width: number,
  count: number,
): BlockPut {
  const rows: string[] = [];
  let col = 0;
  let endCol = 0;
  for (let i = 0; i < block.length; i++) {
    const old = row + i < lines.length ? lines[row + i] : '';
    let p = 0;
    let v = 0;
    let incr = 0;
    while (v < vcol && p < old.length) {
      incr = cellWidth(old[p], v);
      v += incr;
      p++;
    }
    let textcol = p;
    const shortline = v < vcol || (v === vcol && p >= old.length);
    let startspaces = 0;
    let endspaces = 0;
    let delcount = 0;
    if (v < vcol) startspaces = vcol - v;
    else if (v > vcol) {
      // Only a tab can be split around the block; other characters move right.
      endspaces = v - vcol;
      startspaces = incr - endspaces;
      textcol--;
      delcount = 1;
      if (old[textcol] !== '\t') {
        delcount = 0;
        endspaces = 0;
      }
    }
    const yank = block[i];
    let spaces = width + 1;
    for (const ch of yank) spaces -= cellWidth(ch, 0);
    spaces = Math.max(0, spaces);
    let ins = ' '.repeat(startspaces);
    for (let j = 0; j < count; j++) {
      ins += yank;
      if ((j < count - 1 || !shortline) && spaces > 0) ins += ' '.repeat(spaces);
    }
    ins += ' '.repeat(endspaces);
    rows.push(old.slice(0, textcol) + ins + old.slice(textcol + delcount));
    if (i === 0) col = textcol + startspaces;
    endCol = textcol + ins.length - 1;
  }
  return { rows, col, endCol };
}
