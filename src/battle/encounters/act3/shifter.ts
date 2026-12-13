/**
 * Glyph Shifter shifts: the same rewrite at every match in a file. One `:s` does them all: `%` for every line,
 * `g` for every match on a line, `\<` `\>` for whole words, `\(` `\)` and `\1` to reorder, `&` for the match,
 * `\u` to capitalise, `i` to ignore case, `g&` and `:&&` to run the last one again. Rewriting each match by
 * hand blows the key budget. All text is original.
 */
import type { Craft } from '../types';
import { craft, lines, times } from './craft';

const TITLES = ['the web of the weaver', 'a song for the spinners', 'seven knots and a needle', 'how the shifter changed its name'];
const words = TITLES.join(' ').split(' ').length;
const capital = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

const NAMES = [
  ['Bramble', 'Ivy'],
  ['Thorn', 'Ash'],
  ['Vetch', 'Rowan'],
  ['Burdock', 'Sage'],
  ['Tansy', 'Wren'],
  ['Hawthorn', 'Elm'],
];

const PRICES = [
  ['silk thread', 12],
  ['spider glue', 7],
  ['fly paper', 30],
  ['dew drops', 4],
  ['moth wings', 15],
  ['web repair', 9],
] as const;

const SIGNS = ['north - the mill', 'east - the ford - shallow', 'south - the shoal', 'west - the old oak - hollow', 'up - the hill', 'down - the burrow'];

export const SHIFTS: Craft[] = [
  craft({
    id: 'shift-rename',
    file: 'weave.js',
    prompt: 'Rename `count` to `total` everywhere, but leave `counter` alone: `\\<` and `\\>` match whole words.',
    text: lines('function weave(silk) {', '  let count = 0', '  for (const knot of silk) {', '    count = count + knot.size', '    if (count > 99) counter.warn(count)', '  }', '  return count', '}'),
    target: lines('function weave(silk) {', '  let total = 0', '  for (const knot of silk) {', '    total = total + knot.size', '    if (total > 99) counter.warn(total)', '  }', '  return total', '}'),
    solution: ':%s/\\<count\\>/total/g<CR>',
    byHand: `/count<CR>cwtotal<Esc>${times('ncwtotal<Esc>', 3)}nncwtotal<Esc>ncwtotal<Esc>`,
    rivals: ['/count<CR>cwtotal<Esc>n.n.n.nn.n.'],
    skills: [':%s', 'ex.sub', 'ex.sub-special'],
  }),
  craft({
    id: 'shift-names',
    file: 'guests.txt',
    prompt: 'Every guest is written "Surname, First". Write them "First Surname": two groups, swapped with `\\2 \\1`.',
    text: lines(...NAMES.map(([s, f]) => `${s}, ${f}`)),
    target: lines(...NAMES.map(([s, f]) => `${f} ${s}`)),
    solution: ':%s/\\(\\w\\+\\), \\(\\w\\+\\)/\\2 \\1/<CR>',
    byHand: `dWA <Esc>p$xx${times('+dWA <Esc>p$xx', 5)}`,
    skills: [':%s', 'ex.sub', 'ex.sub-special'],
  }),
  craft({
    id: 'shift-prices',
    file: 'prices.txt',
    prompt: 'Put every price in brackets. In the replacement, `&` stands for whatever matched.',
    text: lines(...PRICES.map(([w, n]) => `${w} ${n}`)),
    target: lines(...PRICES.map(([w, n]) => `${w} [${n}]`)),
    solution: ':%s/\\d\\+/[&]/<CR>',
    byHand: times('A]<Esc>bi[<Esc>', 6, 'j'),
    skills: [':%s', 'ex.sub', 'ex.sub-special'],
  }),
  craft({
    id: 'shift-titles',
    file: 'titles.txt',
    prompt: 'Capitalise every word of the titles: `\\u` makes the next letter of the replacement a capital.',
    text: lines(...TITLES),
    target: lines(...TITLES.map(capital)),
    solution: ':%s/\\<\\w/\\u&/g<CR>',
    byHand: `${times('~w', words - 1)}~`,
    skills: [':%s', 'ex.sub', 'ex.sub-special'],
  }),
  craft({
    id: 'shift-arrows',
    file: 'signs.txt',
    prompt: 'Each sign wants its first ` - ` to be ` -> `. Fix the first line with `:s`, then `g&` runs it on every line.',
    text: lines(...SIGNS),
    target: lines(...SIGNS.map((s) => s.replace(' - ', ' -> '))),
    solution: ':s/ - / -> /<CR>g&',
    byHand: `f-a><Esc>${times('+f-a><Esc>', 5)}`,
    rivals: [`f-a><Esc>${times('+f-.', 5)}`],
    skills: [':s', 'ex.sub', 'ex.sub-repeat'],
  }),
  craft({
    id: 'shift-sections',
    file: 'lists.ini',
    prompt: '`;` becomes `,` in the two lists, not in the code. `:&&` repeats your last `:s`, flags and all, on another range.',
    text: lines('[colours]', 'gold; silver; amber', 'red; rust; copper', '[code]', 'let a = 1; let b = 2;', 'let c = 3;', '[sizes]', 'small; medium; large', 'tiny; huge; vast'),
    target: lines('[colours]', 'gold, silver, amber', 'red, rust, copper', '[code]', 'let a = 1; let b = 2;', 'let c = 3;', '[sizes]', 'small, medium, large', 'tiny, huge, vast'),
    solution: ':2,3s/;/,/g<CR>:8,9&&<CR>',
    byHand: '+f;r,;r,+f;r,;r,5+f;r,;r,+f;r,;r,',
    rivals: ['+f;r,;.+f;.;.5+f;.;.+f;.;.'],
    skills: [':s', 'ex.sub', 'ex.sub-repeat', 'ex.range'],
  }),
  craft({
    id: 'shift-case',
    file: 'silk.txt',
    prompt: 'Silk, SILK or silk: every one becomes `thread`. The `i` flag ignores case.',
    text: lines('Silk for the frame,', 'silk for the spiral,', 'SILK for the trap line,', 'and a little Silk left over', "for the silk-worm's cousin."),
    target: lines('thread for the frame,', 'thread for the spiral,', 'thread for the trap line,', 'and a little thread left over', "for the thread-worm's cousin."),
    solution: ':%s/silk/thread/gi<CR>',
    byHand: 'cwthread<Esc>+cwthread<Esc>+cwthread<Esc>+3wcwthread<Esc>+2wcwthread<Esc>',
    skills: [':%s', 'ex.sub'],
  }),
];
