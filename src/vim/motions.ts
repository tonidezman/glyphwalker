import type { Pos } from './types';

/**
 * Pure cursor-movement primitives. The word motions are direct ports of Vim's
 * fwd_word / bck_word / end_word / bckend_word, which walk a cursor that may
 * sit on the "NUL" one past the last character of a line (col === length).
 */

export type Lines = readonly string[];

const WORD_RE = /[\p{L}\p{N}_]/u;

export function isWordChar(ch: string | undefined): boolean {
  return ch !== undefined && WORD_RE.test(ch);
}

export function isBlank(ch: string | undefined): boolean {
  return ch === ' ' || ch === '\t';
}

export function isBlankLine(line: string): boolean {
  return /^[ \t]*$/.test(line);
}

export function firstNonBlank(line: string): number {
  const m = /^[ \t]*/.exec(line)![0].length;
  return m >= line.length ? Math.max(0, line.length - 1) : m;
}

/** Number of leading blanks. */
export function indentOf(line: string): number {
  return /^[ \t]*/.exec(line)![0].length;
}

const TABSTOP = 8;

/** Screen column of the character at `col` (a tab counts up to its last cell). */
export function vcolOf(line: string, col: number): number {
  let v = 0;
  for (let i = 0; i < line.length; i++) {
    const w = line[i] === '\t' ? TABSTOP - (v % TABSTOP) : 1;
    if (i >= col) return line[i] === '\t' ? v + w - 1 : v;
    v += w;
  }
  return v;
}

/** Index of the character covering screen column `vcol` (line length if past the end). */
export function colAtVcol(line: string, vcol: number): number {
  let v = 0;
  for (let i = 0; i < line.length; i++) {
    v += line[i] === '\t' ? TABSTOP - (v % TABSTOP) : 1;
    if (vcol < v) return i;
  }
  return line.length;
}

export function cmpPos(a: Pos, b: Pos): number {
  return a.row !== b.row ? a.row - b.row : a.col - b.col;
}

/** Character class under the cursor: 0 blank / end of line, 1 punctuation, 2 word. */
export function cls(lines: Lines, p: Pos, big: boolean): number {
  const ch = lines[p.row][p.col];
  if (ch === undefined || ch === ' ' || ch === '\t') return 0;
  if (big) return 1;
  return WORD_RE.test(ch) ? 2 : 1;
}

/** Step forward. 0 = moved, 2 = moved onto the NUL, 1 = moved to next line, -1 = end of buffer. */
export function inc(lines: Lines, p: Pos): number {
  const len = lines[p.row].length;
  if (p.col < len) {
    p.col++;
    return p.col < len ? 0 : 2;
  }
  if (p.row < lines.length - 1) {
    p.row++;
    p.col = 0;
    return 1;
  }
  return -1;
}

/** Step backward. 0 = moved, 1 = moved to the NUL of the previous line, -1 = start of buffer. */
export function dec(lines: Lines, p: Pos): number {
  if (p.col > 0) {
    p.col--;
    return 0;
  }
  if (p.row > 0) {
    p.row--;
    p.col = lines[p.row].length;
    return 1;
  }
  return -1;
}

/** Like inc(), but skips over the NUL at the end of a line. */
export function incl(lines: Lines, p: Pos): number {
  let r = inc(lines, p);
  if (r >= 1 && p.col) r = inc(lines, p);
  return r;
}

/** Like dec(), but skips over the NUL at the end of a line. */
export function decl(lines: Lines, p: Pos): number {
  let r = dec(lines, p);
  if (r === 1 && p.col) r = dec(lines, p);
  return r;
}

export function skipChars(lines: Lines, p: Pos, cclass: number, big: boolean, forward: boolean): boolean {
  while (cls(lines, p, big) === cclass) {
    if ((forward ? inc(lines, p) : dec(lines, p)) === -1) return true;
  }
  return false;
}

/** `w` / `W`. `eol`: stop at the end of the line (operator pending). Returns false on failure. */
export function fwdWord(lines: Lines, p: Pos, count: number, big: boolean, eol: boolean): boolean {
  while (--count >= 0) {
    const sclass = cls(lines, p, big);
    const lastLine = p.row === lines.length - 1;
    let i = inc(lines, p);
    if (i === -1 || (i >= 1 && lastLine)) return false;
    if (i >= 1 && eol && count === 0) return true;

    if (sclass !== 0) {
      while (cls(lines, p, big) === sclass) {
        i = inc(lines, p);
        if (i === -1 || (i >= 1 && eol && count === 0)) return true;
      }
    }
    while (cls(lines, p, big) === 0) {
      if (p.col === 0 && lines[p.row].length === 0) break; // an empty line is a word
      i = inc(lines, p);
      if (i === -1 || (i >= 1 && lastLine)) return true;
      // Verified against Vim: trailing blanks do not carry an operator past the line end.
      if (i >= 1 && eol && count === 0) return true;
    }
  }
  return true;
}

/** `b` / `B`. */
export function bckWord(lines: Lines, p: Pos, count: number, big: boolean, stop: boolean): boolean {
  while (--count >= 0) {
    const sclass = cls(lines, p, big);
    if (dec(lines, p) === -1) return false;
    let finished = false;
    if (!stop || sclass === cls(lines, p, big) || sclass === 0) {
      while (cls(lines, p, big) === 0) {
        if (p.col === 0 && lines[p.row].length === 0) {
          finished = true;
          break;
        }
        if (dec(lines, p) === -1) return true;
      }
      if (!finished && skipChars(lines, p, cls(lines, p, big), big, false)) return true;
    }
    if (!finished) inc(lines, p);
    stop = false;
  }
  return true;
}

/** `e` / `E`. `stop`: stay put when already at the end of a word (used by `cw`, `iw`). */
export function endWord(
  lines: Lines,
  p: Pos,
  count: number,
  big: boolean,
  stop: boolean,
  empty: boolean,
): boolean {
  while (--count >= 0) {
    const sclass = cls(lines, p, big);
    if (inc(lines, p) === -1) return false;
    let finished = false;
    if (cls(lines, p, big) === sclass && sclass !== 0) {
      if (skipChars(lines, p, sclass, big, true)) return false;
    } else if (!stop || sclass === 0) {
      while (cls(lines, p, big) === 0) {
        if (empty && p.col === 0 && lines[p.row].length === 0) {
          finished = true;
          break;
        }
        if (inc(lines, p) === -1) return false;
      }
      if (!finished && skipChars(lines, p, cls(lines, p, big), big, true)) return false;
    }
    if (!finished) dec(lines, p);
    stop = false;
  }
  return true;
}

/** `ge` / `gE`. */
export function bckEndWord(lines: Lines, p: Pos, count: number, big: boolean): boolean {
  while (--count >= 0) {
    const sclass = cls(lines, p, big);
    if (dec(lines, p) === -1) return false;
    if (sclass !== 0) {
      while (cls(lines, p, big) === sclass) {
        if (dec(lines, p) === -1) return true;
      }
    }
    while (cls(lines, p, big) === 0) {
      if (p.col === 0 && lines[p.row].length === 0) break;
      if (dec(lines, p) === -1) return true;
    }
  }
  return true;
}

/**
 * `{` / `}`: the row of the count'th paragraph boundary (an empty line) in
 * direction `dir`, or the first/last row when the buffer ends first.
 * Returns null when the count cannot be satisfied.
 */
export function findPar(lines: Lines, row: number, dir: 1 | -1, count: number): number | null {
  let curr = row;
  while (count-- > 0) {
    let didSkip = false;
    for (let first = true; ; first = false) {
      if (lines[curr] !== '') didSkip = true;
      if (!first && didSkip && lines[curr] === '') break;
      curr += dir;
      if (curr < 0 || curr >= lines.length) {
        if (count) return null;
        curr -= dir;
        break;
      }
    }
  }
  return curr;
}

/**
 * f / F / t / T. `repeat` marks a `;` / `,` repeat, where a till-search must
 * not get stuck on the character right next to the cursor.
 */
export function findChar(
  line: string,
  col: number,
  ch: string,
  count: number,
  forward: boolean,
  till: boolean,
  repeat: boolean,
): number {
  const dir = forward ? 1 : -1;
  let stop = !(repeat && till && count === 1);
  let c = col;
  while (count-- > 0) {
    for (;;) {
      c += dir;
      if (c < 0 || c >= line.length) return -1;
      if (line[c] === ch && stop) break;
      stop = true;
    }
  }
  return till ? c - dir : c;
}
