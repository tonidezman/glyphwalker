/**
 * Norm Automaton drills: one Normal-mode recipe, run on many lines. `:%norm keys` types the keys on every line
 * (a line where they fail is skipped, not the rest), `:2,9norm .` repeats your last change, `:2,$norm @q` plays a
 * macro on each line, and `7@q` runs a counted macro. In a command line `<C-v>` types the next key as it is:
 * `:%norm 3<C-v><C-a>` adds 3 to each line's first number. Doing it line by line blows the key budget.
 * All text is original.
 */
import type { Craft } from '../types';
import { craft, lines, times } from './craft';

const WAGES: [string, number | null][] = [
  ["FOREMAN'S WAGE SHEET", null],
  ['Clover: # bolts a day', 7],
  ['Bramble: # bolts a day', 12],
  ['-- night shift --', null],
  ['Teasel: # bolts a day', 9],
  ['Wort: # bolts a day', 4],
  ['-- apprentices --', null],
  ['Sorrel: # bolts a day', 2],
  ['Nettle: # bolts a day', 3],
];
const wages = (raise: number) => lines(...WAGES.map(([l, n]) => (n === null ? l : l.replace('#', String(n + raise)))));

const PUNCH: [string, string, string][] = [
  ['punch', '06:58', 'Clover'],
  ['punch', '07:02', 'Bramble'],
  ['', '', '(the bell rang late again)'],
  ['punch', '07:15', 'Teasel'],
  ['punch', '07:31', 'Wort'],
  ['', '', '(Sorrel is off sick)'],
  ['punch', '07:40', 'Nettle'],
];

const CREW = ['busy Clover', 'asleep Bramble', 'eating Teasel', 'on Wort', 'lost Sorrel', 'off Nettle', 'waiting Dock', 'dreaming Yarrow', 'out Fennel'];

const CRATES: [string, string][] = [
  ['CRATES', ''],
  ['bolts |', '?'],
  ['hex nuts |', '?'],
  ['-- shelf two --', ''],
  ['gears |', '-'],
  ['long springs |', '?'],
  ['-- shelf three --', ''],
  ['cogs |', '~'],
  ['washers |', '?'],
];

const BELTS = (n: number) => Array.from({ length: n }, (_, i) => `belt ${i + 1}: empty`);

export const NORMS: Craft[] = [
  craft({
    id: 'norm-wages',
    file: 'wages.txt',
    prompt: 'The Foreman adds 3 to every wage: type `:%norm 3`, then `Ctrl-V` `Ctrl-A` and `Enter`. Lines with no number are skipped.',
    text: wages(0),
    target: wages(3),
    solution: ':%norm 3<C-v><C-a><CR>',
    byHand: 'j3<C-a>+3<C-a>2+3<C-a>+3<C-a>2+3<C-a>+3<C-a>',
    rivals: ['j3<C-a>+.2+.+.2+.+.'],
    skills: [':norm', 'ex.normal', '<C-a>'],
  }),
  craft({
    id: 'norm-belts',
    file: 'conveyor.txt',
    prompt: 'Number the belts 1 to 9: record `yyp` `Ctrl-A` once, then run it with a count.',
    text: lines('CONVEYOR', ...BELTS(1)),
    target: lines('CONVEYOR', ...BELTS(9)),
    solution: 'jqqyyp<C-a>q7@q',
    byHand: `j${times('yyp<C-a>', 8)}`,
    rivals: [`j${times(':t.<CR><C-a>', 8)}`],
    skills: ['q', '@', 'count', 'mac.repeat'],
  }),
  craft({
    id: 'norm-punch',
    file: 'punch.log',
    prompt: 'Times go first, in brackets. Fix line 1 while recording `qq`, then `:2,$norm @q`: on the notes it fails, so they stay as they are.',
    text: lines(...PUNCH.map(([p, t, w]) => (p ? `${p} ${t} ${w}` : w))),
    target: lines(...PUNCH.map(([p, t, w]) => (p ? `[${t}] ${p} ${w}` : w))),
    solution: 'qq0f:BdWI[<Esc>pi]<Esc>q:2,$norm @q<CR>',
    byHand: `f:BdWI[<Esc>pi]<Esc>${times('+f:BdWI[<Esc>pi]<Esc>', 1)}2+f:BdWI[<Esc>pi]<Esc>+f:BdWI[<Esc>pi]<Esc>2+f:BdWI[<Esc>pi]<Esc>`,
    skills: [':norm', 'ex.normal', 'q', '@', 'mac.robust'],
  }),
  craft({
    id: 'norm-crew',
    file: 'crew.txt',
    prompt: 'Everyone to work: make the change on line 1, then `:2,9norm .` repeats it on lines 2 to 9.',
    text: lines(...CREW),
    target: lines(...CREW.map((l) => `working ${l.split(' ')[1]}`)),
    solution: 'ciwworking<Esc>:2,9norm .<CR>',
    byHand: times('ciwworking<Esc>', 9, '+'),
    rivals: [`ciwworking<Esc>${times('+.', 8)}`],
    skills: [':norm', 'ex.normal', '.'],
  }),
  craft({
    id: 'norm-crates',
    file: 'crates.txt',
    prompt: 'Tick every crate: an `x` after each `|`. `:%norm f|lrx` skips the lines with no `|`.',
    text: lines(...CRATES.map(([l, s]) => l + s)),
    target: lines(...CRATES.map(([l, s]) => l + (s ? 'x' : ''))),
    solution: ':%norm f|lrx<CR>',
    byHand: 'jf|lrxj0f|lrx2j0f|lrxj0f|lrx2j0f|lrxj0f|lrx',
    rivals: ['jf|lrxj0f|l.2j0f|l.j0f|l.2j0f|l.j0f|l.'],
    skills: [':norm', 'ex.normal'],
  }),
  craft({
    id: 'norm-machines',
    file: 'machines.c',
    prompt: 'Every call between the braces needs a `;`. `:2,8norm A;` types `A;` on lines 2 to 8.',
    text: lines('void shift(void) {', '  wind(spring)', '  turn(gear)', '  press(lever)', '  oil(chain)', '  pull(belt)', '  ring(bell)', '  rest(hand)', '}'),
    target: lines('void shift(void) {', '  wind(spring);', '  turn(gear);', '  press(lever);', '  oil(chain);', '  pull(belt);', '  ring(bell);', '  rest(hand);', '}'),
    solution: ':2,8norm A;<CR>',
    byHand: `j${times('A;<Esc>', 7, 'j')}`,
    rivals: [`jA;<Esc>${times('j.', 6)}`],
    skills: [':norm', 'ex.normal', 'ex.range'],
  }),
];
