import type { Pos } from './types';
import type { Lines } from './motions';

/**
 * Bracket matching as in Vim's findmatchlimit(), without the C-comment and
 * #if parts: brackets inside "double quotes" (on a line with an even number of
 * quotes) and inside 'x' / '\x' character literals are skipped, and a bracket
 * only pairs with one that is escaped by a backslash the same way.
 */

export const OPENERS = '([{';
export const CLOSERS = ')]}';

/** Number of backslashes directly in front of line[col]. */
function backslashesBefore(line: string, col: number): number {
  let n = 0;
  while (col - n - 1 >= 0 && line[col - n - 1] === '\\') n++;
  return n;
}

export interface MatchOptions {
  /** The cursor's bracket is itself escaped (only then do escaped brackets count). */
  escaped?: boolean;
  /** Treat quotes as ordinary text (Vim does this for the backward scan of `i(`). */
  ignoreQuotes?: boolean;
}

/**
 * Scan from `from` (not including it) for the `findc` that matches: forward
 * for a closer, backward for an opener. An `initc` met on the way nests.
 */
export function scanBracket(
  lines: Lines,
  from: Pos,
  initc: string,
  findc: string,
  backwards: boolean,
  opts: MatchOptions = {},
): Pos | null {
  const pos = { ...from };
  let line = lines[pos.row];
  const matchEscaped = opts.escaped ? 1 : 0;
  let doQuotes = -1;
  let startInQuotes: boolean | null = null;
  let inquote = false;
  let count = 0;

  for (;;) {
    if (backwards) {
      if (pos.col === 0) {
        if (pos.row === 0) return null;
        pos.row--;
        line = lines[pos.row];
        pos.col = line.length;
        doQuotes = -1;
      } else pos.col--;
    } else if (pos.col >= line.length) {
      if (pos.row >= lines.length - 1) return null;
      pos.row++;
      line = lines[pos.row];
      pos.col = 0;
      doQuotes = -1;
    } else pos.col++;

    if (opts.ignoreQuotes) doQuotes = 0;
    else if (doQuotes === -1) {
      // Count the quotes in the line, skipping \" and '"'.
      let atStart = -1;
      let q = -1;
      for (let i = 0; i < line.length; i++) {
        if (i === pos.col + (backwards ? 1 : 0)) atStart = q & 1;
        if (line[i] === '"' && (i === 0 || line[i - 1] !== "'" || line[i + 1] !== "'")) q++;
        if (line[i] === '\\' && i + 1 < line.length) i++;
      }
      doQuotes = q & 1; // 1 when the count is even
      if (!doQuotes) {
        // An odd count is only usable when a line continues with a backslash.
        inquote = false;
        if (line.endsWith('\\')) {
          doQuotes = 1;
          if (startInQuotes === null) {
            inquote = true;
            startInQuotes = true;
          } else if (backwards) inquote = true;
        }
        if (pos.row > 0 && lines[pos.row - 1].endsWith('\\')) {
          doQuotes = 1;
          if (startInQuotes === null) {
            inquote = atStart === 1;
            if (inquote) startInQuotes = true;
          } else if (!backwards) inquote = true;
        }
      }
    }
    if (startInQuotes === null) startInQuotes = false;

    const c = line[pos.col];
    if (c === undefined) {
      if (pos.col === 0 || line[pos.col - 1] !== '\\') {
        inquote = false;
        startInQuotes = false;
      }
      continue;
    }
    if (c === '"') {
      if (doQuotes && backslashesBefore(line, pos.col) % 2 === 0) {
        inquote = !inquote;
        startInQuotes = false;
      }
      continue;
    }
    if (c === "'" && !opts.ignoreQuotes) {
      // Skip character literals 'x' and '\x' (but not the apostrophe in "jon's").
      if (backwards) {
        if (pos.col > 1) {
          if (line[pos.col - 2] === "'") {
            pos.col -= 2;
            continue;
          }
          if (line[pos.col - 2] === '\\' && pos.col > 2 && line[pos.col - 3] === "'") {
            pos.col -= 3;
            continue;
          }
        }
      } else if (pos.col + 1 < line.length) {
        if (line[pos.col + 1] === '\\' && pos.col + 2 < line.length && line[pos.col + 3] === "'") {
          pos.col += 3;
          continue;
        }
        if (line[pos.col + 2] === "'") {
          pos.col += 2;
          continue;
        }
      }
    }
    if ((!inquote || startInQuotes) && (c === initc || c === findc)) {
      if (backslashesBefore(line, pos.col) % 2 !== matchEscaped) continue;
      if (c === initc) count++;
      else if (count === 0) return { ...pos };
      else count--;
    }
  }
}

/** `%`: the match for the first bracket at or after the cursor on its line. */
export function matchPair(lines: Lines, from: Pos): Pos | null {
  const line = lines[from.row];
  let col = Math.min(from.col, Math.max(0, line.length - 1));
  while (col < line.length && !OPENERS.includes(line[col]) && !CLOSERS.includes(line[col])) col++;
  if (col >= line.length) return null;
  const ch = line[col];
  const at = { row: from.row, col };
  const escaped = backslashesBefore(line, col) % 2 === 1;
  const oi = OPENERS.indexOf(ch);
  if (oi >= 0) return scanBracket(lines, at, ch, CLOSERS[oi], false, { escaped });
  const ci = CLOSERS.indexOf(ch);
  return scanBracket(lines, at, ch, OPENERS[ci], true, { escaped });
}

/** The unmatched `open` before `from` (Vim's `[(`, and the start of `i(`). */
export function unclosedBefore(lines: Lines, from: Pos, open: string, close: string, ignoreQuotes = false): Pos | null {
  return scanBracket(lines, from, close, open, true, { ignoreQuotes });
}

/** The unmatched `close` after `from` (Vim's `])`, and the end of `i(`). */
export function unclosedAfter(lines: Lines, from: Pos, open: string, close: string, ignoreQuotes = false): Pos | null {
  return scanBracket(lines, from, open, close, false, { ignoreQuotes });
}

/** The next `open` after `from` that is not closed before it (Vim 9: `ci(` outside a block). */
export function nextOpener(lines: Lines, from: Pos, open: string, close: string): Pos | null {
  return scanBracket(lines, from, close, open, false, { ignoreQuotes: true });
}
