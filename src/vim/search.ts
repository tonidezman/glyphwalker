import type { Pos } from './types';
import { cmpPos, decl, incl } from './motions';
import { compilePattern } from './pattern';

/**
 * Search helpers that follow Vim's searchit() / do_search(): match lists,
 * search offsets (`/pat/e+1`, `/pat/s-2`, `/pat/+3`), `;` chains, and the
 * match finder behind gn / gN (current_search()).
 */

/** `{line: true}`: N lines down, column 0, linewise. `end`: from the last character (inclusive). */
export interface SearchOffset {
  line: boolean;
  end: boolean;
  off: number;
}

export const NO_OFFSET: SearchOffset = { line: false, end: false, off: 0 };

/** One match on a single line: columns [col, end). */
export interface Match {
  row: number;
  col: number;
  end: number;
}

export interface ParsedSearch {
  pat: string;
  offset: SearchOffset;
  /** The text after `;`: another search to run from where this one lands. */
  chain: string | null;
}

/** Index of the closing `]` of a collection opened at text[i], or -1. */
function collectionEnd(text: string, i: number): number {
  let j = i + 1;
  if (text[j] === '^') j++;
  if (text[j] === ']') j++;
  for (; j < text.length; j++) {
    if (text[j] === '\\') j++;
    else if (text[j] === ']') return j;
  }
  return -1;
}

/** Split the text typed after `/` or `?` into pattern, offset and `;` chain. */
export function parseSearch(text: string, delim: string): ParsedSearch {
  let i = 0;
  while (i < text.length && text[i] !== delim) {
    if (text[i] === '\\') i += 2;
    else if (text[i] === '[') {
      const close = collectionEnd(text, i);
      i = close < 0 ? i + 1 : close + 1;
    } else i++;
  }
  const pat = text.slice(0, i);
  if (i >= text.length) return { pat, offset: { ...NO_OFFSET }, chain: null };
  let p = i + 1;
  const offset: SearchOffset = { ...NO_OFFSET };
  const isDigit = (ch: string | undefined) => ch !== undefined && ch >= '0' && ch <= '9';
  if (text[p] === '+' || text[p] === '-' || isDigit(text[p])) offset.line = true;
  else if (text[p] === 'e' || text[p] === 's' || text[p] === 'b') {
    offset.end = text[p] === 'e';
    p++;
  }
  if (isDigit(text[p]) || text[p] === '+' || text[p] === '-') {
    if (isDigit(text[p]) || isDigit(text[p + 1])) offset.off = parseInt(text.slice(p), 10);
    else offset.off = text[p] === '-' ? -1 : 1;
    p++;
    while (isDigit(text[p])) p++;
  }
  return { pat, offset, chain: text[p] === ';' ? text.slice(p + 1) : null };
}

/** Every match of `pat`, line by line, as Vim finds them (non-overlapping, left to right). */
export function findMatches(lines: readonly string[], pat: string): Match[] {
  const re = compilePattern(pat);
  const out: Match[] = [];
  lines.forEach((line, row) => {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(line))) {
      out.push({ row, col: m.index, end: m.index + m[0].length });
      if (m[0].length === 0) re.lastIndex++;
      if (re.lastIndex > line.length) break;
    }
  });
  return out;
}

/** Where the cursor lands for a match start: a match on the line break counts as the last character. */
export function startPos(lines: readonly string[], m: Match): Pos {
  return { row: m.row, col: Math.min(m.col, Math.max(0, lines[m.row].length - 1)) };
}

/** The last character of a match (Vim's SEARCH_END position). */
export function endPos(m: Match): Pos {
  return { row: m.row, col: Math.max(0, m.end - 1) };
}

/**
 * Vim's searchit(): the count'th match strictly after (or before) `from`.
 * With `byEnd`, matches are compared and returned by their last character.
 */
export function pickMatch(
  lines: readonly string[],
  matches: readonly Match[],
  from: Pos,
  forward: boolean,
  count: number,
  byEnd: boolean,
  wrap = true,
): Match | null {
  if (!matches.length) return null;
  const key = (m: Match): Pos => (byEnd ? { row: m.row, col: m.end - 1 } : startPos(lines, m));
  let at = from;
  let found: Match | undefined;
  // Each count searches on from the previous match, so two matches reported
  // at the same place (a match and the line break after it) count once.
  for (let k = 0; k < count; k++) {
    found = undefined;
    if (forward) found = matches.find((m) => cmpPos(key(m), at) > 0);
    else for (let i = matches.length - 1; i >= 0 && !found; i--) if (cmpPos(key(matches[i]), at) < 0) found = matches[i];
    if (!found) {
      if (!wrap) return null;
      found = forward ? matches[0] : matches[matches.length - 1];
    }
    at = key(found);
  }
  return found ?? null;
}

/** Step a position `n` characters forward (n > 0) or back, crossing lines like incl() / decl(). */
function stepChars(lines: readonly string[], p: Pos, n: number): Pos {
  const q = { ...p };
  for (let i = 0; i < Math.abs(n); i++) {
    if ((n > 0 ? incl(lines, q) : decl(lines, q)) === -1) break;
  }
  return q;
}

/**
 * One `/` or `?` search with an offset, as in do_search(): returns where the
 * cursor goes, or null when the pattern is not found.
 */
export function searchWithOffset(
  lines: readonly string[],
  matches: readonly Match[],
  from: Pos,
  forward: boolean,
  count: number,
  offset: SearchOffset,
): Pos | null {
  let start = from;
  if (!offset.line && offset.off) {
    // Start from the offset's origin so "?pat?e+2" or "/pat/s-2" cannot get stuck.
    const q = { ...from };
    let left = Math.abs(offset.off);
    for (; left > 0; left--) {
      if ((offset.off > 0 ? decl(lines, q) : incl(lines, q)) === -1) break;
    }
    if (left > 0) start = offset.off > 0 ? { row: -1, col: 0 } : { row: lines.length, col: 0 };
    else start = q;
  }
  const m = pickMatch(lines, matches, start, forward, count, offset.end);
  if (!m) return null;
  if (offset.line) return { row: Math.max(0, Math.min(lines.length - 1, m.row + offset.off)), col: 0 };
  const at = offset.end ? endPos(m) : startPos(lines, m);
  return offset.off ? stepChars(lines, at, offset.off) : at;
}

/**
 * The match gn / gN selects (port of current_search()). `anchor` is the
 * Visual start when Visual mode is active. Returns the new Visual start and
 * cursor, or null when there is no match.
 */
export function gnSelect(
  lines: readonly string[],
  matches: readonly Match[],
  cursor: Pos,
  anchor: Pos | null,
  forward: boolean,
  count: number,
): { start: Pos; cursor: Pos } | null {
  if (!matches.length) return null;
  const zeroWidth = matches[0].end === matches[0].col;
  const skipFirstBackward = forward && anchor !== null && cmpPos(cursor, anchor) < 0;
  let pos = { ...cursor };
  if (anchor) {
    if (forward) incl(lines, pos);
    else decl(lines, pos);
  }
  let found: Match | null = null;
  let foundByEnd = false;
  for (let i = 0; i < 2; i++) {
    let dirForward: boolean;
    if (forward) {
      if (i === 0 && skipFirstBackward) continue;
      dirForward = i === 1;
    } else dirForward = i === 0;
    const byEnd = !dirForward && !zeroWidth;
    const m = pickMatch(lines, matches, pos, dirForward, i ? count : 1, byEnd, i !== 0);
    if (!m) {
      if (i === 1) return null;
      pos = forward ? { row: -1, col: 0 } : { row: lines.length - 1, col: lines[lines.length - 1].length };
      continue;
    }
    found = m;
    foundByEnd = byEnd;
    pos = byEnd ? endPos(m) : { row: m.row, col: m.col };
  }
  if (!found) return null;
  // searchit() hands back the match's two ends; which one is "pos" depends on the direction.
  const matchStart = { row: found.row, col: found.col };
  const matchEnd = { row: found.row, col: found.end }; // exclusive
  const startSel = foundByEnd ? endPos(found) : matchStart;
  const endSel = foundByEnd ? matchStart : matchEnd;
  const visualStart = anchor ?? startSel;
  let cur = endSel;
  if (cmpPos(visualStart, endSel) < 0 && forward) {
    // Forward: the cursor goes on the match's last character.
    cur = skipFirstBackward ? startSel : { row: endSel.row, col: Math.max(0, endSel.col - 1) };
  } else if (anchor && cmpPos(cur, visualStart) < 0 && forward) {
    cur = startSel;
  }
  return { start: visualStart, cursor: cur };
}
