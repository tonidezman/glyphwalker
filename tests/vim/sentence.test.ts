import { describe, expect, it } from 'vitest';
import { type VimRow, expectLikeVim, run } from './helpers';

// Each VimRow was recorded by feeding the same keys to Vim 9.1 (vim -u DEFAULTS, sw=2 et).

const SENTENCES: VimRow[] = [
    ['One. Two three. Four.', ')', [0,0], 'One. Two three. Four.', [0,5]],
    ['One. Two three. Four.', '2)', [0,0], 'One. Two three. Four.', [0,16]],
    ['One. Two three. Four.', '$(', [0,0], 'One. Two three. Four.', [0,16]],
    ['One. Two three. Four.', '$2(', [0,0], 'One. Two three. Four.', [0,5]],
    ['One. Two three. Four.', '$3(', [0,0], 'One. Two three. Four.', [0,0]],
    ['One. Two three. Four.', '3)', [0,0], 'One. Two three. Four.', [0,20]],
    ['One. Two three. Four.', 'w)', [0,0], 'One. Two three. Four.', [0,5]],
    [['Hello there! How are you?', 'Fine.  Thanks.', '', 'New para. End.'], ')))', [0,0], ['Hello there! How are you?', 'Fine.  Thanks.', '', 'New para. End.'], [1,7]],
    [['Hello there! How are you?', 'Fine.  Thanks.', '', 'New para. End.'], 'G$(((', [0,0], ['Hello there! How are you?', 'Fine.  Thanks.', '', 'New para. End.'], [2,0]],
    [['Hello there! How are you?', 'Fine.  Thanks.', '', 'New para. End.'], '4)', [0,0], ['Hello there! How are you?', 'Fine.  Thanks.', '', 'New para. End.'], [2,0]],
    [['He said "Go." Then left.', '(Yes.) No.'], ')', [0,0], ['He said "Go." Then left.', '(Yes.) No.'], [0,14]],
    [['He said "Go." Then left.', '(Yes.) No.'], '))', [0,0], ['He said "Go." Then left.', '(Yes.) No.'], [1,0]],
    [['He said "Go." Then left.', '(Yes.) No.'], ')))', [0,0], ['He said "Go." Then left.', '(Yes.) No.'], [1,7]],
    [['a.b c. d', '.PP', 'x. y'], '))', [0,0], ['a.b c. d', '.PP', 'x. y'], [1,0]],
    [['a.b c. d', '.PP', 'x. y'], 'G$((', [0,0], ['a.b c. d', '.PP', 'x. y'], [1,0]],
    ['end Dr.)', '((', [0,0], 'end Dr.)', [0,0]],
    ['One. Two three. Four.', 'wwdas', [0,0], 'One. Four.', [0,5]],
    ['One. Two three. Four.', 'wwdis', [0,0], 'One.  Four.', [0,5]],
    ['One. Two three. Four.', 'wwd2as', [0,0], 'One.', [0,3]],
    ['One. Two three. Four.', 'wwd2is', [0,0], 'One. Four.', [0,5]],
    ['One. Two three. Four.', 'wwcisX.<Esc>', [0,0], 'One. X. Four.', [0,6]],
    ['One. Two three. Four.', '$das', [0,0], 'One. Two three.', [0,14]],
    ['One. Two three. Four.', '$dis', [0,0], 'One. Two three. ', [0,15]],
    ['One. Two three. Four.', '4ldas', [0,0], 'One. Four.', [0,4]],
    ['One. Two three. Four.', '4ldis', [0,0], 'One.Two three. Four.', [0,4]],
    ['One. Two three. Four.', 'wwyasP', [0,0], 'One. Two three. Two three. Four.', [0,15]],
    ['One. Two three. Four.', 'wwd)', [0,0], 'One. Four.', [0,5]],
    ['One. Two three. Four.', 'wwd(', [0,0], 'Two three. Four.', [0,0]],
    ['One. Two three. Four.', '$d(', [0,0], 'One. Two three. .', [0,16]],
    [['First one. Second', 'line here. Third.'], 'wwwdas', [0,0], 'First one. Third.', [0,11]],
    [['First one. Second', 'line here. Third.'], 'jdis', [0,0], 'First one.  Third.', [0,11]],
    [['First one. Second', 'line here. Third.'], 'wwd)', [0,0], ['First oneSecond', 'line here. Third.'], [0,9]],
    ['One. Two three. Four.', 'wwvasd', [0,0], 'One. Four.', [0,5]],
    ['One. Two three. Four.', 'wwvisd', [0,0], 'One.  Four.', [0,5]],
    ['One. Two three. Four.', 'vasasd', [0,0], 'Four.', [0,0]],
    ['One. Two three. Four.', 'visisd', [0,0], 'Two three. Four.', [0,0]],
    ['One. Two three. Four.', 'wwvllasd', [0,0], 'One. Four.', [0,5]],
    ['One. Two three. Four.', '$vhhasd', [0,0], 'One. Two three.', [0,14]],
    ['One. Two three. Four.', 'v3isd', [0,0], ' Four.', [0,0]],
    ['One. Two three. Four.', 'wwd)u<C-r>', [0,0], 'One. Four.', [0,5]],
    [['a b.', '', 'c d.'], 'dap', [0,0], 'c d.', [0,0]],
    [['Go Dr.', '  a why Two?  why why one.'], 'jv)d', [0,0], ['Go Dr.', ' why Two?  why why one.'], [1,0]],
    ['One. Two three. Four.', 'wwdas\'\'', [0,0], 'One. Four.', [0,0]],
    ['One. Two three. Four.', '))<C-o>', [0,0], 'One. Two three. Four.', [0,5]],
];

describe('sentence motions ( ) and objects is as', () => {
  it.each<VimRow>(SENTENCES)('%j %s', (...row) => expectLikeVim(row));

  it('( and ) are jumps', () => {
    expect(run('One. Two three. Four.', ')``').cursor).toEqual([0, 0]);
  });

  it('an operator with ) at the end of the buffer takes the last character', () => {
    expect(run('One. Two.', '$d)').lines).toEqual(['One. Two']);
  });
});
