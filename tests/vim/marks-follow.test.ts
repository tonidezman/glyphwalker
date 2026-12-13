import { describe, expect, it } from 'vitest';
import { type VimRow, expectLikeVim, run } from './helpers';

// Each VimRow was recorded by feeding the same keys to Vim 9.1 (vim -u DEFAULTS, sw=2 et).

// Lowercase marks move with their line and vanish with it; A-Z marks, '< '>, the
// jump list and the change list move to the next line instead; `[ and `] stay
// put (Vim's mark_adjust()). Undo puts back the marks saved with the change,
// and a joined line's marks move onto the line it joined.
const MARKS: VimRow[] = [
    [['a1', 'b2', 'c3', 'd4', 'e5'], '2jlmaggdd\'a', [0,0], ['b2', 'c3', 'd4', 'e5'], [1,0]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], '2jlmaggdd`a', [0,0], ['b2', 'c3', 'd4', 'e5'], [1,1]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], '2jlmaggO<Esc>`a', [0,0], ['', 'a1', 'b2', 'c3', 'd4', 'e5'], [3,1]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], '2jlmadd`a', [0,0], ['a1', 'b2', 'd4', 'e5'], [2,0]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], '2jlmAdd`A', [0,0], ['a1', 'b2', 'd4', 'e5'], [2,1]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], 'jlvjyggO<Esc>`>', [0,0], ['', 'a1', 'b2', 'c3', 'd4', 'e5'], [3,1]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], 'jlvjyggO<Esc>gvd', [0,0], ['', 'a1', 'b', 'd4', 'e5'], [2,0]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], '2jix<Esc>ggdd`^', [0,0], ['b2', 'xc3', 'd4', 'e5'], [1,1]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], '2jix<Esc>ggddgiy<Esc>', [0,0], ['b2', 'xyc3', 'd4', 'e5'], [1,1]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], '2jix<Esc>3Gddgg`^', [0,0], ['a1', 'b2', 'd4', 'e5'], [0,0]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], '2jix<Esc>3Gddgggiy<Esc>', [0,0], ['ya1', 'b2', 'd4', 'e5'], [0,0]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], '3Gggjdd``', [0,0], ['a1', 'c3', 'd4', 'e5'], [1,0]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], '3GggOx<Esc>``', [0,0], ['x', 'a1', 'b2', 'c3', 'd4', 'e5'], [3,0]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], '3Gggjjddk``', [0,0], ['a1', 'b2', 'd4', 'e5'], [1,0]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], '2jlmaggddu`a', [0,0], ['a1', 'b2', 'c3', 'd4', 'e5'], [2,1]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], '2jlmaddu`a', [0,0], ['a1', 'b2', 'c3', 'd4', 'e5'], [2,1]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], '2jlmaddggu`a', [0,0], ['a1', 'b2', 'c3', 'd4', 'e5'], [2,1]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], '2jlmaddu<C-r>`a', [0,0], ['a1', 'b2', 'd4', 'e5'], [2,0]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], 'jyiw2jddu`[', [0,0], ['a1', 'b2', 'c3', 'd4', 'e5'], [3,0]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], 'jlvjyGddu`<', [0,0], ['a1', 'b2', 'c3', 'd4', 'e5'], [1,1]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], 'jjmajjddk`a', [0,0], ['a1', 'b2', 'c3', 'd4'], [2,0]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], 'jjmaggyy2p`a', [0,0], ['a1', 'a1', 'a1', 'b2', 'c3', 'd4', 'e5'], [4,0]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], 'jjma:1d<CR>`a', [0,0], ['b2', 'c3', 'd4', 'e5'], [1,0]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], 'jjma:1,2d<CR>\'a', [0,0], ['c3', 'd4', 'e5'], [0,0]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], 'jjmagg:t$<CR>`a', [0,0], ['a1', 'b2', 'c3', 'd4', 'e5', 'a1'], [2,0]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], 'jjma:m0<CR>`a', [0,0], ['c3', 'a1', 'b2', 'd4', 'e5'], [0,0]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], 'jjma:1m$<CR>`a', [0,0], ['b2', 'c3', 'd4', 'e5', 'a1'], [1,0]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], 'jjmA:2,3d<CR>`A', [0,0], ['a1', 'd4', 'e5'], [1,0]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], 'jjmagg:sort<CR>`a', [0,0], ['a1', 'b2', 'c3', 'd4', 'e5'], [2,0]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], 'jjmaGdgg`a', [0,0], '', [0,0]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], 'jjmaggdG`a', [0,0], '', [0,0]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], '`]', [0,0], ['a1', 'b2', 'c3', 'd4', 'e5'], [4,0]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], 'G`[', [0,0], ['a1', 'b2', 'c3', 'd4', 'e5'], [0,0]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], 'jmakJ`a', [0,0], ['a1 b2', 'c3', 'd4', 'e5'], [0,3]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], 'jlmakJ`a', [0,0], ['a1 b2', 'c3', 'd4', 'e5'], [0,4]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], 'jjmagg3J`a', [0,0], ['a1 b2 c3', 'd4', 'e5'], [0,6]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], 'jma0kgJ`a', [0,0], ['a1b2', 'c3', 'd4', 'e5'], [0,2]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], 'jjlmakkdj`a', [0,0], ['c3', 'd4', 'e5'], [0,1]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], 'jmaI<BS><Esc>`a', [0,0], ['a1b2', 'c3', 'd4', 'e5'], [0,2]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], 'lmaA<Del><Esc>`a', [0,0], ['a1b2', 'c3', 'd4', 'e5'], [0,1]],
    [['a1', 'b2', 'c3', 'd4', 'e5'], 'jlmakld/e<CR>`a', [0,0], ['a', 'e5'], [0,0]],
    [['abc', '  def x'], 'jwmakJ`a', [0,0], 'abc def x', [0,4]],
    [['abc', '  def x'], 'jwmakgJ`a', [0,0], 'abc  def x', [0,5]],
    [['b', 'a', 'c', 'a'], 'Gma:sort u<CR>`a', [0,0], ['a', 'b', 'c'], [0,0]],
    [['b', 'a', 'c', 'a'], 'jma:sort u<CR>`a', [0,0], ['a', 'b', 'c'], [1,0]],
];

describe('marks follow inserted and deleted lines', () => {
  it.each<VimRow>(MARKS)('%j %s', (...row) => expectLikeVim(row));

  it('a mark on a deleted line is gone', () => {
    expect(run(['a', 'b', 'c'], "jmadd'a").vim.message).toBe('E20: Mark not set');
  });

  it('a mark past the last line is an invalid line number', () => {
    expect(run(['a', 'b', 'c'], 'jJ`.').vim.message).toBe('E19: Mark has invalid line number');
  });
});
