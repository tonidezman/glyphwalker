/**
 * The Tally Crab's rule: the same Normal-mode command a third time in a row is refused, so a count has to do
 * the repeating (`jjj` is refused at the third `j`: type `3j`; `dd dd dd` at the third: type `3dd`).
 * A command is every key from one idle Normal (or Visual) state to the next, count included, so `3j3j3j` is
 * refused too: `9j`. Commands that pass through Insert or Command-line mode, and cancelled ones, never count.
 * A key that does another's job is fed as that key (the round passes Space as `l`, Ctrl-N as `j`; see seals.ts).
 */
import type { Vim } from '../../vim';
import { inCommandMode } from './seals';

/** How many identical commands in a row are allowed. */
export const TALLY_LIMIT = 2;

export class Tally {
  /** Keys of the command being typed. */
  private keys: string[] = [];
  /** The command being typed has stayed in Normal or Visual mode. */
  private plain = true;
  private last = '';
  private run = 0;

  /** The command `tok` would complete when that makes it a third in a row (the rule refuses it), else null. */
  refuses(vim: Vim, tok: string): string | null {
    if (this.run < TALLY_LIMIT || !this.plain || !inCommandMode(vim)) return null;
    const cmd = [...this.keys, tok].join('');
    return cmd === this.last ? cmd : null;
  }

  /** Record a key the engine has just processed. */
  after(vim: Vim, tok: string) {
    this.keys.push(tok);
    if (!inCommandMode(vim)) this.plain = false;
    if (!inCommandMode(vim) || vim.pending !== '') return;
    const cmd = this.keys.join('');
    if (!this.plain) {
      this.last = '';
      this.run = 0;
    } else if (tok !== '<Esc>') {
      this.run = cmd === this.last ? this.run + 1 : 1;
      this.last = cmd;
    }
    this.keys = [];
    this.plain = true;
  }

  reset() {
    this.keys = [];
    this.plain = true;
    this.last = '';
    this.run = 0;
  }
}

export const tallyMessage = (cmd: string) => `The Tally Crab counts: ${cmd} a third time in a row is refused. Type a count instead.`;
