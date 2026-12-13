import { describe, expect, it } from 'vitest';
import { RULE_CARDS, ruleHole, ruleRowId } from '../src/golf/club';
import { HOLES, holeById, type Hole } from '../src/golf/holes';
import { medalFor, medalLine } from '../src/golf/medals';
import { KeyGuard, playUnder, runsNormal, type PolicyId } from '../src/golf/policy';
import { playableRuleHoles, ruleRowCleared, ruleRowOpen } from '../src/golf/progress';
import { parseKeys, Vim } from '../src/vim';

/** Replays keys as the scene does: the guard first, then the buffer. */
function replayUnder(policy: PolicyId, h: Hole, keys: string) {
  const guard = new KeyGuard(policy, { text: h.start, cursor: h.cursor });
  const v = new Vim({ text: h.start, cursor: h.cursor });
  const toks = parseKeys(keys);
  let bells = 0;
  let finishedAt = -1;
  let refused: string | null = null;
  toks.forEach((t, i) => {
    if (refused !== null) return;
    const why = guard.check(t);
    if (why !== null) {
      refused = `${t} at ${i}: ${why}`;
      return;
    }
    if (v.feed(t).bell) bells++;
    guard.push(t);
    if (finishedAt < 0 && v.mode === 'normal' && v.getText() === h.target) finishedAt = i + 1;
  });
  return { refused, text: v.getText(), mode: v.mode, bells, finishedAt, length: toks.length };
}

describe('Club Rules rows replay under their rule', () => {
  for (const card of RULE_CARDS) {
    for (const row of card.rows) {
      const h = ruleHole(card, row);
      for (const [kind, keys] of [
        ['rule par', row.solution],
        ['naive', row.naive],
      ] as const) {
        it(`${card.id} · ${row.hole} ${kind}: ${keys}`, () => {
          const r = replayUnder(card.policy, h, keys);
          expect(r.refused).toBeNull();
          expect(r.text).toBe(h.target);
          expect(r.mode).toBe('normal');
          expect(r.bells).toBe(0);
          expect(r.finishedAt).toBe(r.length);
        });
      }
      it(`${card.id} · ${row.hole}: the hole's own par breaks the rule`, () => {
        expect(playUnder(card.policy, { text: h.start, cursor: h.cursor }, holeById(row.hole).solution).refused).not.toBeNull();
      });
    }
  }
});

describe('Club Rules content', () => {
  it('eight cards, each with five rows of real holes, every policy used once', () => {
    expect(RULE_CARDS).toHaveLength(8);
    expect(new Set(RULE_CARDS.map((c) => c.id)).size).toBe(8);
    expect(new Set(RULE_CARDS.map((c) => c.policy)).size).toBe(8);
    for (const c of RULE_CARDS) {
      expect(c.rows, c.id).toHaveLength(5);
      expect(new Set(c.rows.map((r) => r.hole)).size, c.id).toBe(5);
      expect(c.name && c.rule && c.theme, c.id).toBeTruthy();
      for (const r of c.rows) expect(HOLES.some((h) => h.id === r.hole), `${c.id} ${r.hole}`).toBe(true);
    }
  });

  it('rule rows score under ids of their own, apart from the holes', () => {
    const ids = RULE_CARDS.flatMap((c) => c.rows.map((r) => ruleRowId(c, r)));
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(HOLES.some((h) => h.id === id)).toBe(false);
  });

  it('every row has room for silver, and keeps the base hole buffers', () => {
    for (const c of RULE_CARDS) {
      for (const r of c.rows) {
        const h = ruleHole(c, r);
        const base = holeById(r.hole);
        const l = medalLine(h);
        expect(l.naive, h.id).toBeGreaterThanOrEqual(l.par + 2);
        expect(l.ace, h.id).toBeNull();
        expect(medalFor(l.par, l)).toBe('gold');
        expect([h.start, h.target, h.cursor]).toEqual([base.start, base.target, base.cursor]);
        expect(h.hint.length, h.id).toBeGreaterThan(0);
      }
    }
  });
});

describe('rule rows open with their hole', () => {
  const card = RULE_CARDS[0];
  const row = card.rows[0];
  const base = holeById(row.hole);
  const gold = { [base.id]: medalLine(base).par };

  it('a row is locked until its hole is cleared under the clear rule', () => {
    expect(ruleRowOpen(row, {}, 'any')).toBe(false);
    expect(ruleRowOpen(row, gold, 'gold')).toBe(true);
    expect(ruleRowOpen(row, { [base.id]: medalLine(base).naive }, 'gold')).toBe(false);
    expect(playableRuleHoles(card, gold, 'gold').map((h) => h.id)).toEqual([ruleRowId(card, row)]);
  });

  it('a row is cleared by its own medal line, not the hole', () => {
    const id = ruleRowId(card, row);
    const l = medalLine(ruleHole(card, row));
    expect(ruleRowCleared(card, row, gold, 'any')).toBe(false);
    expect(ruleRowCleared(card, row, { [id]: l.par }, 'gold')).toBe(true);
    expect(ruleRowCleared(card, row, { [id]: l.par + 1 }, 'gold')).toBe(false);
  });
});

describe('the key guard', () => {
  const start = { text: 'alpha beta gamma\ndelta epsilon\nzeta eta theta\niota kappa' };
  const cases: [PolicyId, string, number | null][] = [
    // h j k l as motions, never as text or arguments
    ['no-hjkl', 'j', 0],
    ['no-hjkl', 'dj', 1],
    ['no-hjkl', 'cjx<Esc>', 1],
    ['no-hjkl', 'vj', 1],
    ['no-hjkl', 'gj', 1],
    ['no-hjkl', ' ', 0],
    ['no-hjkl', '<Down>', 0],
    // the control keys the engine reads as j, k and backspace
    ['no-hjkl', '<C-n>', 0],
    ['no-hjkl', '<C-j>', 0],
    ['no-hjkl', '+<C-p>', 1],
    ['no-hjkl', 'w<C-h>', 1],
    ['no-hjkl', 'd<C-n>', 1],
    ['no-hjkl', 'fl', null],
    ['no-hjkl', 'rj', null],
    ['no-hjkl', '"jyy', null],
    ['no-hjkl', 'ijk<Esc>', null],
    ['no-hjkl', ':s/a/j/<CR>', null],
    ['no-hjkl', ':norm j<CR>', 7],
    // Insert and Replace mode, however they are entered
    ['no-insert', 'ix<Esc>', 0],
    ['no-insert', 'Rx<Esc>', 0],
    ['no-insert', 'cw', 1],
    ['no-insert', 'vc', 1],
    ['no-insert', 'yyp', null],
    ['no-insert', ':s/a/b/<CR>', null],
    // counts, but not registers, arguments or line numbers
    ['no-counts', '3j', 0],
    ['no-counts', 'd3w', 1],
    ['no-counts', '""3p', 2],
    ['no-counts', 'v3j', 1],
    ['no-counts', '"1p', null],
    ['no-counts', 'f3', null],
    ['no-counts', 'r3', null],
    ['no-counts', '0', null],
    ['no-counts', ':3<CR>', null],
    // one command line, host commands aside
    ['one-line', 'j', 0],
    ['one-line', 'x', 0],
    ['one-line', ':s/a/b/<CR>', null],
    ['one-line', ':s/a/b/|s/e/f/<CR>', null],
    ['one-line', ':norm x<CR>', null],
    ['one-line', ':hint<CR>:s/a/b/<CR>', null],
    ['one-line', ':s/a/b/<CR>:s/b/c/<CR>', 15],
    // CTRL-J and CTRL-M run a command line as Enter does
    ['one-line', ':s/a/b/<C-j>:s/b/c/<C-m>', 15],
    // x and X as commands
    ['no-x', 'x', 0],
    ['no-x', '3x', 1],
    ['no-x', 'X', 0],
    ['no-x', 'vx', 1],
    ['no-x', 'fx', null],
    ['no-x', '"xyy', null],
    ['no-x', 'dl', null],
    // the dot command
    ['no-dot', 'x.', 1],
    ['no-dot', 'x3.', 2],
    ['no-dot', 'f.', null],
    ['no-dot', 'i.<Esc>', null],
    ['no-dot', ':g/a/norm .<CR>', 11],
    // :normal however the engine reads it: after a range, with a bang, chained, as :g's command (any delimiter)
    ['no-hjkl', ':.norm j<CR>', 8],
    ['no-hjkl', ':%norm j<CR>', 8],
    ['no-hjkl', ':norm!j<CR>', 7],
    ['no-hjkl', ':normal!j<CR>', 9],
    ['no-insert', ':%norm Ahi<CR>', 10],
    ['no-insert', ':1norm Ahi<CR>', 10],
    ['no-insert', ':norm!Ahi<CR>', 9],
    ['no-insert', ':1,3norm Ahi<CR>', 12],
    ['no-x', ':%norm x<CR>', 8],
    ['no-x', '::norm x<CR>', 8],
    ['no-x', ':?a?norm x<CR>', 10],
    ['no-x', ':/eta/,$norm x<CR>', 14],
    ['no-x', 'Vj:norm x<CR>', 9],
    ['no-x', ':g#a#norm x<CR>', 11],
    ['no-x', ':g!/a/norm x<CR>', 12],
    ['no-x', ':g/p/.norm x<CR>', 12],
    ['no-x', ':s/a/b/|norm x<CR>', 14],
    ['no-x', ':g/a/s/a/b/|norm x<CR>', 18],
    ['no-dot', ':%norm .<CR>', 8],
    ['no-counts', ':.norm 3x<CR>', 9],
    ['no-x', ':norm x<C-j>', 7],
    ['no-x', ':norm x<C-m>', 7],
    // ...and not where the engine reads something else
    ['no-x', ':s/norm /x/<CR>', null],
    ['no-x', ':normx<CR>', null],
    ['no-x', ':nor x<CR>', null],
    ['no-x', ':%norm x', null],
    ['one-line', ':%norm x<CR>', null],
    // command line only: moving, searching, selecting, yanking and marking are free, every change is a : command
    ['ex-only', 'x', 0],
    ['ex-only', 'dw', 1],
    ['ex-only', 'wdd', 2],
    ['ex-only', 'ix<Esc>', 0],
    ['ex-only', 'A', 0],
    ['ex-only', 'yyp', 2],
    ['ex-only', 'J', 0],
    ['ex-only', '~', 0],
    ['ex-only', 'Vjd', 2],
    ['ex-only', 'Vj>', 2],
    ['ex-only', '<C-v>jIx<Esc>', 2],
    ['ex-only', ':s/a/b/<CR>j&', 9],
    ['ex-only', 'Vj:d<CR>', null],
    ['ex-only', 'Vj:s/a/b/<CR>', null],
    ['ex-only', 'wjw/eta<CR>nNma`ayiw', null],
    ['ex-only', ':s/a/b/<CR>j@:', null],
    ['ex-only', ':m$<CR>:1t.<CR>:2d<CR>', null],
    ['ex-only', ':%norm x<CR>', 8],
    ['ex-only', ':g/a/norm x<CR>', 11],
    // no Visual mode, however it is entered
    ['no-visual', 'v', 0],
    ['no-visual', 'V', 0],
    ['no-visual', '<C-v>', 0],
    ['no-visual', 'wviw', 1],
    ['no-visual', '/eta<CR>gn', 6],
    ['no-visual', 'dvj', null],
    ['no-visual', 'yy3p', null],
    ['no-visual', ':2,3s/a/b/<CR>', null],
    ['no-visual', 'iv<Esc>', null],
    ['no-visual', 'fv', null],
    ['no-visual', ':norm v<CR>', 7],
  ];
  for (const [policy, keys, at] of cases) {
    it(`${policy}: ${keys} ${at === null ? 'is allowed' : `is refused at key ${at}`}`, () => {
      const r = playUnder(policy, start, keys);
      expect(r.refused?.at ?? null).toBe(at);
      if (r.refused) expect(r.refused.why.length).toBeGreaterThan(0);
    });
  }

  it('a refused key leaves the buffer untouched, and the guard follows on from there', () => {
    const g = new KeyGuard('no-x', start);
    const v = new Vim({ text: start.text });
    for (const t of parseKeys('wx')) {
      if (g.check(t) !== null) continue;
      v.feed(t);
      g.push(t);
    }
    expect(v.getText()).toBe(start.text);
    expect(g.check('d')).toBeNull();
  });

  it('reads a command line as the engine does: :normal is spotted wherever it runs, and only there', () => {
    const runs = [
      'norm x', 'normal x', 'norma! x', 'norm!x', 'norm', '  norm x', '::norm x', ':: norm x', '%norm x', '.norm x', '$norm x', '1norm x',
      '2,3norm x', '1;+1norm x', '.,.+2norm x', '/eta/norm x', '?a?norm x', '/a/,/eta/norm x', "'<,'>norm x", '.-1,.norm x', '1 , 2 norm x',
      's/a/b/|norm x', 's#a#b#g|norm x', 'sub/a/b/|norm x', 's/a/b/|s/b/c/|norm x', 'g/a/norm x', 'g!/eta/norm x', 'v/eta/norm x', 'g#a#norm x',
      'g/a/.norm x', 'g/a/s/a/b/|norm x', 'g/a/g/e/norm x', 'd|norm x', '1d|norm x', 'nohl|norm x',
    ];
    const never = [
      's/norm /x/', 's/a/norm x/', 'g/norm x/d', 'normx', 'nor x', 'no x', 'd', '%s/a/b/g', 'g/a/d', 'g/a/s/a/b/', 's/a/b/', 's/a/b/norm x',
      '&&|norm x', 'echo "norm x"', '3', '/norm/', 'g/a/', 'v/x/s/a/b/',
    ];
    const text = 'alpha beta gamma\ndelta epsilon\nzeta eta theta\niota kappa';
    /** The engine's own answer: did its :normal run? (a test-only peek at a private method) */
    const engineRuns = (line: string): boolean => {
      const v = new Vim({ text, cursor: { row: 1, col: 0 } });
      const engine = v as unknown as { exNormal: (...a: unknown[]) => void };
      const real = engine.exNormal.bind(v);
      let ran = false;
      engine.exNormal = (...a) => {
        ran = true;
        real(...a);
      };
      for (const t of parseKeys('Vj<Esc>gg')) v.feed(t);
      for (const t of [':', ...Array.from(line), '<CR>']) v.feed(t);
      return ran;
    };
    for (const line of runs) {
      expect(engineRuns(line), `the engine runs :normal in ${line}`).toBe(true);
      expect(runsNormal(`:${line}`), line).toBe(true);
    }
    for (const line of never) {
      expect(engineRuns(line), `the engine runs no :normal in ${line}`).toBe(false);
      expect(runsNormal(`:${line}`), line).toBe(false);
    }
  });
});
