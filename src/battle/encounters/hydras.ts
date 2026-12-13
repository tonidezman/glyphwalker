/**
 * Hydras: one fault repeated down a file. The key budget is twice the par of a smart solution,
 * so fixing line by line blows it and grows a head back. Each entry is verified by tests:
 * `solution` and `best` reach the target, and `lineByLine` costs more than the budget.
 */
import type { Hydra } from './types';

const at = (row: number, col: number) => ({ row, col });

export const HYDRAS: Hydra[] = [
  {
    id: 'hydra-const',
    prompt: 'Every `const` turned into `var`.',
    text: ['var hp = 10', 'var mp = 4', 'var gold = 0', "var name = 'Blink'", 'var level = 1', "var home = 'hamlet'"].join('\n'),
    target: ['const hp = 10', 'const mp = 4', 'const gold = 0', "const name = 'Blink'", 'const level = 1', "const home = 'hamlet'"].join('\n'),
    cursor: at(0, 0),
    solution: 'cwconst<Esc>j0.j0.j0.j0.j0.',
    best: ':%s/var/const<CR>',
    lineByLine: 'cwconst<Esc>j0cwconst<Esc>j0cwconst<Esc>j0cwconst<Esc>j0cwconst<Esc>j0cwconst<Esc>',
  },
  {
    id: 'hydra-todo',
    prompt: 'Each chore lost its checkbox. Start every line with `- [ ] `.',
    text: ['pack the lantern', 'oil the gate hinge', 'feed the frog', 'mend the net', 'sweep the well steps', 'write to Quill'].join('\n'),
    target: ['- [ ] pack the lantern', '- [ ] oil the gate hinge', '- [ ] feed the frog', '- [ ] mend the net', '- [ ] sweep the well steps', '- [ ] write to Quill'].join('\n'),
    cursor: at(0, 0),
    solution: 'I- [ ] <Esc>j.j.j.j.j.',
    best: ':%s/^/- [ ] <CR>',
    lineByLine: 'I- [ ] <Esc>jI- [ ] <Esc>jI- [ ] <Esc>jI- [ ] <Esc>jI- [ ] <Esc>jI- [ ] <Esc>',
  },
  {
    id: 'hydra-say',
    prompt: "Every line lost its closing `');`.",
    text: ["say('The mire is quiet", "say('Too quiet", "say('Something hums under the reeds", "say('It knows my name", "say('It does not like my name", "say('I will change my name"].join('\n'),
    target: ["say('The mire is quiet');", "say('Too quiet');", "say('Something hums under the reeds');", "say('It knows my name');", "say('It does not like my name');", "say('I will change my name');"].join('\n'),
    cursor: at(0, 0),
    solution: "A');<Esc>j.j.j.j.j.",
    best: ":%s/$/');<CR>",
    lineByLine: "A');<Esc>jA');<Esc>jA');<Esc>jA');<Esc>jA');<Esc>jA');<Esc>",
  },
  {
    id: 'hydra-gates',
    prompt: 'The wraith locked every door. Open them all.',
    text: ['north gate : locked', 'south gate : locked', 'east gate  : locked', 'west gate  : locked', 'well door  : locked', 'mill door  : locked'].join('\n'),
    target: ['north gate : open', 'south gate : open', 'east gate  : open', 'west gate  : open', 'well door  : open', 'mill door  : open'].join('\n'),
    cursor: at(0, 0),
    solution: '$bcwopen<Esc>jb.jb.jb.jb.jb.',
    best: ':%s/locked/open<CR>',
    lineByLine: '$bcwopen<Esc>jbcwopen<Esc>jbcwopen<Esc>jbcwopen<Esc>jbcwopen<Esc>jbcwopen<Esc>',
  },
  {
    id: 'hydra-chant',
    prompt: 'The chant is weak. Every `will` should be `shall`.',
    text: ['the wraith will fall', 'the wraith will fade', 'the wraith will flee', 'the wraith will fold', 'the wraith will fail', 'the wraith will fear us'].join('\n'),
    target: ['the wraith shall fall', 'the wraith shall fade', 'the wraith shall flee', 'the wraith shall fold', 'the wraith shall fail', 'the wraith shall fear us'].join('\n'),
    cursor: at(0, 0),
    solution: '2wcwshall<Esc>jb.jb.jb.jb.jb.',
    best: ':%s/will/shall<CR>',
    lineByLine: '2wcwshall<Esc>jbcwshall<Esc>jbcwshall<Esc>jbcwshall<Esc>jbcwshall<Esc>jbcwshall<Esc>',
  },
  {
    id: 'hydra-li',
    prompt: 'Close every list item with `</li>`.',
    text: ['<li>moss', '<li>fern', '<li>reed', '<li>sedge', '<li>rush', '<li>bracken'].join('\n'),
    target: ['<li>moss</li>', '<li>fern</li>', '<li>reed</li>', '<li>sedge</li>', '<li>rush</li>', '<li>bracken</li>'].join('\n'),
    cursor: at(0, 0),
    solution: 'A</li><Esc>j.j.j.j.j.',
    best: ':%s#$#</li><CR>',
    lineByLine: 'A</li><Esc>jA</li><Esc>jA</li><Esc>jA</li><Esc>jA</li><Esc>jA</li><Esc>',
  },
];
