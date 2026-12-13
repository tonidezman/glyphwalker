/**
 * Echo Cricket content: small duels that repeat one change with the dot, and echoes, where the same change is
 * needed in several places and the key budget only fits one typed change plus dots. All text is original.
 */
import type { Challenge } from '../../challenges';
import type { Echo } from '../types';

const at = (row: number, col: number) => ({ row, col });
const lines = (...l: string[]) => l.join('\n');

const edit = (id: string, skills: string[], prompt: string, text: string, target: string, solution: string): Challenge => ({
  kind: 'edit',
  id: `cricket.${id}`,
  skills,
  prompt,
  text,
  target,
  cursor: at(0, 0),
  solution,
});

export const DOT_DUELS: Challenge[] = [
  edit('full-stops', ['A', '.'], 'Every line of the song lost its full stop.', lines('the moon is up', 'the grass is wet', 'the song begins'), lines('the moon is up.', 'the grass is wet.', 'the song begins.'), 'A.<Esc>j.j.'),
  edit('um', ['dw', '.'], 'Delete every "um".', 'um I um think um so', 'I think so', 'dww.w.'),
  edit('chirps', ['~', '.'], 'Capitalise each chirp.', 'chirp, chirp, chirp', 'Chirp, Chirp, Chirp', '~W.W.'),
  edit('verses', ['>>', '.'], 'Indent the lines that are sung.', lines('verse:', 'sing low', 'sing high', 'chorus:', 'sing all'), lines('verse:', '  sing low', '  sing high', 'chorus:', '  sing all'), 'j>>j.2j.'),
  edit('noisy', ['I', '.'], 'Comment out the three noisy calls.', lines('quiet()', 'chirp()', 'chirp()', 'chirp()', 'sleep()'), lines('quiet()', '// chirp()', '// chirp()', '// chirp()', 'sleep()'), 'jI// <Esc>j.j.'),
  edit('soft', ['cw', '.'], 'Every "loud" should be "soft".', lines('a loud song', 'a loud night', 'a loud field'), lines('a soft song', 'a soft night', 'a soft field'), 'wcwsoft<Esc>jb.jb.'),
];

export const ECHOES: Echo[] = [
  {
    id: 'echo-signposts',
    prompt: 'Each signpost needs an arrow ` -->` at its end. Only the signposts.',
    text: lines('north: the mill', '(a puddle)', 'east: the ford', 'south: the shoal', '(crickets sing)', 'west: the old oak'),
    target: lines('north: the mill -->', '(a puddle)', 'east: the ford -->', 'south: the shoal -->', '(crickets sing)', 'west: the old oak -->'),
    cursor: at(0, 0),
    solution: 'A --><Esc>2j.j.2j.',
    retyped: 'A --><Esc>2jA --><Esc>jA --><Esc>2jA --><Esc>',
  },
  {
    id: 'echo-lantern',
    prompt: 'The echo turned every "lantern" into "lamp". Change them back.',
    text: lines('hang a lamp by the door', 'light the lamp at dusk', 'the moths love the lamp', 'the lamp hums all night'),
    target: lines('hang a lantern by the door', 'light the lantern at dusk', 'the moths love the lantern', 'the lantern hums all night'),
    cursor: at(0, 0),
    solution: 'flcwlantern<Esc>+fl.+$b.+w.',
    retyped: 'flcwlantern<Esc>+flcwlantern<Esc>+$bcwlantern<Esc>+wcwlantern<Esc>',
  },
  {
    id: 'echo-very',
    prompt: 'The echo stuck a "very" into every line. Delete each one.',
    text: lines('a very small cricket', 'sang a very long song', 'to a very patient moon', 'which was very tired'),
    target: lines('a small cricket', 'sang a long song', 'to a patient moon', 'which was tired'),
    cursor: at(0, 0),
    solution: 'wdaw+2w.+2w.+2w.',
    retyped: 'wdaw+2wdaw+2wdaw+2wdaw',
  },
  {
    id: 'echo-comments',
    prompt: 'Silence the chirping lines: comment out only the calls to `chirp()`.',
    text: lines('wake()', 'chirp()', 'chirp()', 'hum()', 'chirp()', 'sleep()', 'chirp()'),
    target: lines('wake()', '// chirp()', '// chirp()', 'hum()', '// chirp()', 'sleep()', '// chirp()'),
    cursor: at(0, 0),
    solution: 'jI// <Esc>j.2j.2j.',
    retyped: 'jI// <Esc>jI// <Esc>2jI// <Esc>2jI// <Esc>',
  },
  {
    id: 'echo-tags',
    prompt: 'Close the bold tags: add `</b>` to every line that opens one.',
    text: lines('<b>cricket', 'plain grass', '<b>moon', '<b>dew', 'plain stone', '<b>song'),
    target: lines('<b>cricket</b>', 'plain grass', '<b>moon</b>', '<b>dew</b>', 'plain stone', '<b>song</b>'),
    cursor: at(0, 0),
    solution: 'A</b><Esc>2j.j.2j.',
    retyped: 'A</b><Esc>2jA</b><Esc>jA</b><Esc>2jA</b><Esc>',
  },
  {
    id: 'echo-bullets',
    prompt: 'Each plant lost its bullet `* `. The headings stay bare.',
    text: lines('GRASS', 'clover', 'fescue', 'REEDS', 'bulrush', 'cattail', 'sedge'),
    target: lines('GRASS', '* clover', '* fescue', 'REEDS', '* bulrush', '* cattail', '* sedge'),
    cursor: at(0, 0),
    solution: 'jI* <Esc>j.2j.j.j.',
    retyped: 'jI* <Esc>jI* <Esc>2jI* <Esc>jI* <Esc>jI* <Esc>',
  },
];
