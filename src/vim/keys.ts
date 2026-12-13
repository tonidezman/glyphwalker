/**
 * Key tokens: every printable character is itself; everything else uses Vim's
 * `<Name>` notation (`<Esc>`, `<CR>`, `<C-r>`, ...).
 */

const NAMED: Record<string, string> = {
  esc: '<Esc>',
  cr: '<CR>',
  enter: '<CR>',
  return: '<CR>',
  bs: '<BS>',
  del: '<Del>',
  tab: '<Tab>',
  left: '<Left>',
  right: '<Right>',
  up: '<Up>',
  down: '<Down>',
  home: '<Home>',
  end: '<End>',
  space: ' ',
  lt: '<',
  bar: '|',
  bslash: '\\',
};

function specialToken(name: string): string | null {
  const lower = name.toLowerCase();
  if (lower in NAMED) return NAMED[lower];
  const ctrl = /^c-(.)$/i.exec(name);
  if (ctrl) return `<C-${ctrl[1].toLowerCase()}>`;
  return null;
}

/** Vim notation -> key tokens. Unknown `<...>` sequences are literal characters. */
export function parseKeys(s: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < s.length) {
    if (s[i] === '<') {
      const close = s.indexOf('>', i + 1);
      if (close > i + 1) {
        const tok = specialToken(s.slice(i + 1, close));
        if (tok !== null) {
          out.push(tok);
          i = close + 1;
          continue;
        }
      }
    }
    const ch = String.fromCodePoint(s.codePointAt(i)!);
    out.push(ch);
    i += ch.length;
  }
  return out;
}

const EVENT_KEYS: Record<string, string> = {
  Escape: '<Esc>',
  Enter: '<CR>',
  Backspace: '<BS>',
  Delete: '<Del>',
  Tab: '<Tab>',
  ArrowLeft: '<Left>',
  ArrowRight: '<Right>',
  ArrowUp: '<Up>',
  ArrowDown: '<Down>',
  Home: '<Home>',
  End: '<End>',
};

function isSingleChar(k: string): boolean {
  return k.length === 1 || (k.length === 2 && k.codePointAt(0)! > 0xffff);
}

/** DOM KeyboardEvent -> key token, or null for modifiers / unsupported chords. */
export function keyFromEvent(e: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}): string | null {
  if (e.metaKey) return null;
  const k = e.key;
  if (e.altKey) {
    // Alt chords are not Vim keys, but Option / AltGr is how many keyboard
    // layouts type symbols such as [ ] { } @ \ | — let those through.
    if (isSingleChar(k) && !/^[a-zA-Z0-9 ]$/.test(k)) return k;
    return null;
  }
  if (k in EVENT_KEYS) return EVENT_KEYS[k];
  if (e.ctrlKey) {
    if (k.length === 1 && /[a-zA-Z[\]\\^_]/.test(k)) return `<C-${k.toLowerCase()}>`;
    return null;
  }
  if (isSingleChar(k)) return k;
  return null;
}

const LABELS: Record<string, string> = {
  '<Esc>': 'Esc',
  '<CR>': '⏎',
  '<BS>': '⌫',
  '<Del>': 'Del',
  '<Tab>': '⇥',
  ' ': '␣',
  '<Left>': '←',
  '<Right>': '→',
  '<Up>': '↑',
  '<Down>': '↓',
  '<Home>': 'Home',
  '<End>': 'End',
};

/**
 * Pretty label for UI keycaps. A control key reads as the game's prose writes it, `Ctrl-V`: a newcomer cannot
 * read Vim's `^V` (which the editor keeps for a control character typed into the text itself).
 */
export function keyLabel(token: string): string {
  if (token in LABELS) return LABELS[token];
  const ctrl = /^<C-(.)>$/.exec(token);
  if (ctrl) return 'Ctrl-' + ctrl[1].toUpperCase();
  return token;
}

// Registers and the command line hold plain strings, so special keys are stored
// as control / private-use characters and decoded again when replayed.
const ENCODE: Record<string, string> = {
  '<Esc>': '\x1b',
  '<CR>': '\r',
  '<BS>': '\x08',
  '<Tab>': '\t',
  '<Del>': '',
  '<Left>': '',
  '<Right>': '',
  '<Up>': '',
  '<Down>': '',
  '<Home>': '',
  '<End>': '',
};
const DECODE: Record<string, string> = Object.fromEntries(
  Object.entries(ENCODE).map(([k, v]) => [v, k]),
);

export function encodeToken(tok: string): string {
  if (tok in ENCODE) return ENCODE[tok];
  const ctrl = /^<C-([a-z])>$/.exec(tok);
  if (ctrl) return String.fromCharCode(ctrl[1].charCodeAt(0) - 96);
  return tok;
}

export function decodeChar(ch: string): string {
  if (ch in DECODE) return DECODE[ch];
  if (ch === '\n') return '<CR>';
  const code = ch.charCodeAt(0);
  if (ch.length === 1 && code >= 1 && code <= 26) return `<C-${String.fromCharCode(code + 96)}>`;
  return ch;
}

export function decodeKeys(text: string): string[] {
  return Array.from(text, decodeChar);
}
