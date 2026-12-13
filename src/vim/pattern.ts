/**
 * Translate a Vim search pattern ("magic" mode, plus the \v / \V switches) to
 * a JavaScript RegExp. Anything that cannot be translated falls back to a
 * literal search for the pattern text, and so does a pattern with nested
 * repeats, which commands refuse first (patternRefusal()).
 */

const JS_SPECIAL = /[\\^$.*+?()[\]{}|/]/g;

export function escapeRegExp(s: string): string {
  return s.replace(JS_SPECIAL, '\\$&');
}

const CLASS_ESCAPES: Record<string, string> = {
  s: '[ \\t]',
  S: '[^ \\t\\n]',
  d: '\\d',
  D: '\\D',
  w: '\\w',
  W: '\\W',
  a: '[A-Za-z]',
  A: '[^A-Za-z]',
  l: '[a-z]',
  L: '[^a-z]',
  u: '[A-Z]',
  U: '[^A-Z]',
  x: '[0-9A-Fa-f]',
  X: '[^0-9A-Fa-f]',
  o: '[0-7]',
  O: '[^0-7]',
  h: '[A-Za-z_]',
  H: '[^A-Za-z_]',
  i: '[A-Za-z0-9_]',
  k: '[A-Za-z0-9_]',
  n: '\\n',
  t: '\\t',
  r: '\\r',
  e: '\\x1b',
};

const POSIX: Record<string, string> = {
  alpha: 'A-Za-z',
  digit: '0-9',
  alnum: 'A-Za-z0-9',
  lower: 'a-z',
  upper: 'A-Z',
  space: '\\s',
  blank: ' \\t',
  xdigit: '0-9A-Fa-f',
  punct: '!-\\/:-@\\[-`{-~',
};

function translateBrace(body: string): string {
  // body is the text between \{ and }
  let lazy = false;
  if (body.startsWith('-')) {
    lazy = true;
    body = body.slice(1);
  }
  let q: string;
  if (body === '') q = '*';
  else if (/^\d+$/.test(body)) q = `{${body}}`;
  else {
    const m = /^(\d*),(\d*)$/.exec(body);
    if (!m) throw new Error('bad multi');
    q = `{${m[1] || '0'},${m[2]}}`;
    if (q === '{0,}') q = '*';
    else if (q === '{1,}') q = '+';
  }
  return lazy ? q + '?' : q;
}

/** Translate a `[...]` collection starting at pat[i] === '['; returns [js, nextIndex] or null. */
function translateCollection(pat: string, i: number): [string, number] | null {
  let j = i + 1;
  let out = '[';
  if (pat[j] === '^') {
    out += '^\\n'; // a negated collection never matches a line break
    j++;
  }
  if (pat[j] === ']') {
    out += '\\]';
    j++;
  }
  for (;;) {
    if (j >= pat.length) return null;
    const c = pat[j];
    if (c === ']') break;
    if (c === '[' && pat[j + 1] === ':') {
      const close = pat.indexOf(':]', j + 2);
      const name = close > 0 ? pat.slice(j + 2, close) : '';
      if (name in POSIX) {
        out += POSIX[name];
        j = close + 2;
        continue;
      }
    }
    if (c === '\\' && j + 1 < pat.length) {
      const n = pat[j + 1];
      if ('etrnb'.includes(n)) out += { e: '\\x1b', t: '\\t', r: '\\r', n: '\\n', b: '\\x08' }[n];
      else if (n === 'd' || n === 'o' || n === 'x' || n === 'u' || n === 'U') out += '\\\\' + n;
      else out += '\\' + n;
      j += 2;
      continue;
    }
    out += c === '[' || c === '\\' ? '\\' + c : c;
    j++;
  }
  return [out + ']', j + 1];
}

interface Translated {
  source: string;
  /** Set by \c (true) or \C (false); \c wins when both appear, as in Vim. */
  ignoreCase: boolean | null;
}

function translate(pat: string): Translated {
  let out = '';
  let ic: boolean | null = null;
  let very = false;
  let nomagic = false;
  let atStart = true; // at the start of a branch, where ^ is an anchor and * is literal
  let lookaheadOpen = false;
  let i = 0;

  const atBranchEnd = (k: number): boolean =>
    k >= pat.length ||
    (pat[k] === '\\' && pat[k + 1] === 'n') ||
    (very
      ? pat[k] === ')' || pat[k] === '|'
      : pat[k] === '\\' && (pat[k + 1] === ')' || pat[k + 1] === '|' || pat[k + 1] === '&'));

  while (i < pat.length) {
    const c = pat[i];
    let startsBranch = false;

    if (c === '\\') {
      const n = pat[i + 1];
      i += 2;
      if (n === undefined) {
        out += '\\\\';
      } else if (n === 'v') {
        very = true;
        nomagic = false;
        continue;
      } else if (n === 'm') {
        very = false;
        nomagic = false;
        continue;
      } else if (n === 'V' || n === 'M') {
        very = false;
        nomagic = true;
        continue;
      } else if (n === 'c') {
        ic = true;
        continue;
      } else if (n === 'C') {
        if (ic === null) ic = false;
        continue;
      } else if (n === '_' && (pat[i] === 's' || pat[i] === '.')) {
        out += pat[i] === 's' ? '[ \\t\\n]' : '[^]';
        i++;
      } else if (n === 'z' && pat[i] === 's') {
        i++;
        out = `(?<=${out})`;
        continue;
      } else if (n === 'z' && pat[i] === 'e') {
        i++;
        out += '(?=';
        lookaheadOpen = true;
        continue;
      } else if (n === '%' && pat[i] === '(') {
        i++;
        out += '(?:';
        startsBranch = true;
      } else if (n === '<' || n === '>') {
        out += very ? escapeRegExp(n) : '\\b';
      } else if (very) {
        // In very magic mode a backslash makes the next character literal,
        // except for the character-class escapes.
        if (n in CLASS_ESCAPES) out += CLASS_ESCAPES[n];
        else if (/[1-9]/.test(n)) out += '\\' + n;
        else out += escapeRegExp(n);
      } else if (n === '(') {
        out += '(';
        startsBranch = true;
      } else if (n === ')') {
        out += ')';
      } else if (n === '|') {
        out += '|';
        startsBranch = true;
      } else if (n === '+') {
        out += '+';
      } else if (n === '?' || n === '=') {
        out += '?';
      } else if (n === '{') {
        let close = pat.indexOf('}', i);
        if (close < 0) throw new Error('unterminated \\{');
        let body = pat.slice(i, close);
        if (body.endsWith('\\')) body = body.slice(0, -1);
        out += translateBrace(body);
        i = close + 1;
      } else if (/[1-9]/.test(n)) {
        out += '\\' + n;
      } else if (n in CLASS_ESCAPES) {
        out += CLASS_ESCAPES[n];
      } else if (nomagic && (n === '.' || n === '*' || n === '[' || n === '~')) {
        if (n === '[') {
          const coll = translateCollection(pat, i - 1);
          if (coll) {
            out += coll[0];
            i = coll[1];
          } else out += '\\[';
        } else if (n === '~') out += '~';
        else out += n;
      } else if (/[a-zA-Z0-9@%&_]/.test(n)) {
        throw new Error('unsupported atom \\' + n);
      } else {
        out += escapeRegExp(n);
      }
      atStart = startsBranch || n === 'n';
      continue;
    }

    i++;
    if (c === '^') {
      out += atStart || very ? '^' : '\\^';
      continue; // still at the start of the branch
    }
    if (c === '$') {
      out += very || atBranchEnd(i) ? '$' : '\\$';
    } else if (nomagic) {
      out += escapeRegExp(c);
    } else if (c === '.') {
      out += '.';
    } else if (c === '*') {
      out += atStart ? '\\*' : '*';
    } else if (c === '[') {
      const coll = translateCollection(pat, i - 1);
      if (coll) {
        out += coll[0];
        i = coll[1];
      } else out += '\\[';
    } else if (very) {
      if (c === '(') {
        out += '(';
        startsBranch = true;
      } else if (c === '|') {
        out += '|';
        startsBranch = true;
      } else if (c === ')' || c === '+' || c === '?') out += c;
      else if (c === '=') out += '?';
      else if (c === '<' || c === '>') out += '\\b';
      else if (c === '%' && pat[i] === '(') {
        i++;
        out += '(?:';
        startsBranch = true;
      } else if (c === '{') {
        const close = pat.indexOf('}', i);
        if (close < 0) throw new Error('unterminated {');
        out += translateBrace(pat.slice(i, close));
        i = close + 1;
      } else if (c === '@' || c === '%' || c === '&' || c === '~') {
        throw new Error('unsupported atom ' + c);
      } else out += escapeRegExp(c);
    } else {
      out += escapeRegExp(c);
    }
    atStart = startsBranch;
  }
  if (lookaheadOpen) out += ')';
  return { source: out, ignoreCase: ic };
}

/**
 * True when the JavaScript source has a group that can match more than once (`*`, `+`, `{n,}`, `{n,m}` with
 * m > 1) and holds such a repeat itself: star height 2, like `(\w+\s*)*` or `(.+)+`. A backtracking matcher
 * can take exponential time on those when a line does not match, where Vim's NFA engine answers at once.
 */
function nestedRepeat(src: string): boolean {
  // Per open group: whether something inside it repeats.
  const repeats: boolean[] = [false];
  let atom = false; // a quantifier here applies to the atom just read
  let groupRepeats = false; // that atom is a group with a repeat inside
  for (let i = 0; i < src.length; ) {
    const c = src[i];
    if (c === '(') {
      i++;
      if (src[i] === '?') i += src[i + 1] === '<' ? 3 : 2; // (?: (?= (?! (?<= (?<!
      repeats.push(false);
      atom = false;
      continue;
    }
    if (c === ')') {
      i++;
      groupRepeats = repeats.length > 1 && repeats.pop()!;
      if (groupRepeats) repeats[repeats.length - 1] = true;
      atom = true;
      continue;
    }
    if (c === '*' || c === '+' || c === '?' || c === '{') {
      let max = c === '?' ? 1 : Infinity;
      if (c === '{') {
        const m = /^\{(\d*)(,?)(\d*)\}/.exec(src.slice(i, i + 24));
        if (!m) {
          i++; // a literal brace
          atom = true;
          groupRepeats = false;
          continue;
        }
        max = m[2] ? (m[3] === '' ? Infinity : Number(m[3])) : Number(m[1]);
        i += m[0].length;
      } else i++;
      if (src[i] === '?') i++; // lazy
      if (atom && max > 1) {
        if (groupRepeats) return true;
        repeats[repeats.length - 1] = true;
      }
      atom = false;
      groupRepeats = false;
      continue;
    }
    if (c === '[') {
      // A collection; a `]` right after `[` or `[^` is never produced unescaped.
      i++;
      while (i < src.length && src[i] !== ']') i += src[i] === '\\' ? 2 : 1;
      i++;
    } else i += c === '\\' ? 2 : 1;
    atom = c !== '|';
    groupRepeats = false;
  }
  return false;
}

/** The JavaScript source for a pattern (null when it cannot be translated); `nested` per nestedRepeat(). */
function compileSource(pat: string): (Translated & { nested: boolean }) | null {
  try {
    const t = translate(pat);
    new RegExp(t.source);
    return { ...t, nested: nestedRepeat(t.source) };
  } catch {
    return null;
  }
}

/** Vim's position atoms (`\%23c`, `\%<5l`, `\%>8v`, `\%'m`, `\%V`, `\%#`, `\%^`, `\%$`): none of them is translated. */
const POSITION_ATOM = /\\%(?:[<>]?\d+[lcv]|[<>]?'[a-zA-Z<>[\]]|[V#^$])/;

/**
 * Why a pattern is refused here, or null: one with nested repeats (see nestedRepeat()) could freeze the game
 * for seconds per line, and a position atom (`\%23c`) is not translated, so its search would only look for the
 * pattern's own text. Commands check this first; compilePattern() would only search for the text itself.
 */
export function patternRefusal(pat: string): string | null {
  const t = compileSource(pat);
  if (t?.nested) return 'Nested repeats like \\(a\\+\\)* are not available here';
  const atom = t ? null : POSITION_ATOM.exec(pat);
  return atom ? `Position atoms like ${atom[0]} are not available here` : null;
}

/**
 * Compile a Vim pattern to a global RegExp. `ignoreCase` is the :s `i` / `I`
 * flag; a \c or \C inside the pattern overrides it. A pattern patternRefusal()
 * refuses becomes a literal search too, so no caller can hang on it.
 */
export function compilePattern(pat: string, opts: { ignoreCase?: boolean; multiline?: boolean } = {}): RegExp {
  let t = compileSource(pat);
  if (!t || t.nested) t = { source: escapeRegExp(pat), ignoreCase: null, nested: false };
  const ic = t.ignoreCase ?? opts.ignoreCase ?? false;
  return new RegExp(t.source, 'g' + (ic ? 'i' : '') + (opts.multiline ? 'm' : ''));
}

/** True if the pattern can match across a line break. */
export function patternSpansLines(pat: string): boolean {
  return /\\n|\\_/.test(pat);
}
