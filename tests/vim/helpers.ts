import { expect } from 'vitest';
import { Vim, type FeedResult } from '../../src/vim';

export interface RunResult {
  vim: Vim;
  text: string;
  lines: string[];
  /** [row, col] */
  cursor: [number, number];
  mode: string;
  result: FeedResult;
}

/** Feed `keys` (Vim notation) to a fresh buffer. Lines may be given as an array. */
export function run(text: string | string[], keys: string, cursor: [number, number] = [0, 0]): RunResult {
  const vim = new Vim({
    text: Array.isArray(text) ? text.join('\n') : text,
    cursor: { row: cursor[0], col: cursor[1] },
  });
  const result = vim.feedKeys(keys);
  return {
    vim,
    text: vim.getText(),
    lines: [...vim.lines],
    cursor: [vim.cursor.row, vim.cursor.col],
    mode: vim.mode,
    result,
  };
}

/** Buffer lines after the keys. */
export function edit(text: string | string[], keys: string, cursor: [number, number] = [0, 0]): string[] {
  return run(text, keys, cursor).lines;
}

/** Cursor [row, col] after the keys. */
export function move(text: string | string[], keys: string, cursor: [number, number] = [0, 0]): [number, number] {
  return run(text, keys, cursor).cursor;
}

/**
 * A case recorded from Vim 9.1 (`vim -u DEFAULTS` with `sw=2 et`): start buffer,
 * keys, start cursor, then the buffer and cursor Vim ended with.
 */
export type VimRow = [string | string[], string, [number, number], string | string[], [number, number]];

/** The engine must end exactly where Vim did. */
export function expectLikeVim([text, keys, cursor, lines, end]: VimRow): void {
  const r = run(text, keys, cursor);
  expect({ lines: r.lines, cursor: r.cursor }).toEqual({ lines: Array.isArray(lines) ? lines : [lines], cursor: end });
}
