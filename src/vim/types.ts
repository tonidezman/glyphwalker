export interface Pos {
  row: number;
  col: number;
}

/** `vblock` is blockwise Visual mode (CTRL-V). */
export type VimMode = 'normal' | 'insert' | 'visual' | 'vline' | 'vblock' | 'cmdline';

export interface VimOptions {
  /** Buffer content, lines separated by \n (a trailing \n is NOT an extra line). */
  text: string;
  /** Default {row:0,col:0}; clamped to a valid position. */
  cursor?: Pos;
  /** Refuse (with bell) anything that would modify the buffer or enter insert mode. */
  readonly?: boolean;
  /** Width used by `>` / `<` (spaces, always expanded). Default 2. */
  shiftwidth?: number;
  /** Called with every completed command (see CommandEvent); also settable later as `vim.onCommand`. */
  onCommand?: (e: CommandEvent) => void;
}

/** What sort of command a CommandEvent reports. */
export type CommandKind = 'motion' | 'operator' | 'insert' | 'ex' | 'visual' | 'macro' | 'other';

/**
 * One completed command, as typed. Every key fed belongs to exactly one event:
 * a command that enters Insert mode completes at its <Esc> (or Insert-mode
 * CTRL-O), a command line when it is executed or abandoned. Commands run by a
 * macro, by "." or by :normal are part of the command that ran them.
 */
export interface CommandEvent {
  /** The keys of the command, including any Insert-mode or command-line keys. */
  keys: string[];
  kind: CommandKind;
  /**
   * Canonical name, without count, register or character argument and with
   * aliases folded: 'w', 'f', 'dw', 'ciw', 'ci(', 'dd', 'x', 'A', '.', 'u',
   * '@q', 'qa', 'v_d', 'v_iw', ':s', ':g', ':normal', ':range', '<Esc>'.
   * Text typed in Insert mode after a CTRL-O command reports as 'i' (or 'R').
   */
  name: string;
  /** The buffer text differs from before the command. */
  changed: boolean;
  /** The count typed before the command (or before its operator), if any. */
  count: number | null;
  /** The register named with ", if any. */
  register: string | null;
  /** The command, or a key typed during it, rang the bell. */
  bell: boolean;
}

export interface FeedResult {
  /** Buffer text differs from before this key. */
  changed: boolean;
  /** Key was invalid / the command failed. */
  bell: boolean;
  /** An ex command the engine does not handle itself (trimmed, no leading ':'). */
  ex: string | null;
}

/** How a motion delimits text for an operator. */
export type MotionType = 'ex' | 'in' | 'line';
