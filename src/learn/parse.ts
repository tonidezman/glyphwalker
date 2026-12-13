/**
 * Reads a key log the way Vim would, command by command, and names the skills each command uses.
 *
 * Purely syntactic: it never sees the buffer, so it reads every command as if it worked (a `ci(` that
 * rang the bell is still read as a change followed by typed text). That is enough for the skill ledger
 * and the coach; rounds themselves are judged by the real engine.
 */
import { parseKeys } from '../vim/keys';
import { exSkills, patternSkills, until } from './cmdline';
import { isSkill } from './skills';

export type CommandKind = 'motion' | 'edit' | 'insert' | 'visual' | 'ex' | 'macro' | 'mark' | 'other';

/** What a command did, for skills that depend on the command before it (xp, yyp, n.). */
export type Effect = 'move' | 'search' | 'delete' | 'yank' | 'yankline' | 'change' | 'put' | 'dot' | 'number' | 'undo' | 'none';

export interface Command {
  /** Every token of the command: count, register, operator, motion, typed text and the key that ends it. */
  keys: string[];
  kind: CommandKind;
  effect: Effect;
  /** Taxonomy ids (src/learn/skills.ts). */
  skills: string[];
  /** How many leading keys are the command itself, before any typed text (Insert mode or a command line). */
  stem: number;
}

/** Split a key log (tokens, or Vim notation) into commands. */
export function parseCommands(keys: string | readonly string[]): Command[] {
  return new Parser(typeof keys === 'string' ? parseKeys(keys) : keys).run();
}

/** Every skill a key log uses, in order of first use. */
export function skillsOf(keys: string | readonly string[]): string[] {
  return [...new Set(parseCommands(keys).flatMap((c) => c.skills))];
}

/** Tags that are not key sequences. */
const TAG_SKILLS: Record<string, string[]> = {
  count: ['ct.motion'],
  v: ['vis.char'],
  V: ['vis.line'],
  '<C-v>': ['vis.block'],
  '/': ['se.search'],
  '?': ['se.search'],
  ':s': ['ex.sub'],
  ':%s': ['ex.range', 'ex.sub'],
  ':g': ['ex.global'],
  ':v': ['ex.global'],
  ':norm': ['ex.normal'],
  ':sort': ['ex.sort'],
  ':m': ['ex.move-copy'],
  ':t': ['ex.move-copy'],
  ':d': ['ex.lines'],
  ':j': ['ex.join-shift'],
};

/** Taxonomy ids for a Challenge.skills tag ('dw', 'ciw', 'count', ':s') or a taxonomy id itself. */
export function skillsOfTag(tag: string): string[] {
  if (isSkill(tag)) return [tag];
  if (tag in TAG_SKILLS) return TAG_SKILLS[tag];
  return skillsOf(tag.startsWith(':') ? tag + '<CR>' : tag);
}

/* ---------- tables ---------- */

const ESC = new Set(['<Esc>', '<C-[>', '<C-c>']);
const isCountStart = (t: string | undefined) => t !== undefined && t.length === 1 && t >= '1' && t <= '9';
const isDigit = (t: string | undefined) => t !== undefined && t.length === 1 && t >= '0' && t <= '9';

/** Motions and the skill each exercises (null: a real motion the ledger does not track, like H or Ctrl-D). */
const MOTION: Record<string, string | null> = {
  h: 'mo.hjkl', j: 'mo.hjkl', k: 'mo.hjkl', l: 'mo.hjkl',
  w: 'mo.word', b: 'mo.word', e: 'mo.word-end', W: 'mo.bigword', B: 'mo.bigword', E: 'mo.bigword',
  '0': 'mo.line-edge', $: 'mo.line-edge', '^': 'mo.first-nonblank',
  '+': 'mo.line-hop', '-': 'mo.line-hop', _: 'mo.line-hop', '<CR>': 'mo.line-hop', '<C-m>': 'mo.line-hop',
  G: 'mo.file-edge', '{': 'mo.paragraph', '}': 'mo.paragraph', '%': 'mo.match',
  ';': 'mo.find-repeat', ',': 'mo.find-repeat',
  n: 'se.next', N: 'se.next', '*': 'se.star', '#': 'se.star',
  ' ': null, '|': null, H: null, M: null, L: null, '(': null, ')': null, '<C-o>': null, '<Tab>': null, '<C-i>': null,
  '<BS>': null, '<C-h>': null, '<Left>': null, '<Right>': null, '<Up>': null, '<Down>': null, '<Home>': null, '<End>': null,
  '<C-d>': null, '<C-u>': null, '<C-f>': null, '<C-b>': null, '<C-n>': null, '<C-p>': null, '<C-j>': null,
};
/** `g` motions, by the key after the g. */
const G_MOTION: Record<string, string | null> = {
  g: 'mo.file-edge', e: 'mo.word-end', E: 'mo.bigword', _: 'mo.first-nonblank',
  '*': 'se.star', '#': 'se.star', n: 'dot.gn', N: 'dot.gn', j: null, k: null, ';': null, ',': null,
};
/** Motions that make an operator take whole lines or cross them (dj, dG, d}). */
const LINE_MOTIONS = new Set(['j', 'k', 'G', 'gg', '{', '}', '+', '-', '<CR>', '<C-m>', 'H', 'M', 'L', '<Up>', '<Down>', '<C-n>', '<C-p>', '<C-j>']);

type MotionClass = 'plain' | 'line' | 'find' | 'match' | 'search' | 'mark' | 'vmark' | 'gn';

interface Motion {
  name: string;
  skill: string | null;
  cls: MotionClass;
  /** Skills of a search pattern. */
  extra: string[];
  /** A search abandoned with Esc: nothing happened. */
  void?: boolean;
}

const OBJECTS: Record<string, string> = {
  W: 'to.bigword', p: 'to.paragraph', '"': 'to.quote', "'": 'to.quote', '`': 'to.quote',
  '(': 'to.paren', ')': 'to.paren', b: 'to.paren', '[': 'to.bracket', ']': 'to.bracket', '<': 'to.bracket', '>': 'to.bracket',
  '{': 'to.brace', '}': 'to.brace', B: 'to.brace', t: 'to.tag',
};
const objectSkill = (sel: string, o: string | undefined): string | null =>
  o === 'w' ? (sel === 'a' ? 'to.a-word' : 'to.word') : (o !== undefined && OBJECTS[o]) || null;

/** Operators and the skill of their plain form (dw, yw, >j). */
const OPERATOR: Record<string, string | null> = {
  d: 'op.delete', c: 'op.change', y: 'op.yank', '>': 'op.indent', '<': 'op.indent', '=': null, '!': null,
  'g~': 'cs.operator', gu: 'cs.operator', gU: 'cs.operator', 'g?': 'cs.rot13', gq: null, gw: null, 'g@': null, zf: null,
};
const G_OPERATORS = new Set(['~', 'u', 'U', '?', 'q', 'w', '@']);
/** dd and cc have skills of their own; yy, >> and gUU count as their operator. */
const DOUBLED: Record<string, string> = { d: 'op.delete-line', c: 'op.change-line' };
/** What an operator's target adds: dt, (op.find-target), dj (op.line-range), d'a (mk.operate). */
const TARGET: Partial<Record<MotionClass, string>> = {
  line: 'op.line-range', find: 'op.find-target', match: 'op.match-target', search: 'op.search-target',
  mark: 'mk.operate', vmark: 'mk.visual', gn: 'dot.gn',
};

function registerSkill(r: string | undefined): string | null {
  if (r === undefined) return null;
  if (/^[a-z]$/.test(r)) return 'reg.named';
  if (/^[A-Z]$/.test(r)) return 'reg.append';
  if (r === '0') return 'reg.yank0';
  if (/^[1-9-]$/.test(r)) return 'reg.numbered';
  if (r === '_') return 'reg.blackhole';
  if (r === ':' || r === '/' || r === '.') return 'reg.special';
  return null;
}

/** The first key of a command after its count and register. */
export function head(c: Command): string {
  const t = c.keys;
  let i = 0;
  for (;;) {
    if (t[i] === '"') i += 2;
    else if (isCountStart(t[i])) {
      i++;
      while (isDigit(t[i])) i++;
    } else return t[i] ?? '';
  }
}

const ANCHORS = new Set(['0', '^', '_', '$', 'I', 'A', 'f', 'F', 't', 'T', '/', '?', 'o', 'O']);

/** A macro that starts from a fixed point on its line and ends on the next line works wherever it is replayed. */
function robust(body: readonly Command[]): boolean {
  if (body.length < 2) return false;
  const last = body[body.length - 1];
  const next = last.effect === 'search' || (last.kind === 'motion' && /^\d*(j|\+|<CR>|<Down>|\})$/.test(last.keys.join('')));
  return next && ANCHORS.has(head(body[0]));
}

/** A change built for the dot: A or I, or an operator on a text object. */
const crafted = (s: string) => s === 'in.line-ends' || (s.startsWith('to.') && s !== 'to.nested');

/* ---------- the reader ---------- */

class Tokens {
  i = 0;
  constructor(readonly t: readonly string[]) {}
  get done() {
    return this.i >= this.t.length;
  }
  peek(): string | undefined {
    return this.t[this.i];
  }
  take(): string | undefined {
    return this.i < this.t.length ? this.t[this.i++] : undefined;
  }
}

type Visual = 'v' | 'V' | 'b';
interface Result {
  kind: CommandKind;
  effect: Effect;
}
const NOTHING: Result = { kind: 'other', effect: 'none' };

class Parser {
  private readonly out: Command[] = [];
  private readonly k: Tokens;
  /** The macro being recorded: its register and the index of its `q` command. */
  private recording: { reg: string; at: number } | null = null;
  private lastVisual: Visual = 'v';
  /** Skills of the command being read. */
  private sk = new Set<string>();
  /** Where the command's typed text starts, -1 while it has none. */
  private textAt = -1;

  constructor(tokens: readonly string[]) {
    this.k = new Tokens(tokens);
  }

  run(): Command[] {
    while (!this.k.done) {
      const start = this.k.i;
      this.sk = new Set();
      this.textAt = -1;
      const r = this.normal();
      const keys = this.k.t.slice(start, this.k.i);
      const stem = this.textAt < 0 ? keys.length : this.textAt - start;
      const cmd: Command = { keys, kind: r.kind, effect: r.effect, skills: [], stem };
      this.link(cmd);
      cmd.skills = [...this.sk];
      this.out.push(cmd);
    }
    return this.out;
  }

  private add(...ids: (string | null | undefined)[]) {
    for (const id of ids) if (id) this.sk.add(id);
  }

  /** Count and register, in either order ("a3dd and 3"add both work). */
  private prefix(): { count: boolean; reg: string | undefined } {
    const k = this.k;
    let count = false;
    let reg: string | undefined;
    for (;;) {
      if (k.peek() === '"') {
        k.take();
        reg = k.take();
      } else if (isCountStart(k.peek())) {
        k.take();
        while (isDigit(k.peek())) k.take();
        count = true;
      } else return { count, reg };
    }
  }

  /** One Normal-mode command. */
  private normal(): Result {
    const k = this.k;
    const { count, reg } = this.prefix();
    this.add(registerSkill(reg));
    const key = k.take();
    if (key === undefined) return reg ? { kind: 'edit', effect: 'none' } : NOTHING;
    if (ESC.has(key)) return NOTHING;
    if (key.length === 1 && key in OPERATOR) return this.operator(key, count);
    if (key === 'g' && G_OPERATORS.has(k.peek() ?? '')) return this.operator('g' + k.take(), count);
    if (key === 'z' && k.peek() === 'f') {
      k.take();
      return this.operator('zf', count);
    }
    if (key === 'g' && (k.peek() === 'n' || k.peek() === 'N')) {
      // gn on its own selects the next match in Visual mode
      k.take();
      return this.visual('v', ['dot.gn']);
    }
    const m = this.motion(key);
    if (m) {
      if (m.void) return NOTHING;
      const jump = count && (m.name === 'G' || m.name === 'gg');
      this.add(jump ? 'mo.goto-line' : m.skill, ...m.extra);
      if (count && !jump && m.name !== '%') this.add('ct.motion');
      return { kind: 'motion', effect: m.cls === 'search' ? 'search' : 'move' };
    }
    return this.command(key, count);
  }

  /** A motion whose first key is already read, with its argument; null when `key` starts no motion. */
  private motion(key: string): Motion | null {
    const k = this.k;
    const mo = (name: string, skill: string | null, cls: MotionClass, extra: string[] = []): Motion => ({ name, skill, cls, extra });
    if (key in MOTION) {
      const cls: MotionClass = LINE_MOTIONS.has(key)
        ? 'line'
        : key === ';' || key === ','
          ? 'find'
          : key === '%'
            ? 'match'
            : key === 'n' || key === 'N' || key === '*' || key === '#'
              ? 'search'
              : 'plain';
      return mo(key, MOTION[key], cls);
    }
    if (key === 'f' || key === 'F' || key === 't' || key === 'T') {
      k.take();
      return mo(key, key === 'f' || key === 'F' ? 'mo.find' : 'mo.till', 'find');
    }
    if (key === "'" || key === '`') return markMotion(key, k.take());
    if (key === '/' || key === '?') {
      const { ran, text } = this.cmdline();
      if (!ran) return { ...mo(key, null, 'plain'), void: true };
      const pat = text === null ? null : until(text, 0, key)[0];
      // the search itself counts even when an operator uses it (d/end<CR>)
      const extra = new Set([pat === '' ? 'se.reuse' : 'se.search']);
      if (pat) patternSkills(pat, extra);
      return mo(key, pat === '' ? 'se.reuse' : 'se.search', 'search', [...extra]);
    }
    if (key === '[' || key === ']') {
      k.take();
      return mo(key, null, 'plain');
    }
    if (key === 'g') {
      const g = k.peek();
      if (g !== undefined && g in G_MOTION) {
        k.take();
        const cls: MotionClass = g === 'g' ? 'line' : g === 'n' || g === 'N' ? 'gn' : g === '*' || g === '#' ? 'search' : 'plain';
        return mo('g' + g, G_MOTION[g], cls);
      }
      if (g === "'" || g === '`') {
        k.take();
        return markMotion(g, k.take());
      }
    }
    return null;
  }

  private operator(op: string, count: boolean): Result {
    const k = this.k;
    const inner = this.prefix();
    this.add(registerSkill(inner.reg));
    const counted = count || inner.count;
    let force = false;
    if (k.peek() === 'v' || k.peek() === 'V' || k.peek() === '<C-v>') {
      k.take();
      force = true;
    }
    const base = OPERATOR[op];
    const short = op[op.length - 1];
    const t = k.take();
    let target: string | null | undefined;
    let linewise = false;
    let object = false;
    let extra: string[] = [];
    const doubled = t !== undefined && (t === op || (op.length === 2 && (t === short || (t === op[0] && k.peek() === short))));
    if (doubled) {
      if (t !== op && t !== short) k.take();
      target = DOUBLED[op] ?? null;
      linewise = true;
    } else if (t === 'i' || t === 'a') {
      const o = k.take();
      target = objectSkill(t, o);
      object = true;
      linewise = o === 'p';
    } else if (t !== undefined) {
      const m = this.motion(t);
      if (!m || m.void) return NOTHING;
      target = TARGET[m.cls];
      extra = m.extra;
      linewise = m.cls === 'line' || (m.cls === 'mark' && m.name.startsWith("'"));
    }
    // d and c name the target when it has a skill of its own (dt, is op.find-target); other operators keep theirs too
    if (op === 'd' || op === 'c') this.add(doubled ? target : (target ?? base));
    else this.add(base, target);
    this.add(...extra);
    if (counted) this.add(object ? 'to.nested' : 'ct.operator');
    if (force) this.add('op.force');
    if (op === 'c' && t !== undefined) this.insertText();
    const effect: Effect = op === 'd' ? 'delete' : op === 'y' ? (linewise ? 'yankline' : 'yank') : 'change';
    return { kind: 'edit', effect };
  }

  /** Normal-mode commands that are neither operators nor motions. */
  private command(key: string, count: boolean): Result {
    const k = this.k;
    const edit = (skill: string | null, effect: Effect = 'change', countSkill: string | null = 'ct.operator'): Result => {
      this.add(skill);
      if (count) this.add(countSkill);
      return { kind: 'edit', effect };
    };
    const typing = (skill: string, kind: CommandKind, countSkill: string | null): Result => {
      this.add(skill);
      if (count) this.add(countSkill);
      this.insertText();
      return { kind, effect: 'change' };
    };
    switch (key) {
      case 'x':
      case 'X':
      case '<Del>':
        return edit('op.x', 'delete');
      case 'D':
        return edit('op.delete', 'delete');
      case 'Y':
        return edit('op.yank', 'yankline');
      case '~':
        return edit('cs.tilde');
      case 'J':
        return edit('jn.join');
      case 'p':
      case 'P':
        return edit('put.put', 'put', 'put.count');
      case 'u':
        return edit('un.undo', 'undo', 'un.chunks');
      case '<C-r>':
        return edit('un.redo', 'undo', 'un.chunks');
      case '.':
        return edit('dot.repeat', 'dot', 'dot.count');
      case '<C-a>':
      case '<C-x>':
        return edit(count ? 'num.count' : 'num.step', 'number', null);
      case '&':
        return edit('ex.sub-repeat');
      case 'r':
        k.take();
        return edit('op.replace');
      case 's':
        return typing('op.subst-char', 'edit', 'ct.operator');
      case 'S':
        return typing('op.change-line', 'edit', 'ct.operator');
      case 'C':
        return typing('op.change', 'edit', 'ct.operator');
      case 'R':
        return typing('op.overtype', 'edit', null);
      case 'i':
      case 'a':
        return typing('in.insert', 'insert', 'ct.insert');
      case 'I':
      case 'A':
        return typing('in.line-ends', 'insert', 'ct.insert');
      case 'o':
      case 'O':
        return typing('in.open', 'insert', 'ct.insert');
      case 'v':
        return this.visual('v');
      case 'V':
        return this.visual('V');
      case '<C-v>':
      case '<C-q>':
        return this.visual('b');
      case ':':
        return this.exCommand(count, false);
      case 'm':
        k.take();
        this.add('mk.set-jump');
        return { kind: 'mark', effect: 'none' };
      case 'q':
        return this.record();
      case '@':
        return this.play(count);
      case 'z':
      case 'Z':
        k.take();
        return NOTHING;
      case 'g':
        return this.gCommand(count);
      default:
        return NOTHING;
    }
  }

  private gCommand(count: boolean): Result {
    const k = this.k;
    switch (k.take()) {
      case 'J':
        this.add('jn.raw', count ? 'ct.operator' : null);
        return { kind: 'edit', effect: 'change' };
      case 'i':
        this.add('mk.last-insert');
        this.insertText();
        return { kind: 'insert', effect: 'change' };
      case 'I':
        this.add('in.line-ends', count ? 'ct.insert' : null);
        this.insertText();
        return { kind: 'insert', effect: 'change' };
      case 'v':
        return this.visual(this.lastVisual, ['vis.reselect']);
      case 'p':
      case 'P':
        this.add('put.put', 'put.count');
        return { kind: 'edit', effect: 'put' };
      case '&':
        this.add('ex.sub-repeat');
        return { kind: 'edit', effect: 'change' };
      case 'r':
        k.take();
        this.add('op.replace');
        return { kind: 'edit', effect: 'change' };
      case 'R':
        this.add('op.overtype');
        this.insertText();
        return { kind: 'edit', effect: 'change' };
      default:
        return NOTHING;
    }
  }

  /** `q{reg}` starts recording and a later `q` ends it. */
  private record(): Result {
    if (this.recording) {
      if (robust(this.out.slice(this.recording.at + 1))) this.add('mac.robust');
      this.recording = null;
      return { kind: 'macro', effect: 'none' };
    }
    const reg = this.k.take();
    if (reg !== undefined && !/^[a-zA-Z0-9"]$/.test(reg)) return NOTHING; // q: and q/ open windows the game lacks
    this.add(reg !== undefined && /^[A-Z]$/.test(reg) ? 'mac.edit' : 'mac.record');
    if (reg !== undefined) this.recording = { reg: reg.toLowerCase(), at: this.out.length };
    return { kind: 'macro', effect: 'none' };
  }

  private play(count: boolean): Result {
    const reg = this.k.take();
    if (reg === ':') this.add('ex.sub-repeat');
    else if (reg === '@') this.add('mac.repeat');
    else {
      this.add('mac.record', count ? 'mac.repeat' : null);
      if (reg !== undefined && this.recording?.reg === reg.toLowerCase()) this.add('mac.recursive');
    }
    return { kind: 'macro', effect: 'change' };
  }

  /** A selection, from the key that starts it to the edit that ends it. Cancelled selections teach nothing. */
  private visual(mode: Visual, initial: string[] = []): Result {
    const k = this.k;
    const outer = this.sk;
    this.sk = new Set(initial);
    let cur = mode;
    const end = (effect: Effect, keep: boolean): Result => {
      if (keep) {
        outer.add(cur === 'v' ? 'vis.char' : cur === 'V' ? 'vis.line' : 'vis.block');
        for (const s of this.sk) outer.add(s);
      }
      this.sk = outer;
      this.lastVisual = cur;
      return { kind: 'visual', effect };
    };
    for (;;) {
      const { count, reg } = this.prefix();
      this.add(registerSkill(reg));
      const t = k.take();
      if (t === undefined || ESC.has(t)) return end('none', false);
      if (t === 'v' || t === 'V' || t === '<C-v>' || t === '<C-q>') {
        const m: Visual = t === 'v' ? 'v' : t === 'V' ? 'V' : 'b';
        if (m === cur) return end('none', false);
        cur = m;
        continue;
      }
      if (t === 'o' || t === 'O') {
        this.add('vis.other-end');
        continue;
      }
      if (t === 'i' || t === 'a') {
        this.add('vis.object', objectSkill(t, k.take()), count ? 'to.nested' : null);
        continue;
      }
      if (t === 'g') {
        const g = k.peek();
        if (g === 'v') {
          k.take();
          this.add('vis.reselect');
          continue;
        }
        if (g === '~' || g === 'u' || g === 'U' || g === '?') {
          k.take();
          this.add(g === '?' ? 'cs.rot13' : 'cs.operator');
          return end('change', true);
        }
        if (g === 'J') {
          k.take();
          this.add('jn.raw');
          return end('change', true);
        }
        if (g === '<C-a>' || g === '<C-x>') {
          k.take();
          this.add('num.sequence');
          return end('number', true);
        }
      }
      const effect = this.visualEdit(t, count, cur);
      if (effect) return end(effect, true);
      const m = this.motion(t);
      if (m && !m.void) {
        this.add(m.skill, ...m.extra);
        if (count) this.add('ct.motion');
      }
    }
  }

  /** An edit that ends a selection, or null when `t` is not one. */
  private visualEdit(t: string, count: boolean, cur: Visual): Effect | null {
    switch (t) {
      case 'd':
      case 'x':
      case 'X':
      case 'D':
      case '<Del>':
        return 'delete';
      case 'y':
      case 'Y':
        return cur === 'V' || t === 'Y' ? 'yankline' : 'yank';
      case 'c':
      case 's':
      case 'C':
      case 'S':
      case 'R':
      case 'I':
      case 'A':
        this.insertText();
        return 'change';
      case '>':
      case '<':
        this.add('op.indent', count ? 'ct.operator' : null);
        return 'change';
      case '~':
      case 'u':
      case 'U':
        this.add('vis.ops');
        return 'change';
      case 'J':
        this.add('vis.ops', 'jn.join');
        return 'change';
      case 'r':
        this.k.take();
        this.add('vis.ops');
        return 'change';
      case 'p':
      case 'P':
        this.add('reg.visual-put');
        return 'put';
      case ':':
        this.exCommand(false, true);
        return 'change';
      case '<C-a>':
      case '<C-x>':
        this.add(count ? 'num.count' : 'num.step');
        return 'number';
      case '=':
        return 'change';
      case '!':
        this.cmdline();
        return 'change';
      default:
        return null;
    }
  }

  /** Insert or Replace mode, up to the key that leaves it. */
  private insertText(): void {
    const k = this.k;
    if (this.textAt < 0) this.textAt = k.i;
    for (;;) {
      const t = k.take();
      if (t === undefined) return;
      if (ESC.has(t)) {
        if (t === '<C-[>') this.add('in.escape');
        return;
      }
      if (t === '<C-r>') {
        let r = k.take();
        if (r === '<C-r>' || r === '<C-o>' || r === '<C-p>') r = k.take();
        if (r !== undefined) this.add('reg.insert-paste', r === ':' || r === '/' || r === '.' ? 'reg.special' : null);
      } else if (t === '<C-w>' || t === '<C-u>' || t === '<C-h>') this.add('in.erase');
      else if (t === '<C-o>') this.normal(); // one Normal-mode command, then back to typing
      else if (t === '<C-v>' || t === '<C-q>') k.take();
      else if (t === '<C-k>') {
        k.take();
        k.take();
      }
    }
  }

  /** Text typed on a command line; `ran` is false when Esc (or the end of the log) abandons it. */
  private cmdline(): { ran: boolean; text: string | null } {
    const k = this.k;
    if (this.textAt < 0) this.textAt = k.i;
    let text = '';
    let known = true;
    for (;;) {
      const t = k.take();
      if (t === undefined || ESC.has(t)) return { ran: false, text: null };
      if (t === '<CR>' || t === '<C-m>' || t === '<C-j>') return { ran: true, text: known ? text : null };
      if (t === '<BS>' || t === '<C-h>') {
        if (!text && known) return { ran: false, text: null };
        text = text.slice(0, -1);
      } else if (t === '<C-w>') {
        this.add('ex.cmdline-keys');
        text = text.replace(/(\w+|[^\w\s]+)?\s*$/, '');
      } else if (t === '<C-u>') {
        this.add('ex.cmdline-keys');
        text = '';
      } else if (t === '<C-r>') {
        let r = k.take();
        if (r === '<C-r>' || r === '<C-o>' || r === '<C-p>') r = k.take();
        this.add('ex.cmdline-keys', r === '<C-w>' || r === '<C-a>' || r === ':' || r === '/' || r === '.' ? 'reg.special' : null);
        text += '\u0001'; // stands in for the register's unknown contents
      } else if (t === '<C-v>' || t === '<C-q>') {
        const c = k.take();
        if (c !== undefined) text += c.length === 1 ? c : '\u0001';
      } else if (t === '<Up>' || t === '<Down>' || t === '<C-p>' || t === '<C-n>') {
        this.add('ex.cmdline-keys');
        known = false;
      } else if (t === '<Left>' || t === '<Right>' || t === '<Home>' || t === '<End>' || t === '<C-b>' || t === '<C-e>') known = false;
      else if (t === '<Tab>') text += '\t';
      else if (!(t.length > 1 && t.startsWith('<'))) text += t;
    }
  }

  private exCommand(count: boolean, fromVisual: boolean): Result {
    const { ran, text } = this.cmdline();
    if (!ran) return { kind: 'ex', effect: 'none' };
    if (count) this.add('ex.cmdline-keys');
    if (fromVisual) this.add('vis.ex');
    let effect: Effect = 'change';
    if (text !== null) effect = exSkills((count ? '.,.+1' : '') + text, this.sk, fromVisual, parseCommands);
    return { kind: 'ex', effect };
  }

  /** Skills that depend on the commands before: xp, yyp, j., n., yyp<C-a>. */
  private link(cmd: Command) {
    const out = this.out;
    const prev = out[out.length - 1];
    let i = out.length - 1;
    while (i >= 0 && (out[i].effect === 'move' || out[i].effect === 'search')) i--;
    const moved = i < out.length - 1;
    const before = out[i];
    if (cmd.effect === 'put' && cmd.kind !== 'visual' && before) {
      if (before.effect === 'delete') this.add('put.swap');
      else if (before.effect === 'yankline' && !moved) this.add('put.dup');
      else if ((before.effect === 'yank' || before.effect === 'yankline') && moved) this.add('put.linewise');
    }
    if (cmd.effect === 'dot' && prev) {
      if (prev.effect === 'move' || prev.effect === 'search') {
        this.add('dot.move-repeat', prev.effect === 'search' ? 'dot.search-formula' : null);
        const change = findLast(out, (c) => c.effect === 'change' || c.effect === 'delete' || c.effect === 'put' || c.effect === 'number');
        if (change?.skills.some(crafted)) this.add('dot.craft');
      }
      if (prev.kind === 'visual' && prev.effect !== 'none') this.add('dot.count');
    }
    if (cmd.effect === 'number' && prev) {
      const body = this.recording ? out.slice(this.recording.at + 1) : [];
      if (prev.effect === 'put' || body.some((c) => c.effect === 'put')) this.add('num.sequence');
    }
  }
}

function findLast<T>(list: readonly T[], f: (x: T) => boolean): T | undefined {
  for (let i = list.length - 1; i >= 0; i--) if (f(list[i])) return list[i];
  return undefined;
}

function markMotion(key: string, m: string | undefined): Motion {
  const name = key + (m ?? '');
  if (m === '<' || m === '>') return { name, skill: 'mk.visual', cls: 'vmark', extra: [] };
  if (m === '`' || m === "'") return { name, skill: 'mk.context', cls: 'mark', extra: [] };
  return { name, skill: m === undefined || /^[a-zA-Z]$/.test(m) ? 'mk.set-jump' : null, cls: 'mark', extra: [] };
}
