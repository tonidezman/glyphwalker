import type { Pos } from './types';
import { type Lines, cmpPos, decl, inc, incl } from './motions';

/**
 * Sentences: `(` `)` and the `is` / `as` objects, ported from Vim 9.1's
 * findsent() and current_sent() (textobject.c). Positions may rest on the
 * "NUL" one past the end of a line, as in Vim.
 */

// Vim's default 'paragraphs' and 'sections': nroff macros that also start a paragraph.
const PARAGRAPHS = 'IPLPPPQPP TPHPLIPpLpItpplpipbp';
const SECTIONS = 'SHNHH HUnhsh';

/** The character at `p`, or '' on the NUL past the end of the line. */
const at = (lines: Lines, p: Pos): string => lines[p.row][p.col] ?? '';
const white = (c: string): boolean => c === ' ' || c === '\t';
const among = (c: string, set: string): boolean => c !== '' && set.includes(c);

function inMacro(opt: string, s: string): boolean {
  const s0 = s[0] ?? '';
  const s1 = s[1] ?? '';
  for (let i = 0; i < opt.length; i += 2) {
    const m0 = opt[i];
    const m1 = opt[i + 1] ?? '';
    // A space in the option matches a space in the line or the line having ended.
    const first = m0 === s0 || (m0 === ' ' && (s0 === '' || s0 === ' '));
    const second = m1 === s1 || ((m1 === '' || m1 === ' ') && (s0 === '' || s1 === '' || s1 === ' '));
    if (first && second) return true;
  }
  return false;
}

/** Vim's startPS(): an empty line, a form feed, or an nroff paragraph or section macro. */
export function startsParagraph(line: string): boolean {
  if (line === '' || line[0] === '\f') return true;
  return line[0] === '.' && (inMacro(SECTIONS, line.slice(1)) || inMacro(PARAGRAPHS, line.slice(1)));
}

/** Start of the `count`th sentence after (`forward`) or before `from`; null when there is none. */
export function findSentence(lines: Lines, from: Pos, forward: boolean, count: number): Pos | null {
  const pos = { ...from };
  const step = forward ? incl : decl;
  let noskip = false;
  while (count-- > 0) {
    const prev = { ...pos };
    let found = false;
    if (at(lines, pos) === '') {
      // On an empty line: skip to a non-empty one.
      do {
        if (step(lines, pos) === -1) break;
      } while (at(lines, pos) === '');
      found = forward;
    } else if (forward && pos.col === 0 && startsParagraph(lines[pos.row])) {
      if (pos.row === lines.length - 1) return null;
      pos.row++;
      found = true;
    } else if (!forward) {
      decl(lines, pos);
    }

    if (!found) {
      // Go back to the previous non-white, non-punctuation character.
      let foundDot = false;
      for (;;) {
        const c = at(lines, pos);
        if (!white(c) && !among(c, '.!?)]"\'')) break;
        const t = { ...pos };
        if (decl(lines, t) === -1 || (lines[t.row] === '' && forward)) break;
        if (foundDot) break;
        if (among(c, '.!?')) foundDot = true;
        if (among(c, ')]"\'') && !among(at(lines, t), '.!?)]"\'')) break;
        decl(lines, pos);
      }

      // Find the end of the sentence.
      const startRow = pos.row;
      for (;;) {
        const c = at(lines, pos);
        if (c === '' || (pos.col === 0 && startsParagraph(lines[pos.row]))) {
          if (!forward && pos.row !== startRow) pos.row++;
          break;
        }
        if (c === '.' || c === '!' || c === '?') {
          const t = { ...pos };
          let next: string | null;
          do {
            next = inc(lines, t) === -1 ? null : at(lines, t);
          } while (next !== null && among(next, ')]"\''));
          if (next === null || next === ' ' || next === '\t' || next === '') {
            pos.row = t.row;
            pos.col = t.col;
            if (at(lines, pos) === '') inc(lines, pos); // skip the NUL at the end of the line
            break;
          }
        }
        if (step(lines, pos) === -1) {
          if (count) return null;
          noskip = true;
          break;
        }
      }
    }

    // Skip white space.
    while (!noskip && white(at(lines, pos))) {
      if (incl(lines, pos) === -1) break;
    }
    if (cmpPos(prev, pos) === 0) {
      // Didn't actually move: advance one character and try again.
      if (step(lines, pos) === -1) {
        if (count) return null;
        break;
      }
      count++;
    }
  }
  return pos;
}

/** Back over white space to the first blank of the run (Vim's find_first_blank). */
function findFirstBlank(lines: Lines, p: Pos): void {
  while (decl(lines, p) !== -1) {
    if (!white(at(lines, p))) {
      incl(lines, p);
      break;
    }
  }
}

export type SentenceObject =
  | { kind: 'range'; start: Pos; end: Pos; inclusive: boolean }
  /** `extended`: an existing selection grew; its start (and Visual mode) stay as they were. */
  | { kind: 'visual'; start: Pos; cursor: Pos; extended: boolean };

/**
 * `is` / `as`. With `visualStart` the result is the new Visual area (an
 * existing selection of more than one character is extended); without it, an
 * operator range. Every internal sentence move reports the position it left
 * through `jump`, because Vim sets the previous context mark there.
 */
export function sentenceObject(
  lines: Lines,
  cursor: Pos,
  count: number,
  include: boolean,
  visualStart: Pos | null,
  jump: (from: Pos) => void,
): SentenceObject {
  let cur = { ...cursor };
  let startPos = { ...cursor };
  const pos = { ...cursor };
  const findsent = (forward: boolean): void => {
    const r = findSentence(lines, cur, forward, 1);
    if (!r) return;
    jump(cur);
    cur = r;
  };
  const findsentForward = (n: number, atStart: boolean): void => {
    while (n-- > 0) {
      findsent(true);
      if (atStart) findFirstBlank(lines, cur);
      if (n === 0 || atStart) decl(lines, cur);
      atStart = !atStart;
    }
  };
  const extend = (vs: Pos): SentenceObject => {
    let n = include ? count * 2 : count; // "as" gets twice as much as "is"
    if (cmpPos(startPos, vs) < 0) {
      // The cursor is at the start of the Visual area.
      let atStart = true;
      decl(lines, pos);
      while (cmpPos(pos, cur) < 0) {
        if (!white(at(lines, pos))) {
          atStart = false;
          break;
        }
        incl(lines, pos);
      }
      if (!atStart) {
        findsent(false);
        if (cmpPos(cur, startPos) === 0) atStart = true;
        else findsent(true);
      }
      while (n-- > 0) {
        if (atStart) findFirstBlank(lines, cur);
        if (!atStart || (!include && !white(at(lines, cur)))) findsent(false);
        atStart = !atStart;
      }
    } else {
      // The cursor is at the end of the Visual area.
      incl(lines, pos);
      let atStart = true;
      if (cmpPos(pos, cur) !== 0) {
        atStart = false;
        while (cmpPos(pos, cur) < 0) {
          if (!white(at(lines, pos))) {
            atStart = true;
            break;
          }
          incl(lines, pos);
        }
        if (atStart) findsent(false);
        else cur = { ...startPos };
      }
      findsentForward(n, atStart);
    }
    return { kind: 'visual', start: vs, cursor: cur, extended: true };
  };

  findsent(true); // the start of the next sentence
  if (visualStart && cmpPos(startPos, visualStart) !== 0) return extend(visualStart);

  // Starting on a blank: is it just before the start of the next sentence?
  while (white(at(lines, pos))) incl(lines, pos);
  let startBlank: boolean;
  if (cmpPos(pos, cur) === 0) {
    startBlank = true;
    findFirstBlank(lines, startPos);
  } else {
    startBlank = false;
    findsent(false);
    startPos = { ...cur };
  }
  const n = include ? count * 2 : count - (startBlank ? 1 : 0);
  if (n > 0) findsentForward(n, true);
  else decl(lines, cur);

  if (include) {
    // With the blank in front of the sentence included, leave out the blanks at its end;
    // without trailing blanks, take the leading ones.
    if (startBlank) {
      findFirstBlank(lines, cur);
      if (white(at(lines, cur))) decl(lines, cur);
    } else if (!white(at(lines, cur))) {
      findFirstBlank(lines, startPos);
    }
  }

  if (visualStart) {
    // Avoid getting stuck with "is" on a single space before a sentence.
    if (cmpPos(startPos, cur) === 0) return extend(visualStart);
    return { kind: 'visual', start: startPos, cursor: cur, extended: false };
  }
  // Include the line break after the sentence, if there is one.
  const end = { ...cur };
  const inclusive = incl(lines, end) === -1;
  return { kind: 'range', start: startPos, end, inclusive };
}
