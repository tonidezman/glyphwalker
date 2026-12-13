import { clamp, el, esc } from '../core/util';
import type { Pos, Vim } from '../vim';

/** Which characters of `a` and `b` belong to their longest common subsequence. */
export function lcsMask(a: string, b: string): { a: boolean[]; b: boolean[] } {
  const ka = new Array<boolean>(a.length).fill(false);
  const kb = new Array<boolean>(b.length).fill(false);
  // a common prefix and suffix always belong to some longest common subsequence, so a long file with one
  // fault only needs the table for the few characters around it
  let pre = 0;
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) ka[pre] = kb[pre++] = true;
  let suf = 0;
  while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) {
    suf++;
    ka[a.length - suf] = kb[b.length - suf] = true;
  }
  const n = a.length - pre - suf;
  const m = b.length - pre - suf;
  const w = m + 1;
  const dp = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i * w + j] = a[pre + i] === b[pre + j] ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
    }
  }
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[pre + i] === b[pre + j]) {
      ka[pre + i++] = true;
      kb[pre + j++] = true;
    } else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) i++;
    else j++;
  }
  return { a: ka, b: kb };
}

const MODE_LABEL: Record<string, string> = {
  normal: 'NORMAL',
  insert: 'INSERT',
  visual: 'VISUAL',
  vline: 'V-LINE',
  vblock: 'V-BLOCK',
  cmdline: 'COMMAND',
};

/** Rows an editor shows before it scrolls (a long buffer shows a window that follows the cursor). */
export const EDITOR_ROWS = 16;
/** Rows of context kept above and below the cursor, like Vim's 'scrolloff'. */
export const SCROLL_OFF = 3;

/**
 * The first visible row of a window `rows` tall after the cursor moved to `cursor`, starting from `top`.
 * The window moves as little as it can to keep `off` rows of context, but a jump of half a screen or more
 * past the edge recentres the cursor line, as Vim does after `G`, `gg` or a search.
 */
export function viewTop(top: number, cursor: number, total: number, rows: number, off = SCROLL_OFF): number {
  if (total <= rows) return 0;
  const so = Math.min(off, Math.floor((rows - 1) / 2));
  const max = total - rows;
  let t = clamp(top, 0, max);
  const above = t + so - cursor;
  const below = cursor - (t + rows - 1 - so);
  if (above > 0) t = above >= rows / 2 ? cursor - Math.floor(rows / 2) : t - above;
  else if (below > 0) t = below >= rows / 2 ? cursor - Math.floor(rows / 2) : t + below;
  return clamp(t, 0, max);
}

/** Columns of context kept left and right of the cursor when a long line scrolls sideways, like 'sidescrolloff'. */
export const SIDE_OFF = 4;

/**
 * The first visible column of a window `cols` wide after the cursor moved to column `col`, starting from `left`,
 * as Vim scrolls a long line with 'nowrap': the window moves as little as it can to keep `off` columns of context,
 * a jump of half a window or more recentres the cursor, and it never scrolls past `width` (the widest line's
 * cells, a cell after its end included). A text that fits never scrolls.
 */
export function viewLeft(left: number, col: number, width: number, cols: number, off = SIDE_OFF): number {
  if (width <= cols) return 0;
  const so = Math.min(off, Math.floor((cols - 1) / 2));
  const max = width - cols;
  let l = clamp(left, 0, max);
  const before = l + so - col;
  const after = col - (l + cols - 1 - so);
  if (before > 0) l = before >= cols / 2 ? col - Math.floor(cols / 2) : l - before;
  else if (after > 0) l = after >= cols / 2 ? col - Math.floor(cols / 2) : l + after;
  return clamp(l, 0, max);
}

/**
 * Classes for a line `len` long shown from column `left`, `cols` wide: `more-l` / `more-r` where text is cut off on
 * that side, and `<name>-l` / `<name>-r` where a column `hit` finds (a fault, a goal) is among the hidden ones.
 */
function cut(len: number, left: number, cols: number, marks: readonly (readonly [string, (c: number) => boolean])[] = []): string {
  let cls = '';
  const side = (from: number, to: number, s: 'l' | 'r') => {
    cls += ` more-${s}`;
    for (const [name, hit] of marks) {
      for (let c = from; c < to; c++) {
        if (hit(c)) {
          cls += ` ${name}-${s}`;
          break;
        }
      }
    }
  };
  if (left > 0 && len > 0) side(0, Math.min(left, len), 'l');
  if (len > left + cols) side(left + cols, len, 'r');
  return cls;
}

/** One character as Vim shows it: control characters in dimmed caret notation (NUL is ^@, DEL is ^?). */
function ch(c: string) {
  if (c === ' ') return ' ';
  const code = c.charCodeAt(0);
  if (c !== '\t' && (code < 0x20 || code === 0x7f)) return `<span class="ctl">^${code === 0x7f ? '?' : String.fromCharCode(code + 64)}</span>`;
  return esc(c);
}

/**
 * A window onto a static text: `rows` lines around row `focus` (default: every line), with or without line numbers,
 * and `cols` columns from column `left` (default: whole lines), so a goal pane can follow its editor sideways.
 */
export interface StaticView {
  rows?: number;
  focus?: number;
  /** The first row to show, in place of the rows around `focus` (a goal pane kept in step with its editor). */
  top?: number;
  /** Show line numbers (default true). Without them a hidden part is marked with ⋮ in the gutter. */
  numbers?: boolean;
  left?: number;
  cols?: number;
}

/** The rows `[first, last)` of a text of `len` lines that `staticLines` shows for `view`. */
export function staticWindow(len: number, view?: StaticView): [number, number] {
  const rows = view?.rows;
  if (rows === undefined) return [0, len];
  const first = clamp(view?.top ?? (view?.focus ?? 0) - Math.floor(rows / 2), 0, Math.max(0, len - rows));
  return [first, Math.min(len, first + rows)];
}

/** Render static text (the goal pane). `miss[i]` marks characters the player still has to produce. */
export function staticLines(text: string, miss?: boolean[], view?: StaticView): string {
  const all = text.split('\n');
  const [first, last] = staticWindow(all.length, view);
  const numbers = view?.numbers ?? true;
  const cols = view?.cols ?? Infinity;
  // the editor's columns, but never scrolled past this text's own widest line (a cell after its end included, as
  // the editor counts it): a shorter goal stays whole beside a buffer scrolled far to the right
  let widest = 0;
  for (let r = first; r < last; r++) widest = Math.max(widest, Array.from(all[r]).length);
  const left = clamp(view?.left ?? 0, 0, Math.max(0, widest + 1 - cols));
  let k = 0;
  for (let r = 0; r < first; r++) k += all[r].length + 1;
  let out = '';
  for (let row = first; row < last; row++) {
    const line = Array.from(all[row]);
    let html = '';
    for (let c = left; c < Math.min(line.length, left + cols); c++) {
      html += miss && miss[k + c] ? `<span class="c need">${ch(line[c])}</span>` : `<span class="c">${ch(line[c])}</span>`;
    }
    const at = k;
    const side = cut(line.length, left, cols, miss ? [['mark', (c) => !!miss[at + c]]] : []);
    k += line.length + 1; // and the newline
    const hidden = (row === first && first > 0) || (row === last - 1 && last < all.length);
    const no = numbers ? String(row + 1) : hidden ? '⋮' : '';
    out += `<div class="line${side}"><span class="no">${no}</span><span class="tx">${html || '<span class="c"> </span>'}</span></div>`;
  }
  return out;
}

export interface EditorOpts {
  /** Highlight what differs from this text. */
  target?: string;
  /** A cell to mark as the thing to reach. */
  goal?: Pos | null;
  /** More cells to mark the same way (a boss file's weak points). */
  goals?: readonly Pos[];
  /** Rows to show before scrolling, for this render only (default: the view's `rows`). */
  rows?: number;
}

/** A little terminal-window view of a Vim engine. Purely presentational. */
export class EditorView {
  readonly el = el('div', 'editor');
  private body = el('div', 'ed-body');
  private status = el('div', 'ed-status');
  private titleEl: HTMLElement;
  /** First visible row of a buffer longer than the window. */
  private top = 0;
  /** First visible column, when a line is wider than the pane ('nowrap' with 'sidescroll', as in Vim). */
  private left = 0;
  /** Columns the pane shows, as last measured (Infinity until laid out). */
  private cols = Infinity;

  /** `rows`: how many lines show before the view scrolls with the cursor. */
  constructor(
    title: string,
    public rows = EDITOR_ROWS,
  ) {
    const bar = el('div', 'ed-title', `<span class="dots"><i></i><i></i><i></i></span>`);
    this.titleEl = el('span', 'name', esc(title));
    bar.appendChild(this.titleEl);
    this.el.append(bar, this.body, this.status);
  }

  setTitle(t: string) {
    this.titleEl.textContent = t;
  }

  /** Forget the scroll position (a new buffer starts at its top left). */
  resetScroll() {
    this.top = 0;
    this.left = 0;
  }

  /** The first row now shown (a buffer longer than the window scrolls): a goal pane can keep in step with it. */
  get firstRow(): number {
    return this.top;
  }

  /** The columns now shown (`cols` is Infinity until the pane is laid out): a goal pane can show the same ones. */
  get window(): { left: number; cols: number } {
    return { left: this.left, cols: this.cols };
  }

  /** How many columns of text fit the pane as it is laid out now (Infinity when it is not laid out). */
  columns(): number {
    const tx = this.body.querySelector('.line .tx');
    // nothing drawn yet, or no layout to ask (a stand-in DOM under test): no sideways window
    if (!tx?.getBoundingClientRect || !this.body.getBoundingClientRect) return Infinity;
    // a plain cell is one column (a control character shows two, a tab more): the narrowest of the first few
    let w = Infinity;
    const cells = this.body.querySelectorAll('.line .c');
    for (let i = 0; i < Math.min(cells.length, 12); i++) {
      const cw = cells[i].getBoundingClientRect().width;
      if (cw > 0) w = Math.min(w, cw);
    }
    const room = this.body.getBoundingClientRect().right - tx.getBoundingClientRect().left;
    return w < Infinity && room > 0 ? Math.max(1, Math.floor(room / w + 0.02)) : Infinity;
  }

  /** Returns the goal-pane mask (which target characters are still missing) when a target is given. */
  render(vim: Vim, opts: EditorOpts = {}): boolean[] | undefined {
    const lines = vim.lines;
    const cur = vim.cursor;
    const mode = vim.mode;
    let bad: boolean[] | undefined;
    let need: boolean[] | undefined;
    if (opts.target !== undefined) {
      const m = lcsMask(vim.getText(), opts.target);
      bad = m.a.map((k) => !k);
      need = m.b.map((k) => !k);
    }
    const rows = opts.rows ?? this.rows;
    this.top = viewTop(this.top, cur.row, lines.length, rows);
    const first = this.top;
    const last = Math.min(lines.length, first + rows);
    // the widest visible line, and a cell after its end for an Insert-mode cursor
    let width = 1;
    for (let r = first; r < last; r++) width = Math.max(width, lines[r].length + 1);
    // the engine's exact [start, end) columns per row cover every Visual mode: a block's ragged `$` edge,
    // rows that end before the block, and tabs
    const ranges = new Map<number, { start: number; end: number }>();
    for (const s of vim.selectionRanges()) ranges.set(s.row, s);
    const inSel = (r: number, c: number) => {
      const s = ranges.get(r);
      if (!s) return false;
      // an empty line inside a charwise or linewise selection shows one selected cell, as in Vim
      if (s.start === s.end) return mode !== 'vblock' && c === 0 && lines[r].length === 0;
      return c >= s.start && c < s.end;
    };
    // 'hlsearch': every match of the last search pattern, on the visible rows (the engine searches only those)
    const hits = new Set<number>();
    for (const m of vim.searchMatches(first, last)) {
      for (let c = m.col; c < m.col + m.length; c++) hits.add(m.row * 100000 + c);
    }
    const goals = opts.goal ? [opts.goal, ...(opts.goals ?? [])] : (opts.goals ?? []);
    const isGoal = (r: number, c: number) => goals.some((g) => g.row === r && g.col === c);
    const insertish = mode === 'insert';
    let start = 0;
    for (let r = 0; r < first; r++) start += lines[r].length + 1;
    const draw = () => {
      const left = this.left;
      const end = left + this.cols;
      let k = start;
      let html = '';
      for (let r = first; r < last; r++) {
        const line = lines[r];
        let row = '';
        const len = line.length;
        for (let c = left; c <= len && c < end; c++) {
          const isCur = r === cur.row && c === cur.col;
          if (c === len && !(isCur || (len === 0 && inSel(r, 0)) || isGoal(r, c))) break;
          let cls = 'c';
          if (c < len && bad && bad[k + c]) cls += ' bad';
          if (c < len && hits.has(r * 100000 + c)) cls += ' hl';
          if (inSel(r, c)) cls += ' sel';
          if (isGoal(r, c)) cls += ' goal';
          if (isCur) cls += insertish ? ' cur ins' : mode === 'cmdline' ? ' cur idle' : ' cur';
          row += `<span class="${cls}">${c < len ? ch(line[c]) : ' '}</span>`;
        }
        // text cut off by the window is marked on that side, brighter where a fault or a goal is hidden there
        const at = k;
        const side = cut(len, left, this.cols, [
          ['mark', (c) => !!bad?.[at + c]],
          ['goal', (c) => isGoal(r, c)],
        ]);
        k += len + 1;
        html += `<div class="line${r === cur.row ? ' cl' : ''}${side}"><span class="no">${r + 1}</span><span class="tx">${row || '<span class="c"> </span>'}</span></div>`;
      }
      if (lines.length > rows) {
        const goalOff = goals.some((g) => g.row < first) ? ' up' : goals.some((g) => g.row >= last) ? ' down' : '';
        html += `<div class="ed-thumb" style="top:${(first / lines.length) * 100}%;height:${(rows / lines.length) * 100}%"></div>`;
        if (goalOff) html += `<div class="ed-offscreen${goalOff}"></div>`;
      }
      this.body.innerHTML = html;
    };
    this.body.classList.toggle('scrolls', lines.length > rows);
    // a line wider than the pane scrolls sideways with the cursor; the pane's width is measured once drawn, and
    // drawn again if that changes what shows (the first time, or after a resize or a change of text size)
    this.left = viewLeft(this.left, cur.col, width, this.cols);
    draw();
    const cols = this.columns();
    if (cols !== this.cols) {
      const was = this.left;
      const before = this.cols;
      this.cols = cols;
      this.left = viewLeft(this.left, cur.col, width, cols);
      if (this.left !== was || width > Math.min(before, cols)) draw();
    }

    if (mode === 'cmdline') {
      this.status.innerHTML = `<span class="cmdline">${esc(vim.cmdline ?? '')}<span class="caret"></span></span>`;
    } else {
      const rec = vim.recording;
      // one Normal command typed after Insert-mode CTRL-O: Vim shows "-- (insert) --" until Insert resumes
      const base = MODE_LABEL[mode] ?? mode.toUpperCase();
      const label = vim.resumesInsert ? (mode === 'normal' ? '(INSERT)' : `(INSERT) ${base}`) : base;
      this.status.innerHTML = `
        <span class="mode ${mode}">${label}</span>
        ${rec ? `<span class="rec">recording @${esc(rec)}</span>` : ''}
        <span class="msg">${esc(vim.message)}</span>
        <span class="spacer"></span>
        <span class="showcmd">${esc(vim.pending)}</span>
        <span class="pos">${cur.row + 1}:${cur.col + 1}</span>`;
    }
    return need;
  }

  pulse(cls: 'shake' | 'ok' | 'hurt') {
    this.el.classList.remove('shake', 'ok', 'hurt');
    void this.el.offsetWidth;
    this.el.classList.add(cls);
  }
}
