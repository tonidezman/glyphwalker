/**
 * Normal-mode keys out in the world, read into commands: counts, the keys that wait for another
 * (`f` `t` `g` `m` `'` `q` `@` `Z`), and `;` `,` repeating the last seek. Pure, so the scene and the
 * headless walker read keys exactly alike; whoever runs a command decides what it does.
 */
import { DIRS } from './logic';

export type WorldCmd =
  | { t: 'motion'; key: string; arg: string; count: number; again: boolean }
  | { t: 'mark'; name: string }
  | { t: 'jump'; name: string }
  | { t: 'search'; back: boolean; count: number }
  | { t: 'next'; reverse: boolean; count: number }
  | { t: 'star'; back: boolean; count: number }
  /** `q{a-zA-Z}`: start recording a dance (a capital adds to the register). */
  | { t: 'record'; name: string }
  /** `q` while recording. */
  | { t: 'stop' }
  /** `@{a-zA-Z}` or `@@`, with its count. */
  | { t: 'play'; name: string; count: number }
  | { t: 'slash' }
  | { t: 'interact' }
  | { t: 'cmdline' }
  /** `?` before the Searchlight: unbound out here (in Vim it searches backward; `:help` opens the grimoire). */
  | { t: 'nosearch' }
  /** `ZZ` (write, then back to the title) or `ZQ` (back without writing), as Vim quits. */
  | { t: 'quit'; save: boolean }
  | { t: 'arrow' }
  /** A key that edits text: it has no meaning out here. */
  | { t: 'edit'; key: string }
  /** A key whose rune has not been found. */
  | { t: 'locked'; key: string }
  /** A key that cannot finish what was started (`g` then not `g`, `;` before any seek...). */
  | { t: 'bell' };

export interface KeyContext {
  /** Has the rune for this key been found? */
  can(key: string): boolean;
  /** A dance is being recorded, so `q` alone stops it. */
  recording: boolean;
}

/** Motions that need nothing after them (`gg` and the seeks wait for a second key). */
const MOTIONS = new Set(['w', 'b', 'e', 'W', 'B', 'E', '0', '$', 'G', '%', '{', '}', ...Object.keys(DIRS)]);
/** Keys that wait for one more key before they mean anything. */
const WAITS = new Set(['m', "'", '`', 'f', 'F', 't', 'T']);
/** `ZZ` writes and quits, `ZQ` quits without writing. */
const QUITS: Readonly<Record<string, boolean>> = { Z: true, Q: false };
const EDIT_KEYS = new Set('iaIAoOdDcCyYpPuUrRsSvVJ~.<>'.split(''));
const REGISTER = /^[a-zA-Z]$/;

export class WorldKeys {
  /** Digits typed so far. */
  count = '';
  /** A key waiting for the next one (`f`, `g`, `m`, `'`, `q`, `@`...). */
  pending = '';
  /** What `;` and `,` repeat. */
  lastFind: { key: string; arg: string } | null = null;

  /** The command typed so far, as Vim's showcmd shows it. */
  get shown(): string {
    return this.count + this.pending;
  }

  /** Forget a half-typed command (a modal opened, the land changed). */
  clear() {
    this.count = '';
    this.pending = '';
  }

  feed(tok: string, ctx: KeyContext): WorldCmd | null {
    if (this.pending) return this.finish(tok);
    if (/^[1-9]$/.test(tok) || (tok === '0' && this.count !== '')) {
      if (this.count.length < 2) this.count += tok;
      return null;
    }
    if (MOTIONS.has(tok)) return ctx.can(tok) ? this.motion(tok, '', false) : this.locked(tok);
    if (WAITS.has(tok)) return this.wait(tok, tok, ctx);
    switch (tok) {
      case 'g':
        return this.wait('g', 'gg', ctx);
      case 'q':
        if (ctx.recording) return this.drop({ t: 'stop' });
        return this.wait('q', 'q', ctx);
      case '@':
        return this.wait('@', '@', ctx);
      case '/':
        return ctx.can('/') ? { t: 'search', back: false, count: this.take() } : this.locked('/');
      case '?':
        // `?` searches backward, as in Vim, once the Searchlight is found; before that it does nothing out here
        return ctx.can('?') ? { t: 'search', back: true, count: this.take() } : this.drop({ t: 'nosearch' });
      case 'Z':
        this.pending = 'Z';
        return this.drop(null);
      case 'n':
      case 'N':
        return ctx.can(tok) ? { t: 'next', reverse: tok === 'N', count: this.take() } : this.locked(tok);
      case '*':
      case '#':
        return ctx.can(tok) ? { t: 'star', back: tok === '#', count: this.take() } : this.locked(tok);
      case ';':
      case ',': {
        if (!ctx.can(tok)) return this.locked(tok);
        if (!this.lastFind) return this.drop({ t: 'bell' });
        const k = this.lastFind.key;
        // `,` seeks the other way
        return this.motion(tok === ',' ? (k === k.toLowerCase() ? k.toUpperCase() : k.toLowerCase()) : k, this.lastFind.arg, true);
      }
      case 'x':
        return this.drop(ctx.can('x') ? { t: 'slash' } : { t: 'locked', key: 'x' });
      case ':':
        return this.drop({ t: 'cmdline' });
      case '<CR>':
      case ' ':
        return this.drop({ t: 'interact' });
      case '<Left>':
      case '<Right>':
      case '<Up>':
      case '<Down>':
        return this.drop({ t: 'arrow' });
      default:
        return this.drop(EDIT_KEYS.has(tok) ? { t: 'edit', key: tok } : null);
    }
  }

  /** The key after a waiting one. */
  private finish(tok: string): WorldCmd | null {
    const p = this.pending;
    this.pending = '';
    if ('fFtT'.includes(p)) {
      // Esc (or any named key) cancels a seek
      if (tok.length !== 1) return this.drop(null);
      this.lastFind = { key: p, arg: tok };
      return this.motion(p, tok, false);
    }
    if (p === 'g') return tok === 'g' ? this.motion('gg', '', false) : this.drop({ t: 'bell' });
    if (p === 'Z') return this.drop(tok in QUITS ? { t: 'quit', save: QUITS[tok] } : tok === '<Esc>' ? null : { t: 'bell' });
    if (p === '@') {
      // the count before `@` plays the dance that many times
      if (tok === '@' || REGISTER.test(tok)) return { t: 'play', name: tok, count: this.take() };
      return this.drop(tok === '<Esc>' ? null : { t: 'bell' });
    }
    if (tok === '<Esc>') return this.drop(null);
    if (p === 'm') return this.drop(REGISTER.test(tok) ? { t: 'mark', name: tok } : { t: 'bell' });
    if (p === 'q') return this.drop(REGISTER.test(tok) ? { t: 'record', name: tok } : { t: 'bell' });
    return this.drop({ t: 'jump', name: tok });
  }

  private wait(tok: string, rune: string, ctx: KeyContext): WorldCmd | null {
    if (!ctx.can(rune)) return this.locked(rune);
    this.pending = tok;
    return null;
  }

  private motion(key: string, arg: string, again: boolean): WorldCmd {
    return { t: 'motion', key, arg, count: this.take(), again };
  }

  private locked(key: string): WorldCmd {
    return this.drop({ t: 'locked', key });
  }

  /** A command that takes no count: the digits typed before it are dropped. */
  private drop<C extends WorldCmd | null>(cmd: C): C {
    this.count = '';
    return cmd;
  }

  private take(): number {
    const n = Math.min(parseInt(this.count || '1', 10), 99);
    this.count = '';
    return n;
  }
}

/**
 * Split a script into the tokens the keyboard sends: one per character, with `<CR>`, `<Esc>`, `<BS>`
 * and the like kept whole. (`gg` is two `g` tokens, as typed.)
 */
export function tokens(script: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < script.length; ) {
    const m = script[i] === '<' ? /^<[A-Za-z][A-Za-z0-9-]*>/.exec(script.slice(i)) : null;
    const tok = m ? m[0] : script[i];
    out.push(tok);
    i += tok.length;
  }
  return out;
}
