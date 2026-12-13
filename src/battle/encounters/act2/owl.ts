/**
 * Cipher Owl heists: move or copy text between places with registers. The owl snatches the unnamed register,
 * so `p` and `P` alone are refused: `"ayy` then `"ap`, `"Ayw` to append, `"0p` for the last yank after a delete.
 * Every solution is verified under that rule. All text is original.
 */
import type { Challenge } from '../../challenges';

const at = (row: number, col: number) => ({ row, col });
const lines = (...l: string[]) => l.join('\n');

const heist = (id: string, skills: string[], prompt: string, text: string, target: string, solution: string, best?: string): Challenge => ({
  kind: 'edit',
  id: `owl.${id}`,
  skills,
  prompt,
  text,
  target,
  cursor: at(0, 0),
  solution,
  ...(best ? { best } : {}),
});

export const HEISTS: Challenge[] = [
  heist(
    'motto',
    ['"a', 'yy', 'p'],
    'Copy the motto to the very bottom.',
    lines('KNOWLEDGE IS KEPT', 'shelf one: maps', 'shelf two: songs', 'shelf three: recipes', '-- end of catalogue --'),
    lines('KNOWLEDGE IS KEPT', 'shelf one: maps', 'shelf two: songs', 'shelf three: recipes', '-- end of catalogue --', 'KNOWLEDGE IS KEPT'),
    '"ayyG"ap',
  ),
  heist(
    'swap-ends',
    ['"a', 'dd', 'p'],
    'The first and last shelves swapped places. Put them back.',
    lines('shelf Z: zoology', 'shelf B: botany', 'shelf C: charts', 'shelf A: astronomy'),
    lines('shelf A: astronomy', 'shelf B: botany', 'shelf C: charts', 'shelf Z: zoology'),
    '"zddG"add"zpgg"aP',
    'ddGdd"2pgg"1P',
  ),
  heist(
    'zero',
    ['"0', 'yy', 'dd'],
    'Replace the smudged line with a copy of the header. A delete fills the unnamed register, but `"0` keeps your yank.',
    lines('OWL POST', 'letter for Quill', '#~#~#~#~', 'letter for Wren'),
    lines('OWL POST', 'letter for Quill', 'OWL POST', 'letter for Wren'),
    'yy2jdd"0P',
  ),
  heist(
    'gather',
    ['"a', '"A', 'yw'],
    'Gather the three glowing words, in order, into the last line before the dot.',
    lines('the EMBER glows', 'a STONE sits', 'roots of the OAK', 'key = .'),
    lines('the EMBER glows', 'a STONE sits', 'roots of the OAK', 'key = EMBER STONE OAK.'),
    'w"ayw+w"Ayw+$"Ayiw+$"aP',
  ),
  heist(
    'spell',
    ['"a', 'count', 'dd'],
    'Move the two-line spell below the last line.',
    lines('SPELL: light', 'say "lumen" twice', 'notes on lamps', 'notes on wicks', '-- end --'),
    lines('notes on lamps', 'notes on wicks', '-- end --', 'SPELL: light', 'say "lumen" twice'),
    '"s2ddG"sp',
  ),
  heist(
    'signature',
    ['"a', 'yy', 'p'],
    'Sign the other two letters: copy the signature under each one.',
    lines('Dear Wren,', 'the owl is well.', '- Blink', 'Dear Quill,', 'the owl is cross.', 'Dear Esc,', 'the owl is asleep.'),
    lines('Dear Wren,', 'the owl is well.', '- Blink', 'Dear Quill,', 'the owl is cross.', '- Blink', 'Dear Esc,', 'the owl is asleep.', '- Blink'),
    '2j"syy2j"spG.',
  ),
  heist(
    'names',
    ['"a', '"b', 'diw', 'p'],
    'The owl swapped the names. Put each one back where it belongs.',
    lines('from: Quill', 'to: Wren'),
    lines('from: Wren', 'to: Quill'),
    '$"adiwj$"bdiw"apk$"bp',
  ),
  heist(
    'stamp',
    ['"0', 'yiw', 'ciw'],
    'Stamp every crate with the seal word on the first line. Your yank survives each change in `"0`.',
    lines('seal: HOOT', 'crate 1: ????', 'crate 2: ????', 'crate 3: ????'),
    lines('seal: HOOT', 'crate 1: HOOT', 'crate 2: HOOT', 'crate 3: HOOT'),
    'wwyiwj$ciw<C-r>0<Esc>j.j.',
  ),
];
