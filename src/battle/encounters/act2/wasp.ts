/**
 * Loop Wasp macro trials: 6 to 12 similar lines need the same multi-step edit. Recording it once (`qq` … `q`,
 * ending on the next line) and replaying it (`5@q`, or `@q` then `@@`) fits the key budget; line by line does
 * not, and neither does the dot (each line needs more than one change). Every trial has a header and a footer
 * line, so a counted replay never runs off the end of the buffer. All text is original.
 */
import type { Trial } from '../types';

const at = (row: number, col: number) => ({ row, col });
const lines = (...l: string[]) => l.join('\n');

/** `keys` typed `n` times, joined by `sep`. */
const times = (keys: string, n: number, sep = '') => Array.from({ length: n }, () => keys).join(sep);

interface Spec {
  id: string;
  prompt: string;
  head: string;
  foot: string;
  rows: string[];
  fixed: string[];
  /** The edit for one line, ending on the next line (`j`); recorded into register q. */
  macro: string;
  /** The same edit typed by hand on one line (no trailing `j`). */
  byHand: string;
  best?: string;
}

/** The cursor starts on the header; `j` steps onto the first row to record there. */
function trial(s: Spec): Trial {
  const n = s.rows.length;
  const rec = `jqq${s.macro}q`;
  return {
    id: `trial-${s.id}`,
    prompt: s.prompt,
    text: lines(s.head, ...s.rows, s.foot),
    target: lines(s.head, ...s.fixed, s.foot),
    cursor: at(0, 0),
    solution: `${rec}${n - 1}@q`,
    relay: `${rec}@q${times('@@', n - 2)}`,
    lineByLine: `j${times(s.byHand, n, 'j')}`,
    ...(s.best ? { best: s.best } : {}),
  };
}

export const TRIALS: Trial[] = [
  trial({
    id: 'roster',
    prompt: 'Turn every name into a quoted, indented list item.',
    head: 'roster = [',
    foot: ']',
    rows: ['queen', 'drone', 'worker', 'scout', 'nurse', 'guard'],
    fixed: ['  "queen",', '  "drone",', '  "worker",', '  "scout",', '  "nurse",', '  "guard",'],
    macro: 'I  "<Esc>A",<Esc>j',
    byHand: 'I  "<Esc>A",<Esc>',
  }),
  trial({
    id: 'settings',
    prompt: 'Rewrite every `set name value` as `name = value;`.',
    head: '# wasp settings',
    foot: '# end',
    rows: ['set hp 10', 'set sting 3', 'set speed 7', 'set wings 4', 'set hive 1', 'set mood 0'],
    fixed: ['hp = 10;', 'sting = 3;', 'speed = 7;', 'wings = 4;', 'hive = 1;', 'mood = 0;'],
    macro: '0dwea =<Esc>A;<Esc>j',
    byHand: '0dwea =<Esc>A;<Esc>',
  }),
  trial({
    id: 'prices',
    prompt: 'Put each price before its fruit.',
    head: 'PRICES',
    foot: 'END',
    rows: ['pear 4', 'plum 2', 'fig 9', 'quince 5', 'medlar 7', 'cherry 3'],
    fixed: ['4 pear', '2 plum', '9 fig', '5 quince', '7 medlar', '3 cherry'],
    macro: '0dwA <Esc>pxj',
    byHand: '0dwA <Esc>px',
  }),
  trial({
    id: 'stock',
    prompt: 'Every entry needs a colon after its name and a comma at its end.',
    head: 'stock = {',
    foot: '}',
    rows: ['moss 3', 'fern 8', 'reed 5', 'rush 2', 'sedge 6', 'briar 4', 'thistle 1'],
    fixed: ['moss: 3,', 'fern: 8,', 'reed: 5,', 'rush: 2,', 'sedge: 6,', 'briar: 4,', 'thistle: 1,'],
    macro: '0ea:<Esc>A,<Esc>j',
    byHand: '0ea:<Esc>A,<Esc>',
  }),
  trial({
    id: 'chapters',
    prompt: 'Make every chapter a heading: `## ` in front, and a capital C.',
    head: '<!-- the hive book -->',
    foot: '<!-- end -->',
    rows: ['chapter one', 'chapter two', 'chapter three', 'chapter four', 'chapter five', 'chapter six'],
    fixed: ['## Chapter one', '## Chapter two', '## Chapter three', '## Chapter four', '## Chapter five', '## Chapter six'],
    macro: 'I## <Esc>w~j',
    byHand: 'I## <Esc>w~',
  }),
  trial({
    id: 'flight-log',
    prompt: 'Move every time to the front of its line, in brackets.',
    head: 'FLIGHT LOG',
    foot: 'END',
    rows: ['buzz 09:14 north', 'hover 09:20 east', 'dart 09:31 south', 'loop 09:47 west', 'land 10:02 hive', 'rest 10:15 hive'],
    fixed: ['[09:14] buzz north', '[09:20] hover east', '[09:31] dart south', '[09:47] loop west', '[10:02] land hive', '[10:15] rest hive'],
    macro: '0WdWI[<Esc>pi]<Esc>j',
    byHand: '0WdWI[<Esc>pi]<Esc>',
  }),
  trial({
    id: 'bells',
    prompt: 'Every hive bell rings twice: double each `ding`.',
    head: 'bells:',
    foot: '-- quiet --',
    rows: ['north hive: ding', 'south hive: ding', 'old hive: ding', 'new hive: ding', 'queen hive: ding', 'river hive: ding', 'hill hive: ding', 'barn hive: ding'],
    fixed: ['north hive: ding-ding!', 'south hive: ding-ding!', 'old hive: ding-ding!', 'new hive: ding-ding!', 'queen hive: ding-ding!', 'river hive: ding-ding!', 'hill hive: ding-ding!', 'barn hive: ding-ding!'],
    macro: '$yiwA-<Esc>pa!<Esc>j',
    byHand: '$yiwA-<Esc>pa!<Esc>',
  }),
];
