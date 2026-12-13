import { describe, expect, it } from 'vitest';
import { type VimRow, expectLikeVim, run } from './helpers';

// Each VimRow was recorded by feeding the same keys to Vim 9.1 (vim -u DEFAULTS, sw=2 et).

const VISUAL_INCREMENT: VimRow[] = [
    ['123', 'vl<C-a>', [0,0], '133', [0,0]],
    ['123', 'lvl<C-a>', [0,0], '124', [0,1]],
    ['x 123 y', 'v$<C-a>', [0,0], 'x 124 y', [0,0]],
    ['a -5 b', 'v$<C-a>', [0,0], 'a -4 b', [0,0]],
    ['a -5 b', 'v$10<C-a>', [0,0], 'a 5 b', [0,0]],
    ['a 5 b', 'v$10<C-x>', [0,0], 'a -5 b', [0,0]],
    ['a -5 b', 'f5v<C-a>', [0,0], 'a -6 b', [0,3]],
    ['a -5 b', 'f5v10<C-a>', [0,0], 'a -15 b', [0,3]],
    ['0x0f 007', 'V<C-a>', [0,0], '0x10 007', [0,0]],
    [['0x0F', '0x1f'], 'Vj<C-a>', [0,0], ['0x10', '0x20'], [0,0]],
    ['007', 'V<C-x>', [0,0], '006', [0,0]],
    [['1', 'x', '1', '1'], 'VGg<C-a>', [0,0], ['2', 'x', '3', '4'], [0,0]],
    [['1', '1', '1'], 'VG<C-a>', [0,0], ['2', '2', '2'], [0,0]],
    [['1', '1', '1'], 'jVG<C-a>', [0,0], ['1', '2', '2'], [1,0]],
    [['1. a', '1. b', '1. c'], 'VG2g<C-a>', [0,0], ['3. a', '5. b', '7. c'], [0,0]],
    [['a1 b2', 'c3 d4'], 'lvj<C-a>', [0,0], ['a2 b2', 'c4 d4'], [0,1]],
    [['a1 b2', 'c3 d4'], 'wvj<C-a>', [0,0], ['a1 b3', 'c4 d4'], [0,3]],
    ['9', 'V<C-a>u', [0,0], '9', [0,0]],
    [['x', '9'], 'jV<C-a>gg.', [0,0], ['x', '10'], [0,0]],
    [['5', '5', '5'], 'Vj<C-a>j.', [0,0], ['6', '7', '6'], [1,0]],
    [['5', '5', '5'], 'Vjg<C-a>j.', [0,0], ['6', '8', '7'], [1,0]],
    ['no numbers', 'V<C-a>', [0,0], 'no numbers', [0,0]],
    [['a1', 'b', 'c3'], 'VG<C-a>', [0,0], ['a2', 'b', 'c4'], [0,0]],
    ['1 2 3', 'V<C-a>', [0,0], '2 2 3', [0,0]],
    ['0b101', 'V<C-a>', [0,0], '0b110', [0,0]],
    ['x0x10', 'V<C-a>', [0,0], 'x0x11', [0,0]],
    ['-0x10', 'V<C-a>', [0,0], '-0x11', [0,0]],
    [['9', '9'], 'Vj<C-a>`[', [0,0], ['10', '10'], [0,0]],
    [['9', '9'], 'Vj<C-a>`]', [0,0], ['10', '10'], [1,1]],
    [['a1', 'b1', 'c1'], 'VG<C-x>', [0,0], ['a0', 'b0', 'c0'], [0,0]],
    ['x 10 y', 'fvlll<C-x>', [0,0], 'x 9 y', [0,2]],
    [['1 1', '1 1', '1 1'], 'w<C-v>jjg<C-a>', [0,0], ['1 2', '1 3', '1 4'], [0,2]],
    [['a9', 'a9'], 'l<C-v>j<C-a>', [0,0], ['a10', 'a10'], [0,1]],
    [['5', '5', '5'], 'Vj<C-a>u', [0,0], ['5', '5', '5'], [0,0]],
];

describe('Visual CTRL-A, CTRL-X and g CTRL-A', () => {
  it.each<VimRow>(VISUAL_INCREMENT)('%j %s', (...row) => expectLikeVim(row));

  it('rings the bell when no line of the selection has a number', () => {
    const r = run('no numbers', 'V<C-a>');
    expect(r.result.bell).toBe(true);
    expect(r.text).toBe('no numbers');
    expect(r.mode).toBe('normal');
  });

  it('numbers a list in one stroke', () => {
    expect(run(['0. a', '0. b', '0. c'], 'VGg<C-a>').lines).toEqual(['1. a', '2. b', '3. c']);
  });
});

// Numbers are 64-bit in Vim: an unsigned magnitude and a sign, decimals wrapping through zero into the
// other sign, and a number too big to read held at 18446744073709551615. Doubles would lose digits
// past 2^53, and could even move the number the wrong way.
const BIG_NUMBERS: VimRow[] = [
    ['x 9007199254740993', '<C-a>', [0,0], 'x 9007199254740994', [0,17]],
    ['x 99999999999999999', '<C-x>', [0,0], 'x 99999999999999998', [0,18]],
    ['x 18446744073709551615', '<C-a>', [0,0], 'x -18446744073709551615', [0,22]],
    ['x 99999999999999999999999', '<C-a>', [0,0], 'x 18446744073709551615', [0,21]],
    ['x 99999999999999999999999', '<C-x>', [0,0], 'x 18446744073709551615', [0,21]],
    ['x -9223372036854775808', '<C-x>', [0,0], 'x -9223372036854775809', [0,21]],
    ['x -18446744073709551615', '<C-x>', [0,0], 'x 18446744073709551615', [0,21]],
    ['x 0xffffffffffffffffff', '<C-a>', [0,0], 'x 0x00ffffffffffffffff', [0,21]],
    ['x 0xfffffffffffffffe', '<C-a>', [0,0], 'x 0xffffffffffffffff', [0,19]],
    ['x 99999999999999999999999', 'v$<C-a>', [0,0], 'x 18446744073709551615', [0,0]],
    ['x 9007199254740993', '5<C-a>', [0,0], 'x 9007199254740998', [0,17]],
    ['x 000099999999999999999999', '<C-a>', [0,0], 'x 000018446744073709551615', [0,25]],
    // the case of the last letter wins, the prefix's included
    ['x 0xAb', '<C-a>', [0,0], 'x 0xac', [0,5]],
    ['x 0xAb', 'v$<C-a>', [0,0], 'x 0xac', [0,0]],
    ['x 0X19', '<C-a>', [0,0], 'x 0X1A', [0,5]],
    ['x -007', '<C-a>', [0,0], 'x -006', [0,5]],
    ['x -0x10', '<C-a>', [0,0], 'x -0x11', [0,6]],
    ['x 007', '10<C-x>', [0,0], 'x -003', [0,5]],
];

describe('CTRL-A and CTRL-X on 64-bit numbers', () => {
  it.each<VimRow>(BIG_NUMBERS)('%j %s', (...row) => expectLikeVim(row));
});
