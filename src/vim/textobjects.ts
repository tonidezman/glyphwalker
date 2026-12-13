import type { MotionType, Pos } from './types';
import {
  type Lines,
  cls,
  cmpPos,
  dec,
  decl,
  endWord,
  fwdWord,
  inc,
  incl,
  indentOf,
  isBlank,
  isBlankLine,
} from './motions';
import { nextOpener, unclosedAfter, unclosedBefore } from './brackets';

/** A text object: `start`..`end`, delimited like a motion of the given type. */
export interface TextObject {
  start: Pos;
  end: Pos;
  type: MotionType;
  /** Exempt from the "exclusive motion ending in column 0" adjustment. */
  noAdjust?: boolean;
}

function backInLine(lines: Lines, p: Pos, big: boolean): void {
  const sclass = cls(lines, p, big);
  for (;;) {
    if (p.col === 0) break;
    dec(lines, p);
    if (cls(lines, p, big) !== sclass) {
      incl(lines, p);
      break;
    }
  }
}

/**
 * iw / aw / iW / aW (port of Vim's current_word). With `extendFrom`, an
 * existing Visual selection ending at that position is grown by `count` more
 * objects instead of starting a fresh one.
 */
export function wordObject(
  lines: Lines,
  cursor: Pos,
  count: number,
  include: boolean,
  big: boolean,
  extendFrom?: Pos,
): TextObject | null {
  const p = { ...cursor };
  let start = { ...cursor };
  let inclusive = true;
  let includeWhite = false;

  if (!extendFrom) {
    backInLine(lines, p, big);
    start = { ...p };
    if ((cls(lines, p, big) === 0) === include) {
      if (!endWord(lines, p, 1, big, true, true)) return null;
    } else {
      fwdWord(lines, p, 1, big, true);
      if (p.col === 0) decl(lines, p);
      else p.col--;
      if (include) includeWhite = true;
    }
    count--;
  } else {
    start = { ...extendFrom };
  }

  while (count > 0) {
    inclusive = true;
    if (incl(lines, p) === -1) return null;
    if (include !== (cls(lines, p, big) === 0)) {
      // word (+ white for "aw"), or a run of white for "iw"
      if (!fwdWord(lines, p, 1, big, true) && count > 1) return null;
      if (p.col === 0) inclusive = false;
      else p.col--;
    } else if (!endWord(lines, p, 1, big, true, true)) {
      return null;
    }
    count--;
  }

  if (includeWhite && (cls(lines, p, big) !== 0 || (p.col === 0 && !inclusive))) {
    // No white space after the word: take the white space before it instead
    // (but never a line's indent).
    const q = { ...start };
    if (q.col > 0) {
      q.col--;
      backInLine(lines, q, big);
      if (cls(lines, q, big) === 0 && q.col > 0) start = q;
    }
  }
  return { start, end: p, type: inclusive ? 'in' : 'ex' };
}

function findNextQuote(line: string, col: number, quote: string, escape: boolean): number {
  for (; col < line.length; col++) {
    const c = line[col];
    if (escape && c === '\\' && col + 1 < line.length) col++;
    else if (c === quote) return col;
  }
  return -1;
}

function findPrevQuote(line: string, col: number, quote: string): number {
  while (col > 0) {
    col--;
    let n = 0;
    while (col - n > 0 && line[col - n - 1] === '\\') n++;
    if (n & 1) col -= n;
    else if (line[col] === quote) break;
  }
  return col;
}

/** i" a" i' a' i` a` (port of Vim's current_quote, non-Visual case). */
export function quoteObject(
  lines: Lines,
  cursor: Pos,
  quote: string,
  include: boolean,
  count = 1,
): TextObject | null {
  const line = lines[cursor.row];
  if (cursor.col >= line.length) return null;
  let colStart = cursor.col;
  let colEnd: number;

  if (line[colStart] === quote) {
    // On a quote: scan from the start of the line to learn whether it opens or closes.
    let first = 0;
    for (;;) {
      colStart = findNextQuote(line, first, quote, false);
      if (colStart < 0 || colStart > cursor.col) return null;
      colEnd = findNextQuote(line, colStart + 1, quote, true);
      if (colEnd < 0) return null;
      if (colStart <= cursor.col && cursor.col <= colEnd) break;
      first = colEnd + 1;
    }
  } else {
    colStart = findPrevQuote(line, colStart, quote);
    if (line[colStart] !== quote) {
      // No quote before the cursor: use the first quoted string after it.
      colStart = findNextQuote(line, colStart, quote, false);
      if (colStart < 0) return null;
    }
    colEnd = findNextQuote(line, colStart + 1, quote, true);
    if (colEnd < 0) return null;
  }

  if (include) {
    if (isBlank(line[colEnd + 1])) {
      while (isBlank(line[colEnd + 1])) colEnd++;
    } else {
      while (colStart > 0 && isBlank(line[colStart - 1])) colStart--;
    }
    return {
      start: { row: cursor.row, col: colStart },
      end: { row: cursor.row, col: colEnd + 1 },
      type: 'ex',
    };
  }
  if (count > 1) {
    // 2i" takes the quotes along, but no surrounding white space.
    return {
      start: { row: cursor.row, col: colStart },
      end: { row: cursor.row, col: colEnd + 1 },
      type: 'ex',
    };
  }
  return {
    start: { row: cursor.row, col: colStart + 1 },
    end: { row: cursor.row, col: colEnd },
    type: 'ex',
  };
}

/** i( a( i[ a[ i{ a{ i< a< (port of Vim's current_block, non-Visual case). */
export function blockObject(
  lines: Lines,
  cursor: Pos,
  count: number,
  include: boolean,
  open: string,
  close: string,
): TextObject | null {
  const p = { ...cursor };
  if (open === '{') {
    // Ignore the indent in front of a brace.
    while (p.col < indentOf(lines[p.row])) {
      if (inc(lines, p) !== 0) break;
    }
  }
  if (lines[p.row][p.col] === open) p.col++;

  // Like Vim, the opening bracket is found ignoring quotes, the closing one
  // skipping brackets in quotes.
  let start: Pos | null = null;
  let pos: Pos | null = p;
  if (unclosedBefore(lines, p, open, close, true)) {
    while (count-- > 0) {
      pos = unclosedBefore(lines, pos, open, close, true);
      if (!pos) return null;
      start = pos;
    }
  } else {
    // Not inside a block: use the next one after the cursor.
    while (count-- > 0) {
      pos = nextOpener(lines, pos, open, close);
      if (!pos) return null;
      start = pos;
    }
  }
  if (!start) return null;
  const end = unclosedAfter(lines, start, open, close);
  if (!end) return null;
  if (include) return { start, end, type: 'in' };

  const s = { ...start };
  incl(lines, s);
  const e = { ...end };
  let sol = e.col === 0;
  decl(lines, e);
  // A closing bracket alone on its line (after indent): stop at the line break.
  while (e.col < indentOf(lines[e.row]) || (lines[e.row].length > 0 && isBlankLine(lines[e.row]))) {
    sol = true;
    if (decl(lines, e) !== 0) break;
  }
  if (sol) {
    incl(lines, e);
    return { start: s, end: e, type: 'ex' };
  }
  if (cmpPos(s, e) <= 0) return { start: s, end: e, type: 'in' };
  // Nothing between the brackets: an empty object right after the opener.
  return { start: s, end: s, type: 'ex' };
}

/** ip / ap (port of Vim's current_par, non-Visual case). Always linewise. */
export function paragraphObject(
  lines: Lines,
  row: number,
  count: number,
  include: boolean,
): TextObject | null {
  const last = lines.length - 1;
  const white = (r: number) => isBlankLine(lines[r]);
  let startRow = row;
  const whiteInFront = white(startRow);
  while (startRow > 0) {
    if (whiteInFront) {
      if (!white(startRow - 1)) break;
    } else if (white(startRow - 1)) {
      break;
    }
    startRow--;
  }

  let endRow = startRow;
  while (endRow <= last && white(endRow)) endRow++;
  endRow--;

  let i = count;
  if (!include && whiteInFront) i--;
  while (i-- > 0) {
    if (endRow === last) return null;
    let doWhite = false;
    if (!include) doWhite = white(endRow + 1);
    if (include || !doWhite) {
      endRow++;
      while (endRow < last && !white(endRow + 1)) endRow++;
    }
    if (i === 0 && whiteInFront && include) break;
    if (include || doWhite) {
      while (endRow < last && white(endRow + 1)) endRow++;
    }
  }

  // "ap" without trailing blank lines takes the blank lines before instead.
  if (!whiteInFront && !white(endRow) && include) {
    while (startRow > 0 && white(startRow - 1)) startRow--;
  }
  return { start: { row: startRow, col: 0 }, end: { row: endRow, col: 0 }, type: 'line' };
}

/**
 * Grow a linewise Visual selection ending at `row` by `count` more paragraph
 * objects (port of the "extend" part of Vim's current_par). Returns the new
 * end row, or null at the end of the buffer.
 */
export function extendParagraph(lines: Lines, row: number, count: number, include: boolean): number | null {
  const last = lines.length - 1;
  const white = (r: number) => isBlankLine(lines[r]);
  let r = row;
  for (let i = 0; i < count; i++) {
    if (r === last) return null;
    let prevWhite: boolean | null = null;
    for (let t = 0; t < 2; t++) {
      r++;
      const w = white(r);
      if (prevWhite === w) {
        r--;
        break;
      }
      while (r < last && white(r + 1) === w) r++;
      if (!include || r === last) break;
      prevWhite = w;
    }
  }
  return r;
}

/** it / at: the count'th XML-style tag pair enclosing the cursor. */
export function tagObject(
  lines: Lines,
  cursor: Pos,
  count: number,
  include: boolean,
): TextObject | null {
  const text = lines.join('\n');
  const starts: number[] = [];
  let acc = 0;
  for (const l of lines) {
    starts.push(acc);
    acc += l.length + 1;
  }
  const toPos = (off: number): Pos => {
    let row = starts.length - 1;
    while (row > 0 && starts[row] > off) row--;
    return { row, col: off - starts[row] };
  };
  const cur = starts[cursor.row] + cursor.col;

  interface Tag {
    name: string;
    from: number;
    to: number;
  }
  const pairs: { open: Tag; close: Tag }[] = [];
  const stack: Tag[] = [];
  const re = /<(\/?)([A-Za-z][^\s>/]*)(?:"[^"]*"|'[^']*'|[^>"'])*?(\/?)>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m[3]) continue; // self-closing
    const tag = { name: m[2], from: m.index, to: m.index + m[0].length };
    if (!m[1]) {
      stack.push(tag);
      continue;
    }
    for (let k = stack.length - 1; k >= 0; k--) {
      if (stack[k].name === tag.name) {
        pairs.push({ open: stack[k], close: tag });
        stack.length = k;
        break;
      }
    }
  }
  const enclosing = pairs
    .filter((pr) => pr.open.from <= cur && cur < pr.close.to)
    .sort((a, b) => b.open.from - a.open.from);
  const pick = enclosing[count - 1];
  if (!pick) return null;
  // A tag block may legitimately start or end at a line break, so it is taken literally.
  if (include) return { start: toPos(pick.open.from), end: toPos(pick.close.to), type: 'ex', noAdjust: true };
  return { start: toPos(pick.open.to), end: toPos(pick.close.from), type: 'ex', noAdjust: true };
}
