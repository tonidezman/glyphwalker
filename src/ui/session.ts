import { audio } from '../audio';
import { Vim, type FeedResult, type Pos } from '../vim';

/**
 * A Vim buffer plus the bookkeeping the game modes share: a key log for display,
 * sound feedback, and not charging the player for host commands like `:hint`.
 */
export class EditSession {
  vim: Vim;
  log: string[] = [];
  /** Undo and redo commands typed (`u`, `U`, Ctrl-R, `:undo`, `:redo`): a clean round has none. */
  undos = 0;
  /** Keys that rang the bell (a failed command). */
  bells = 0;
  /** Keys the last `feed()` handed back (a free host command such as `:hint`), else 0. */
  refunded = 0;
  private ignored = 0;
  /** Keys spent on earlier attempts that still count (battles keep counting across `:e!`). */
  private spent = 0;
  /**
   * The `:` command line now open: where its keys start, and the buffer when it opened. `counted`: a count came
   * first (`3:` opens `:.,.+2`), so it is never a free host command, though a refused one is still withdrawn.
   */
  private cmd: { start: number; logStart: number; counted: boolean; text: string; row: number; col: number } | null = null;

  /**
   * `freeEsc`: an Esc in Normal mode with nothing pending, a no-op in Vim typed out of habit, is neither charged nor
   * logged (a battle's par and budgets forgive it; golf, where every keystroke is the score, does not).
   */
  constructor(
    private text: string,
    private cursor: Pos,
    private readonly = false,
    private opts: { freeEsc?: boolean } = {},
  ) {
    this.vim = new Vim({ text, cursor, readonly });
  }

  /** Keystrokes that count toward par. */
  get keys() {
    return this.spent + this.vim.keyCount - this.ignored;
  }

  /**
   * Keys typed into a `:` command line that is still open. They are settled when it runs (a host command such as
   * `:hint` turns out free), so a counter shows `keys - cmdKeys` meanwhile, and the status line shows the command
   * itself, as Vim's command line does.
   */
  get cmdKeys(): number {
    return this.cmd && this.vim.mode === 'cmdline' ? this.vim.keyCount - this.cmd.start : 0;
  }

  /** The key log without an open command line's keys. */
  get settledLog(): readonly string[] {
    return this.cmd && this.vim.mode === 'cmdline' ? this.log.slice(0, this.cmd.logStart) : this.log;
  }

  /**
   * Close the `:` command line now open without running it, as Ctrl-C does, and hand back every key typed on it
   * (the `:` included; a count typed before it, in Normal mode, stays paid): they neither count nor stay in the log.
   * For a line a battle's rule refuses as it runs (an echo's `:s`, a heist's `:put`): the refusal costs a bell, never
   * the keys. Returns the keys handed back (0 when no `:` line was open). A `q` recording keeps what was typed, as
   * Vim's does, ending in the Ctrl-C that closed it.
   */
  withdrawCmdline(): number {
    const c = this.cmd;
    const v = this.vim;
    if (!c || v.mode !== 'cmdline') return 0;
    const typed = v.keyCount - c.start;
    // a Ctrl-V or Ctrl-R still waiting for its key takes the first Ctrl-C as that key
    for (let i = 0; i < 4 && v.mode === 'cmdline'; i++) v.feed('<C-c>');
    // the line's keys, and the Ctrl-C that closed it (the player never typed that one)
    this.ignored += v.keyCount - c.start;
    this.log.length = c.logStart;
    this.cmd = null;
    return typed;
  }

  /** Back to the starting buffer. With `keepCount`, the keys already spent still count. */
  restart(keepCount = false) {
    this.spent = keepCount ? this.keys : 0;
    this.vim = new Vim({ text: this.text, cursor: this.cursor, readonly: this.readonly });
    if (!keepCount) {
      this.log = [];
      this.undos = 0;
      this.bells = 0;
    }
    this.ignored = 0;
    this.cmd = null;
  }

  feed(tok: string): FeedResult {
    const v = this.vim;
    const before = v.mode;
    if (before !== 'cmdline' && before !== 'insert' && tok === ':' && /^\d*$/.test(v.pending)) {
      this.cmd = { start: v.keyCount, logStart: this.log.length, counted: v.pending !== '', text: v.getText(), row: v.cursor.row, col: v.cursor.col };
    }
    if (isUndo(v, tok)) this.undos++;
    // for the sounds: a `q` recording starting, and a macro (`@a`, `3@a`, `@@`) running
    const recBefore = v.recording;
    const pendBefore = v.pending;
    // the command line as typed, in case this key runs it
    const line = before === 'cmdline' ? v.cmdline : null;
    const reflex = !!this.opts.freeEsc && before === 'normal' && tok === '<Esc>' && v.pending === '' && !v.resumesInsert;
    const res = v.feed(tok);
    if (reflex && !res.changed && !res.bell && v.mode === 'normal') {
      this.ignored++;
      this.refunded = 0;
      audio.sfx('type', { volume: 0.4 });
      return res;
    }
    this.log.push(tok);
    if (res.bell) this.bells++;
    // A host command (`:hint`, `:e!`, `:q`) is free, but only when it is the whole command line and the line
    // changed nothing. `:s/a/b/|zz`, `:norm ...` or `:y a|zz` do real work (an edit, a move, a register, a
    // pattern) and then hand back an unknown command: the engine reports only that tail, so they are paid for.
    this.refunded = 0;
    const c = this.cmd;
    if (res.ex !== null && c && !c.counted && line !== null && hostText(line) === res.ex && v.getText() === c.text && v.cursor.row === c.row && v.cursor.col === c.col) {
      this.refunded = v.keyCount - c.start;
      this.ignored += this.refunded;
      this.log.length = c.logStart;
    }
    if (v.mode !== 'cmdline') this.cmd = null;
    if (res.bell) audio.sfx('bell');
    else if (recBefore === null && v.recording !== null) audio.sfx('record');
    else if (/^\d*@$/.test(pendBefore) && v.pending === '') audio.sfx('replay');
    else if (v.mode !== before && v.mode === 'insert') audio.sfx('modeInsert');
    else if (v.mode !== before && before === 'insert') audio.sfx('modeNormal');
    else audio.sfx('type');
    return res;
  }
}

/** A `:` line as the engine hands it back to the host when it runs nothing itself (Vim.cmdline includes the `:`). */
const hostText = (cmdline: string) => cmdline.replace(/^[ \t:]+/, '').trim();

/** Is `tok` about to run an undo or redo? (In Visual mode `u` lowercases; after an operator it is a motion.) */
function isUndo(v: Vim, tok: string): boolean {
  if (v.mode === 'normal') return (tok === 'u' || tok === 'U' || tok === '<C-r>') && /^\d*$/.test(v.pending);
  if (v.mode === 'cmdline' && tok === '<CR>') return /^:\s*(u|un|und|undo|red|redo)!?\s*$/.test(v.cmdline ?? '');
  return false;
}
