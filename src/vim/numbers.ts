/**
 * CTRL-A / CTRL-X (Vim's do_addsub()): on a Visual range the first number that
 * starts inside the selected part of a line changes, in Normal mode the number
 * at or after the cursor. 'nrformats' is Vim's default of "bin,hex": 0x.. and
 * 0b.. literals, no octal, no letters. Numbers are 64-bit, as in Vim.
 */

const MASK64 = (1n << 64n) - 1n;

const isDigit = (ch: string | undefined) => ch !== undefined && ch >= '0' && ch <= '9';
const isHex = (ch: string | undefined) => ch !== undefined && /^[0-9a-fA-F]$/.test(ch);
const isBin = (ch: string | undefined) => ch === '0' || ch === '1';

/**
 * Vim's vim_str2nr() with bin and hex: prefix letter, value and length, reading at most `maxlen` characters.
 * A value past 64 bits is held at the largest one, with `overflow` set.
 */
function parseNumber(s: string, at: number, maxlen: number): { pre: string; value: bigint; len: number; overflow: boolean } {
  let p = at;
  let pre = '';
  if (s[p] === '0' && maxlen > 1) {
    const x = s[p + 1];
    if ((x === 'x' || x === 'X') && isHex(s[p + 2]) && maxlen > 2) pre = x;
    else if ((x === 'b' || x === 'B') && isBin(s[p + 2]) && maxlen > 2) pre = x;
  }
  let read = 0;
  let digits = '';
  if (pre) {
    p += 2;
    read = 2;
  }
  const ok = pre === 'x' || pre === 'X' ? isHex : pre ? isBin : isDigit;
  while (ok(s[p]) && read < maxlen) {
    digits += s[p++];
    read++;
  }
  const radix = pre === 'x' || pre === 'X' ? '0x' : pre ? '0b' : '';
  const value = digits === '' ? 0n : BigInt(radix + digits);
  const overflow = value > MASK64;
  return { pre, value: overflow ? MASK64 : value, len: p - at, overflow };
}

/**
 * do_addsub()'s arithmetic on an unsigned 64-bit magnitude and a sign: a decimal wraps through zero
 * into the other sign, and a number that overflowed when read is left as it is.
 */
function addSub(old: bigint, overflow: boolean, negative: boolean, delta: number, decimal: boolean): { n: bigint; negative: boolean } {
  let subtract = delta < 0;
  if (negative) subtract = !subtract;
  const step = BigInt(Math.abs(delta));
  let n = overflow ? old : (subtract ? old - step : old + step) & MASK64;
  if (decimal) {
    if (subtract && n > old) {
      n = (1n + (n ^ MASK64)) & MASK64;
      negative = !negative;
    } else if (!subtract && n < old) {
      n = n ^ MASK64;
      negative = !negative;
    }
    if (n === 0n) negative = false;
  }
  return { n, negative };
}

/** The new number's digits: in the case of the old text's last letter, zero-padded to `room` when it began with 0. */
function digitsOf(n: bigint, pre: string, oldText: string, room: number, firstDigit: string): string {
  let hexUpper = false;
  for (const ch of oldText) if (/[a-zA-Z]/.test(ch)) hexUpper = ch === ch.toUpperCase();
  let body = n.toString(pre === 'x' || pre === 'X' ? 16 : pre ? 2 : 10);
  if (hexUpper) body = body.toUpperCase();
  // Leading zeros keep the number's width.
  if (firstDigit === '0') body = body.padStart(room, '0');
  return (pre ? '0' + pre : '') + body;
}

/**
 * Normal-mode CTRL-A / CTRL-X: add `delta` to the number that starts at `col` (its first digit, or the 0
 * of 0x / 0b); a minus sign right before a decimal belongs to it. Returns the new line and the changed span.
 */
export function addAt(line: string, col: number, delta: number): { line: string; start: number; end: number } {
  const num = parseNumber(line, col, Infinity);
  const negative = !num.pre && col > 0 && line[col - 1] === '-';
  const r = addSub(num.value, num.overflow, negative, delta, !num.pre);
  const start = negative ? col - 1 : col;
  const oldText = line.slice(col, col + num.len);
  const text = (r.negative ? '-' : '') + digitsOf(r.n, num.pre, oldText, num.pre ? num.len - 2 : num.len, line[col]);
  return { line: line.slice(0, start) + text + line.slice(col + num.len), start, end: start + text.length };
}

/**
 * Add `delta` to the first number in line[col .. col+length). `toEol`: the
 * selection was made with `$`, so the number may run past it. Returns the new
 * line and the changed span, or null when there is no number.
 */
export function addInRange(
  line: string,
  col: number,
  length: number,
  delta: number,
  toEol: boolean,
): { line: string; start: number; end: number } | null {
  const from = col;
  while (col < line.length && length > 0 && !isDigit(line[col])) {
    col++;
    length--;
  }
  if (length <= 0 || !isDigit(line[col])) return null;
  const firstDigit = line[col];
  const num = parseNumber(line, col, toEol ? line.length - col : length);
  // A minus sign only counts when it is inside the selection, and never for hex or binary.
  let negative = !num.pre && col > from && line[col - 1] === '-';
  const wasPositive = !negative;

  const r = addSub(num.value, num.overflow, negative, delta, !num.pre);
  negative = r.negative;

  let start = col;
  let len = num.len;
  if (!wasPositive && !negative && col > 0) {
    // The number is no longer negative: its minus sign goes too.
    start--;
    len++;
  }
  const oldText = line.slice(col, col + num.len);
  const head = negative && wasPositive ? '-' : '';
  const text = head + digitsOf(r.n, num.pre, oldText, num.pre ? num.len - 2 : num.len, firstDigit);
  return { line: line.slice(0, start) + text + line.slice(start + len), start, end: start + text.length };
}
