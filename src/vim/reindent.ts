import { indentOf } from './motions';

/**
 * The `=` operator for code that Vim's C-indenting handles without any of its
 * special cases: statements ending in ";" and blocks whose "{" ends a line and
 * whose "}" starts one, with no comments, labels, preprocessor lines or
 * parentheses spanning lines. For such code these rules give exactly the
 * indent Vim's get_c_indent() computes (checked against Vim 9.1, sw=2):
 * - a line starting with "}" gets the indent of the line holding its "{";
 * - after a line ending in "{": that line's indent plus 'shiftwidth';
 * - otherwise a line lines up with the previous statement, which for a closed
 *   block is the line that opened it; except at the top level, where a line
 *   after a closed block, or one starting with "{", goes to column 0.
 */

/** A string or character literal that cannot hide any structure. */
const SAFE_LITERAL = /"[^"\\{}()[\];:]*"|'[^'\\{}()[\];:]*'/g;

/** The line without literals and surrounding blanks. */
const codeOf = (line: string): string => line.replace(SAFE_LITERAL, '0').trim();

/** Why rows 0..last are outside the supported code, or null when they are inside it. */
export function reindentProblem(lines: readonly string[], last: number): string | null {
  // Vim pairs "} else" with an "if" and "} while" with a "do" by keyword, not by brace.
  const open: string[] = [];
  for (let r = 0; r <= last; r++) {
    const code = codeOf(lines[r]);
    const problem = lineProblem(code);
    if (problem) return `line ${r + 1}: ${problem}`;
    if (code.startsWith('}')) {
      const opener = open.pop() ?? '';
      if (/^}\s*else\b/.test(code) && !/\bif\s*\(/.test(opener)) return `line ${r + 1}: an else without its if`;
      if (/^}\s*while\b/.test(code) && !/\bdo\s*{$/.test(opener)) return `line ${r + 1}: a while without its do`;
    }
    if (code.endsWith('{')) open.push(code);
  }
  return null;
}

function lineProblem(code: string): string | null {
  if (code === '') return null;
  if (/["'`\\]/.test(code)) return 'strings with brackets or escapes';
  if (code.includes('//') || code.includes('/*') || code.includes('*/')) return 'comments';
  if (code.startsWith('#')) return 'preprocessor lines';
  if (/^(case|default|public|private|protected)\b|^\w+\s*:(?!:)/.test(code)) return 'labels';
  if (!/[;{}]$/.test(code)) return 'a line not ending in ; { or }';
  if (/[{}]/.test(code.replace(/^}/, '').replace(/{$/, ''))) return 'braces inside a line';
  if (/=\s*{$/.test(code)) return 'initializer braces';
  if (/^else\b/.test(code)) return 'an else on its own line';
  let depth = 0;
  for (const ch of code) {
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    if (depth < 0) break;
  }
  return depth === 0 ? null : 'parentheses or brackets spanning lines';
}

/** The row holding the unmatched "{" at or above `row`, or null at the top level. */
function openBrace(lines: readonly string[], row: number): number | null {
  let depth = 0;
  for (let r = row; r >= 0; r--) {
    const code = codeOf(lines[r]);
    if (code.endsWith('{')) {
      if (depth === 0) return r;
      depth--;
    }
    if (code.startsWith('}')) depth++;
  }
  return null;
}

function width(line: string): number {
  let w = 0;
  for (const ch of line.slice(0, indentOf(line))) w += ch === '\t' ? 8 - (w % 8) : 1;
  return w;
}

function indentFor(lines: readonly string[], r: number, text: string, sw: number): number {
  if (text.startsWith('}')) {
    const at = openBrace(lines, r - 1);
    return at === null ? 0 : width(lines[at]);
  }
  let p = r - 1;
  while (p >= 0 && codeOf(lines[p]) === '') p--;
  if (p < 0) return 0;
  const prev = codeOf(lines[p]);
  if (prev.endsWith('{')) return width(lines[p]) + sw;
  if (openBrace(lines, r - 1) === null) return text.startsWith('{') || prev.startsWith('}') ? 0 : width(lines[p]);
  if (prev.startsWith('}')) {
    const at = openBrace(lines, p - 1);
    return at === null ? 0 : width(lines[at]);
  }
  return width(lines[p]);
}

/**
 * Re-indent rows r1..r2 in place, each line seeing the ones above already
 * done, as in Vim. Returns false, changing nothing, outside the supported code.
 */
export function reindent(lines: string[], r1: number, r2: number, sw: number): boolean {
  if (reindentProblem(lines, r2)) return false;
  for (let r = r1; r <= r2; r++) {
    const text = lines[r].slice(indentOf(lines[r]));
    lines[r] = text === '' ? '' : ' '.repeat(indentFor(lines, r, text, sw)) + text;
  }
  return true;
}
