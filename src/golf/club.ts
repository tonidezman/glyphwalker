import { holeById, type Hole } from './holes';
import type { PolicyId } from './policy';

/** One hole played under a card's rule, with its own par. */
export interface RuleRow {
  /** The hole it remixes. */
  hole: string;
  /** Par under the rule (the tests replay it with the policy on). */
  solution: string;
  /** A straightforward route under the rule: the silver line sits halfway between it and par. */
  naive: string;
  /** A nudge for this hole under the rule; the card's theme stands in without one. */
  hint?: string;
}

/** Club Rules: a key policy, and old holes to replay under it. */
export interface RuleCard {
  id: string;
  name: string;
  /** The rule in a few words. */
  rule: string;
  /** How to think under the rule. */
  theme: string;
  policy: PolicyId;
  rows: RuleRow[];
}

export const RULE_CARDS: readonly RuleCard[] = [
  {
    id: 'off-home-row',
    name: 'Off the Home Row',
    rule: 'No hjkl',
    theme: 'h j k l and the arrows stay still. Travel with w e b, f t, + -, G and searches.',
    policy: 'no-hjkl',
    rows: [
      { hole: 'g9', solution: 'eXp', naive: 'cwthe<Esc>', hint: 'e lands on the last letter of the word, and X deletes the one before the cursor.' },
      { hole: 'h5', solution: '+dd+.+.', naive: '+dd+dd+dd', hint: '+ goes down a line to its first letter: a j that never needs a column.' },
      { hole: 'g28', solution: '4GdG', naive: 'Gdddddd', hint: 'A count in front of G goes to that line.' },
      { hole: 'g29', solution: '+>+3+.', naive: '+>>+>>2+>>+>>', hint: '>+ shifts this line and the next. 3+ walks three lines down.' },
      { hole: 'g43', solution: 'V+10<C-a>G.', naive: '10<C-a>+10<C-a>3+10<C-a>', hint: 'Visual mode moves with + too, and Ctrl-A on a selection adds to every line of it.' },
    ],
  },
  {
    id: 'quill-down',
    name: 'Quill Down',
    rule: 'No Insert mode',
    theme: 'Not one letter typed in Insert mode: the command line, registers and puts do the writing.',
    policy: 'no-insert',
    rows: [
      { hole: 'h2', solution: ':s/s/& really<CR>', naive: ':s/is fun/is really fun/<CR>', hint: 'In a :s replacement, & is the text that matched.' },
      { hole: 'h4', solution: ':s/$/\\rbanana<CR>', naive: ':1s/$/\\rbanana/<CR>', hint: 'In a :s replacement, \\r breaks the line.' },
      { hole: 'g14', solution: ':s/B.*/"&"<CR>', naive: ':s/Blink/"Blink"/<CR>', hint: 'Match the name with a pattern, and wrap & in quotes.' },
      { hole: 'g40', solution: ':s/la/& &/g<CR>@:@@', naive: ':s/la/la la la la la la la la/<CR>', hint: 'Double every la, then double them again: @: repeats the last command line, and @@ repeats that.' },
      { hole: 'g45', solution: String.raw`Wye:%s/?\+/<C-r>0<CR>`, naive: ':2,3s/???/Glyphwalker/<CR>', hint: 'On the command line Ctrl-R 0 types your last yank, so :s can put the name in for you.' },
    ],
  },
  {
    id: 'uncounted',
    name: 'Uncounted',
    rule: 'No counts',
    theme: 'No number in front of a command. Visual mode, dots and longer motions do the counting.',
    policy: 'no-counts',
    rows: [
      { hole: 'g12', solution: '<C-a>....', naive: ':s/7/12/<CR>', hint: 'The dot repeats Ctrl-A, one at a time.' },
      { hole: 'g13', solution: 'VGJ', naive: 'JJJJJ', hint: 'J joins every line of a Visual selection.' },
      { hole: 'g15', solution: 'wgUe', naive: 'wcwTHIS<Esc>', hint: 'gU takes a motion like any operator: e reaches the end of the word.' },
      { hole: 'g44', solution: 'Ypppp', naive: 'yypyypyypyyp', hint: 'p puts the same line again and again without a new yank.' },
      { hole: 'g54', solution: 'Dpppppp', naive: 'A|-|-|-|-|-<Esc>', hint: 'D cuts the post into the register, and every p after puts it back once more.' },
    ],
  },
  {
    id: 'one-liner',
    name: 'The One-Liner',
    rule: 'One command line only',
    theme: 'The whole hole is one Ex command: no other keys. Chain commands with | if you must.',
    policy: 'one-line',
    rows: [
      { hole: 'g10', solution: ':m2<CR>', naive: ':1d|pu<CR>', hint: ':m moves the current line below the line you name.' },
      { hole: 'g13', solution: ':%j<CR>', naive: ':1,6j<CR>', hint: ':j joins a range of lines, and % is all of them.' },
      { hole: 'h5', solution: ':g/d/d<CR>', naive: ':2d|3d|4d<CR>', hint: ':g/pattern/d deletes every line that matches.' },
      { hole: 'g19', solution: ':s/!.*/!<CR>', naive: ':s/!!!!!!/!/<CR>', hint: 'Match from the first ! to the end of the line, and keep one.' },
      { hole: 'g11', solution: ':%s/ b..<CR>', naive: ':1,3s/buy //<CR>', hint: 'A dot in a pattern matches any character, and a :s with no replacement deletes the match.' },
    ],
  },
  {
    id: 'no-erasers',
    name: 'No Erasers',
    rule: 'No x or X',
    theme: 'x and X are gone. dl, dh, D, s and text objects still cut.',
    policy: 'no-x',
    rows: [
      { hole: 'h1', solution: 'Wdl', naive: 'fWcl<Esc>', hint: 'dl deletes the character under the cursor, as x would.' },
      { hole: 'g9', solution: 'ldlp', naive: 'cwthe<Esc>', hint: 'dl then p swaps a pair as well as xp does.' },
      { hole: 'g19', solution: 'wlD', naive: '$dhdhdhdhdh', hint: 'The marks are a word of their own: step onto the second and cut to the end.' },
      { hole: 'g18', solution: 'fmdlpjil<Esc>;dlpJD', naive: 'fmdlpjil<Esc>fmdlpjdd', hint: 'dl deletes the letter under the cursor, so dlp swaps a pair as xp did.' },
      { hole: 'sc-hub', solution: 'jtldhpY3p', naive: 'jwwwldlpyypyypyyp', hint: 'dh deletes the character before the cursor, as X would.' },
    ],
  },
  {
    id: 'no-echoes',
    name: 'No Echoes',
    rule: 'No dot',
    theme: 'The dot is silent. Counts, Visual blocks and the command line repeat for you.',
    policy: 'no-dot',
    rows: [
      { hole: 'h5', solution: ':g/d/d<CR>', naive: 'jddjddjdd', hint: ':g/pattern/d deletes every line that matches.' },
      { hole: 'g41', solution: '<C-v>G$A;<Esc>', naive: 'A;<Esc>jA;<Esc>jA;<Esc>', hint: 'In a Ctrl-V block, $A appends to the end of every line, long or short.' },
      { hole: 'g21', solution: ':s/,/;/g<CR>', naive: 'f,r;f,r;f,r;', hint: 'One :s with the g flag changes every comma on the line.' },
      { hole: 'g39', solution: 'ft<C-v>2jecdone<Esc>', naive: 'citdone<Esc>jcitdone<Esc>jcitdone<Esc>', hint: 'The three todos line up: change them as one Ctrl-V block.' },
      { hole: 'g43', solution: ':%s/1/2<CR>', naive: '10<C-a>j10<C-a>jj10<C-a>', hint: 'Every 10 starts with the only 1s in the file.' },
    ],
  },
  // Act III: the Lattice's holes again, first with every change made on the command line, then with no selections
  {
    id: 'edicts',
    name: 'Edicts',
    rule: 'Command line only',
    theme: 'Normal mode may move, search and select, but every change is a : command. :normal is off too.',
    policy: 'ex-only',
    rows: [
      { hole: 'g98', solution: String.raw`:%s/ \{6}/<CR>`, naive: ':%s/      //<CR>', hint: String.raw`\{6} matches exactly six of what comes before it, and :s takes the first six spaces on each line.` },
      { hole: 'g100', solution: String.raw`:%s/.\zs.*/\L&<CR>`, naive: String.raw`:%s/\v(.)(.*)/\1\L\2<CR>`, hint: String.raw`\zs starts the match after the first letter, and \L lowers all that follows.` },
      { hole: 'g97', solution: ':2,4s/.*/  &;<CR>', naive: ':2,4s/^/  /|2,4s/$/;<CR>', hint: 'One :s can indent and seal a line at once: put & between the two spaces and the semicolon.' },
      { hole: 'g96', solution: String.raw`:%s/ \ze\w/ | /g<CR>`, naive: String.raw`:%s/ \(\w\)/ | \1/g<CR>`, hint: String.raw`Each column starts after a space. \ze ends the match before the word, so only the space is replaced.` },
      { hole: 'ut-hub', solution: String.raw`:3s/#/./g|%s/#\{5}\zs#/.<CR>`, naive: String.raw`:%s/^#####\zs#/./|3s/#/./g<CR>`, hint: String.raw`Clear the cross road with :3s first. Then on every line, the sixth # is the one after five: #\{5}\zs#.` },
    ],
  },
  {
    id: 'weaver-sleeps',
    name: 'The Weaver Sleeps',
    rule: 'No Visual mode',
    theme: 'v, V and Ctrl-V stay shut. Counts, operators, the dot and the command line do the choosing.',
    policy: 'no-visual',
    rows: [
      { hole: 'g94', solution: '3w6r#+18r#', naive: '3wc$######<Esc>+c4e##################<Esc>', hint: 'r takes a count: 6r# replaces six characters with #, and + starts the next line.' },
      { hole: 'g100', solution: 'lgu$j.j.j.', naive: 'lgu$jgu$jgu$jgu$', hint: 'gu$ lowers the rest of the line, and j keeps the column for the dot.' },
      { hole: 'g98', solution: 'el6xj.j.j.', naive: 'el6xj6xj6xj6x', hint: 'Every gap has six spaces too many from the same column: 6x, then j and the dot.' },
      { hole: 'g97', solution: 'jA;<Esc>j.j.>2k', naive: 'jA;<Esc>>>jA;<Esc>>>jA;<Esc>>>', hint: 'Seal one line, let the dot seal the next two, then >2k shifts all three at once.' },
      { hole: 'g95', solution: String.raw`:%s/\d w/many w<CR>`, naive: 'f0smany<Esc>+3W.+3W.+3W.', hint: String.raw`Each smudged tally is a digit just before " w": \d w finds it on every line.` },
    ],
  },
];

/** The id a rule row's bests and ghosts are kept under. */
export const ruleRowId = (card: RuleCard, row: RuleRow) => `${card.id}/${row.hole}`;

/** A rule row as a hole of its own: the base hole's buffers, the row's routes, and a score id of its own. */
export function ruleHole(card: RuleCard, row: RuleRow): Hole {
  const base = holeById(row.hole);
  return { ...base, id: ruleRowId(card, row), solution: row.solution, naive: row.naive, best: undefined, hint: row.hint ?? card.theme };
}
