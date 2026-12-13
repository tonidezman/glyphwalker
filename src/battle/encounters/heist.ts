/**
 * The Cipher Owl's heist rule: it snatches the unnamed register, so a put (`p`, `P`, `gp`, `]p` ...) is refused
 * unless it names another register (`"ap`, `"Ap`, `"0p`, `"1p` ...), and so is `<C-r>"` in Insert or
 * Command-line mode (`<C-r><C-o>"` and the other literal spellings too), `:put` without a register, and a put typed
 * for you by `:normal` or a macro. Keys typed as arguments (`fp`, `rp`) and plain typed text are never refused.
 */
import type { Vim } from '../../vim';
import { exAbbrev, inCommandMode, runsRefused, type ExCommand, type KeyRule } from './seals';

/** What may come before a put: a count, a register, a count again, then `g`, `[` or `]`. Anything else makes `p` an argument. */
const PUT_PREFIX = /^\d*(?:"([\s\S]))?\d*[g[\]]?$/;

/** After Ctrl-R these keys still wait for the register's name (they insert it literally). */
const LITERALLY: ReadonlySet<string> = new Set(['<C-r>', '<C-o>', '<C-p>']);

/** Would `tok` put from the unnamed register? */
export function heistRefuses(vim: Vim, tok: string): boolean {
  if ((tok !== 'p' && tok !== 'P') || !inCommandMode(vim)) return false;
  const m = PUT_PREFIX.exec(vim.pending);
  if (!m) return false;
  return m[1] === undefined || m[1] === '"';
}

/** The rule over a whole round: puts, the register name typed after `<C-r>`, `:put`, `:normal` and macros. */
export class Heist implements KeyRule {
  /** Ctrl-R was typed in Insert or Command-line mode, so the next key names a register. */
  private naming = false;

  /** Is `tok` refused, alone or for what it runs (a `:` line, a macro)? */
  refuses(vim: Vim, tok: string): boolean {
    return this.refusesKey(vim, tok) || runsRefused(() => new Heist(), vim, tok);
  }

  refusesKey(vim: Vim, tok: string): boolean {
    return this.naming ? tok === '"' : heistRefuses(vim, tok);
  }

  /** `:put` from the unnamed register. */
  refusesEx(c: ExCommand): boolean {
    if (!exAbbrev(c.name, 'put', 2)) return false;
    const reg = c.arg.trim();
    return reg === '' || reg === '"';
  }

  /** Record a key the engine has just processed. */
  after(vim: Vim, tok: string) {
    this.naming = (tok === '<C-r>' || (this.naming && LITERALLY.has(tok))) && (vim.mode === 'insert' || vim.mode === 'cmdline');
  }
}

export const HEIST_MESSAGE = 'The Cipher Owl snatched the unnamed register. Name another to put from: "ap, "0p ...';
