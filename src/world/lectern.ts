/**
 * A lectern: a script room's stones opened to the real Vim engine, behind the lectern's rules (script.ts). The
 * scene loads this module the first time the hero steps up to one, so the engine only comes with the Undertext.
 */
import { Vim, type VimMode } from '../vim';
import { judgeKey, readEx, type RoomDef } from './script';

/** What a key typed at a lectern came to. */
export type LecternOutcome =
  | { kind: 'ok'; changed: boolean; bell: boolean; message: string }
  /** Esc in Normal mode, `:q`, `:wq`, `ZZ`: the hero steps back. */
  | { kind: 'leave' }
  /** A command the world answers (`:w`, `:help`, `:map` ...), or one nobody knows (the scene says E492). */
  | { kind: 'world'; cmd: string }
  /** A rune not found yet. */
  | { kind: 'locked'; rune: string }
  /** A rune found, but this lectern does not answer to it. */
  | { kind: 'deaf'; rune: string }
  | { kind: 'refused'; why: string }
  /** `:e!`: every stone back as the room was found (or as it was before the Overwriter came). */
  | { kind: 'restored' };

/** The engine's text for a list of lines (a trailing empty line is a line, so the newline at the end keeps it). */
const textOf = (lines: readonly string[]) => `${lines.join('\n')}\n`;

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((l, i) => l === b[i]);

export class Lectern {
  readonly vim: Vim;

  /**
   * `lines`: the room as it stands. A room found already deleted (it has `disk`) and still as found opens with that
   * deletion as its last change, so `u` brings the stones back, as it would in Vim.
   */
  constructor(
    readonly def: RoomDef,
    lines: readonly string[],
    private can: (rune: string) => boolean,
  ) {
    if (def.disk && same(lines, def.text)) {
      this.vim = new Vim({ text: textOf(def.disk) });
      this.vim.feedKeys(':%d<CR>');
    } else this.vim = new Vim({ text: textOf(lines) });
  }

  get lines(): string[] {
    return this.vim.lines.slice();
  }

  get mode(): VimMode {
    return this.vim.mode;
  }

  /** The stones as `:e!` brings them back. */
  get original(): string[] {
    return this.def.disk ?? this.def.text;
  }

  key(tok: string): LecternOutcome {
    const v = this.vim;
    if (v.mode === 'cmdline' && (tok === '<CR>' || tok === '<C-m>' || tok === '<C-j>')) return this.runLine();
    const verdict = judgeKey(v.mode, v.pending, tok);
    if (verdict.kind === 'leave') return verdict;
    if (verdict.kind === 'refuse') return { kind: 'refused', why: verdict.why };
    if (verdict.kind === 'rune') {
      const blocked = this.runeBlock(verdict.rune);
      if (blocked) return blocked;
    }
    return this.feed(tok);
  }

  /** `:e!`. */
  restore() {
    this.vim.reset(textOf(this.original));
  }

  private runeBlock(rune: string): LecternOutcome | null {
    if (!this.can(rune)) return { kind: 'locked', rune };
    if (!this.def.runes.includes(rune)) return { kind: 'deaf', rune };
    return null;
  }

  private feed(tok: string): LecternOutcome {
    const r = this.vim.feed(tok);
    // ZZ and ZQ reach the world as `:x` and `:q!`
    if (r.ex !== null) return this.world(r.ex);
    return { kind: 'ok', changed: r.changed, bell: r.bell, message: this.vim.message };
  }

  /** Enter on the command line: a search runs, an ex command is judged first. */
  private runLine(): LecternOutcome {
    const line = this.vim.cmdline ?? '';
    if (line.startsWith('/') || line.startsWith('?')) return this.feed('<CR>');
    if (!line.startsWith(':')) {
      this.vim.feed('<Esc>');
      return { kind: 'refused', why: 'A lectern does not evaluate expressions.' };
    }
    const verdict = readEx(line.slice(1));
    if (verdict.kind === 'refuse') {
      this.vim.feed('<Esc>');
      return { kind: 'refused', why: verdict.why };
    }
    if (verdict.kind === 'world') {
      this.vim.feed('<Esc>');
      return this.world(verdict.cmd);
    }
    // every command chained on the line answers to this lectern, or none of them runs
    const parts = verdict.parts ?? [{ text: line.slice(1), outer: verdict.outer }];
    for (const part of parts) {
      const blocked = part.outer ? this.runeBlock(part.outer) : null;
      if (blocked) {
        this.vim.feed('<Esc>');
        return blocked;
      }
    }
    const missing = verdict.nested.find((r) => !this.can(r));
    if (missing) {
      this.vim.feed('<Esc>');
      return { kind: 'locked', rune: missing };
    }
    const insist = this.def.insist;
    if (insist && parts.some((p) => p.outer && !insist.pattern.test(p.text))) {
      this.vim.feed('<Esc>');
      return { kind: 'refused', why: insist.why };
    }
    return this.feed('<CR>');
  }

  /** A command for the world: leaving and restoring are the lectern's own. */
  private world(cmd: string): LecternOutcome {
    if (/^(q|qu|qui|quit|wq|x|xi|xit|exi|exit)!?$/.test(cmd)) return { kind: 'leave' };
    if (/^(e|ed|edi|edit)!?$/.test(cmd)) {
      if (!cmd.endsWith('!') && !same(this.vim.lines, this.original)) {
        return { kind: 'ok', changed: false, bell: true, message: 'E37: No write since last change (add ! to override)' };
      }
      this.restore();
      return { kind: 'restored' };
    }
    return { kind: 'world', cmd };
  }
}
