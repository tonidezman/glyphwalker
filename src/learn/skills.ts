/**
 * The skill taxonomy: 120 Vim skills the engine supports, in nine belts from White to Black. The skills the
 * Undertext (Act III) teaches are listed by region in src/learn/undertext.ts.
 *
 * Ids are `family.name` (mo motions, op operators, to text objects, ct counts, dot repeat, put puts,
 * reg registers, mac macros, vis Visual mode, mk marks, se search and regex, ex command line, num
 * increments, cs case, jn joins, un undo, in Insert mode). A prerequisite is never in a later belt.
 *
 * `tags` are the Challenge.skills tags (the Forge's vocabulary) that drill a skill; `drills` are recipes
 * for example drills (src/learn/drills.ts): keys run on a practice snippet, where ‹c› is a character
 * ahead on the line, ‹b› one behind, ‹lw› a word on the line, ‹LW› such a word with its case flipped, ‹w› a
 * word on another line, ‹W› such a word with its case flipped, ‹t› a word to type and ‹x› a character to type. Keys before a » are typed for the
 * player before the round starts (a change to undo, an insert to resume).
 */

export interface Skill {
  id: string;
  name: string;
  /** Example keys in Vim notation. */
  keys: readonly string[];
  prereqs: readonly string[];
  /** 1 White to 9 Black. */
  belt: number;
  /** One short line for the skill tree. */
  about: string;
  tags?: readonly string[];
  drills?: readonly string[];
}

export interface Belt {
  n: number;
  name: string;
  theme: string;
  color: string;
}

export const BELTS: readonly Belt[] = [
  { n: 1, name: 'White', theme: 'Home Row', color: '#eef1f8' },
  { n: 2, name: 'Yellow', theme: 'Word and Line', color: '#ffcd75' },
  { n: 3, name: 'Orange', theme: 'Aim', color: '#ef7d57' },
  { n: 4, name: 'Green', theme: 'Objects', color: '#a7f070' },
  { n: 5, name: 'Blue', theme: 'Selection', color: '#41a6f6' },
  { n: 6, name: 'Purple', theme: 'Registers and Marks', color: '#b48cf0' },
  { n: 7, name: 'Brown', theme: 'Command Line', color: '#c08a5a' },
  { n: 8, name: 'Red', theme: 'Automation', color: '#e0526c' },
  { n: 9, name: 'Black', theme: 'Wizard', color: '#3a3d52' },
];

/** Stage names, 0 to 5. */
export const STAGES = ['unseen', 'introduced', 'practised', 'fluent', 'transferred', 'automatic'] as const;

type Extra = Pick<Skill, 'tags' | 'drills'>;
const sk = (belt: number, id: string, name: string, keys: string[], prereqs: string[], about: string, extra: Extra = {}): Skill => ({
  id,
  name,
  keys,
  prereqs,
  belt,
  about,
  ...extra,
});

export const SKILLS: readonly Skill[] = [
  // ---------- 1 White: Home Row ----------
  sk(1, 'mo.hjkl', 'Home-row steps', ['h', 'j', 'k', 'l'], [], 'Step one cell at a time: h left, j down, k up, l right.', {
    tags: ['h', 'j', 'k', 'l'],
    drills: ['jjl', 'jll', 'kkh', 'jhh', 'kll'],
  }),
  sk(1, 'mo.word', 'Word hops', ['w', 'b'], ['mo.hjkl'], 'w leaps to the start of the next word, b back to the previous one.', {
    tags: ['w', 'b'],
    drills: ['ww', 'www', 'bb', 'wwb'],
  }),
  sk(1, 'mo.line-edge', 'Line ends', ['0', '$'], ['mo.hjkl'], '0 dashes to the first column, $ to the last character.', {
    tags: ['0', '$'],
    drills: ['$', '0', 'j$', 'k0'],
  }),
  sk(1, 'mo.file-edge', 'Buffer top and bottom', ['gg', 'G'], ['mo.hjkl'], 'gg jumps to the first line, G to the last.', {
    tags: ['gg', 'G'],
    drills: ['G', 'gg'],
  }),
  sk(1, 'ct.motion', 'Counted motions', ['3w', '5j', '2e'], ['mo.word'], 'A count in front of a motion repeats it: 3w hops three words.', {
    tags: ['count'],
    drills: ['3w', '2j', '4l', '2e', '3b', '2w'],
  }),
  sk(1, 'op.x', 'Delete characters', ['x', 'X'], ['mo.hjkl'], 'x deletes the character under the cursor, X the one before it.', {
    tags: ['x', 'X'],
    drills: ['x', 'X', 'lx', 'wx'],
  }),
  sk(1, 'op.replace', 'Replace a character', ['r'], ['op.x'], 'r and one key overwrite the character under the cursor.', {
    tags: ['r', 'r<CR>'],
    drills: ['r‹x›', 'wr‹x›', 'er‹x›'],
  }),
  sk(1, 'un.undo', 'Undo', ['u'], [], 'u takes back the last change.', {
    drills: ['dd»u', 'dw»u', 'A ‹t›<Esc>»u', 'J»u', 'ciw‹t›<Esc>»u'],
  }),
  sk(1, 'un.redo', 'Redo', ['<C-r>'], ['un.undo'], 'Ctrl-R brings back what u took away.', {
    drills: ['ddu»<C-r>', 'dwu»<C-r>', 'A ‹t›<Esc>u»<C-r>', 'Ju»<C-r>'],
  }),
  sk(1, 'in.insert', 'Insert and append', ['i', 'a', '<Esc>'], ['mo.hjkl'], 'i types before the cursor, a after it; Esc returns to Normal mode.', {
    tags: ['i', 'a'],
    drills: ['i‹t› <Esc>', 'a ‹t›<Esc>', 'wi‹t› <Esc>'],
  }),
  sk(1, 'in.line-ends', 'Insert at line ends', ['I', 'A'], ['in.insert'], 'I starts typing at the beginning of the line, A at its end.', {
    tags: ['I', 'A'],
    drills: ['A;<Esc>', 'I// <Esc>', 'A ‹t›<Esc>', 'I‹t› <Esc>'],
  }),
  sk(1, 'in.open', 'Open a line', ['o', 'O'], ['in.insert'], 'o opens a fresh line below and starts typing; O opens one above.', {
    tags: ['o', 'O'],
    drills: ['o‹t›<Esc>', 'O‹t›<Esc>'],
  }),
  sk(1, 'in.escape', 'Escape from the home row', ['<C-[>'], ['in.insert'], 'Ctrl-[ leaves Insert mode like Esc, without leaving the home row.', {
    drills: ['A!<C-[>', 'o‹t›<C-[>'],
  }),

  // ---------- 2 Yellow: Word and Line ----------
  sk(2, 'mo.word-end', 'Word ends', ['e', 'ge'], ['mo.word'], 'e lands on the last letter of a word, ge on the end of the one before.', {
    tags: ['e', 'ge'],
    drills: ['e', 'ee', '2e', 'ge', 'wge'],
  }),
  sk(2, 'mo.bigword', 'WORD hops', ['W', 'B', 'E', 'gE'], ['mo.word-end'], 'W B E treat everything between spaces as one WORD, punctuation and all.', {
    tags: ['W', 'B', 'E', 'gE'],
    drills: ['W', 'WW', 'E', 'B', '2W'],
  }),
  sk(2, 'mo.first-nonblank', 'First and last non-blank', ['^', 'g_'], ['mo.line-edge'], '^ skips the indent to the first real character; g_ finds the last one.', {
    tags: ['^', 'g_'],
    drills: ['^', 'j^', 'g_'],
  }),
  sk(2, 'mo.goto-line', 'Jump to line N', ['7G', '3gg', ':7<CR>'], ['mo.file-edge', 'ct.motion'], 'A count before G or gg, or :N, jumps straight to line N.', {
    drills: ['3G', '2gg', ':4<CR>', '5G'],
  }),
  sk(2, 'mo.paragraph', 'Paragraph jumps', ['{', '}'], ['mo.file-edge'], '} jumps to the next empty line, { to the previous one.', {
    drills: ['}', '{', '2}'],
  }),
  sk(2, 'cs.tilde', 'Toggle case', ['~', '4~'], ['op.x'], '~ flips the case of the character under the cursor and moves on.', {
    tags: ['~'],
    drills: ['~', '3~', 'w~'],
  }),
  sk(2, 'op.delete', 'Delete with a motion', ['dw', 'de', 'd$', 'D', 'd0'], ['op.x', 'mo.word'], 'd and a motion delete what the motion crosses: dw a word, d$ the rest of the line.', {
    tags: ['dw', 'de', 'db', 'd$', 'D', 'd0', 'd^'],
    drills: ['dw', 'de', 'db', 'd$', 'D', 'd0', 'wdw', 'wD'],
  }),
  sk(2, 'op.delete-line', 'Delete whole lines', ['dd', '3dd'], ['op.delete'], 'dd deletes the whole line, wherever the cursor is on it.', {
    tags: ['dd'],
    drills: ['dd', 'jdd', 'kdd'],
  }),
  sk(2, 'op.change', 'Change with a motion', ['cw', 'ce', 'c$', 'C'], ['op.delete', 'in.insert'], 'c deletes like d and leaves you typing the replacement.', {
    tags: ['cw', 'ce', 'cb', 'c$', 'C'],
    drills: ['cw‹t›<Esc>', 'ce‹t›<Esc>', 'C‹t›<Esc>', 'c$‹t›<Esc>'],
  }),
  sk(2, 'op.change-line', 'Change the whole line', ['cc', 'S'], ['op.change'], 'cc or S empties the line and starts typing.', {
    tags: ['cc', 'S'],
    drills: ['cc‹t›<Esc>', 'S‹t›<Esc>'],
  }),
  sk(2, 'op.subst-char', 'Substitute characters', ['s', '3s'], ['op.change'], 's swaps the character under the cursor for whatever you type.', {
    tags: ['s'],
    drills: ['s‹t›<Esc>', '2s‹t›<Esc>', '3s‹t›<Esc>'],
  }),
  sk(2, 'ct.operator', 'Count an edit', ['3dd', 'd2w', '4x', '2cw'], ['ct.motion', 'op.delete'], 'Counts work on edits too: 3dd, d2w, 4x.', {
    tags: ['count'],
    drills: ['2dd', 'd2w', '3x', '2cw‹t›<Esc>', '3r‹x›'],
  }),
  sk(2, 'dot.repeat', 'Repeat the last change', ['.'], ['op.x'], 'The dot repeats your last change, exactly as you typed it.', {
    tags: ['.'],
    drills: ['x.', 'dw.', 'dd.', 'A;<Esc>.'],
  }),
  sk(2, 'jn.join', 'Join lines', ['J', '3J'], ['op.delete-line'], 'J pulls the next line up onto this one, with one space between.', {
    tags: ['J'],
    drills: ['J', '3J', 'jJ'],
  }),
  sk(2, 'num.step', 'Increment and decrement', ['<C-a>', '<C-x>'], ['mo.hjkl'], 'Ctrl-A adds one to the next number on the line; Ctrl-X subtracts one.', {
    tags: ['<C-a>', '<C-x>'],
    drills: ['<C-a>', '<C-x>', 'j<C-a>'],
  }),

  // ---------- 3 Orange: Aim ----------
  sk(3, 'mo.find', 'Find a character', ['f(', 'F,'], ['mo.word'], 'f and a character jump onto its next appearance on the line; F looks back.', {
    tags: ['f', 'F'],
    drills: ['f‹c›', 'F‹b›'],
  }),
  sk(3, 'mo.till', 'Stop before a character', ['t)', 'T('], ['mo.find'], 't stops just before the character, T just after it when looking back.', {
    tags: ['t', 'T'],
    drills: ['t‹c›', 'T‹b›'],
  }),
  sk(3, 'mo.find-repeat', 'Repeat a find', [';', ','], ['mo.find'], '; repeats the last f or t, and , repeats it the other way.', {
    tags: [';', ','],
    drills: ['f‹c›;', 't‹c›;', 'f‹c›;;', 'f‹c›;,'],
  }),
  sk(3, 'mo.match', 'Matching bracket', ['%'], ['mo.find'], '% jumps between a bracket and its partner.', {
    drills: ['%', 'f(%', 'f{%', 'f[%'],
  }),
  sk(3, 'op.find-target', 'Operate up to a character', ['dt,', 'df)', 'ct"', 'yt='], ['op.delete', 'mo.till'], 'An operator with f or t edits up to a character: dt, deletes to the comma.', {
    drills: ['dt‹c›', 'df‹c›', 'ct‹c›‹t›<Esc>', 'dT‹b›', 'cf‹c›‹t›<Esc>'],
  }),
  sk(3, 'op.match-target', 'Operate to the partner bracket', ['d%', 'c%', 'y%'], ['op.delete', 'mo.match'], 'd% deletes from a bracket through its partner.', {
    drills: ['f(d%', 'f[d%', 'f{d%', 'f(c%()<Esc>'],
  }),
  sk(3, 'se.search', 'Search', ['/word<CR>', '?word<CR>'], ['mo.find'], '/ searches forward for a pattern, ? searches backward.', {
    tags: ['/', '?'],
    drills: ['/‹w›<CR>', '?‹w›<CR>'],
  }),
  sk(3, 'se.next', 'Next match', ['n', 'N'], ['se.search'], 'n goes to the next match of the last search, N to the previous one.', {
    tags: ['n', 'N'],
    drills: ['/‹w›<CR>n', '/‹w›<CR>N', '?‹w›<CR>n'],
  }),
  sk(3, 'se.star', 'Search the word under the cursor', ['*', '#'], ['se.next'], '* searches forward for the word under the cursor, # backward.', {
    tags: ['*', '#'],
    drills: ['*', '#', '*n', 'w*'],
  }),
  sk(3, 'op.yank', 'Yank', ['yw', 'y$', 'yy', 'Y'], ['op.delete'], 'y copies what a motion covers; yy copies the line.', {
    tags: ['yy', 'yiw'],
    drills: ['yyP', 'ywP', 'y$P', 'yiwP'],
  }),
  sk(3, 'put.put', 'Put', ['p', 'P'], ['op.yank'], 'p puts what you yanked or deleted after the cursor, P before it.', {
    tags: ['p', 'P'],
    // ywP and yeP put in place, so a newcomer's drill needs nothing from a higher belt (a put after a move is put.linewise)
    drills: ['ywP', 'yeP', 'yiw$p', 'yyjp', 'ywwP', 'yiwjP'],
  }),
  sk(3, 'put.swap', 'Cut and put', ['xp', 'ddp', 'dwwP'], ['put.put', 'op.delete-line'], 'Delete, then put somewhere else: xp swaps two letters, ddp two lines.', {
    tags: ['xp', 'ddp'],
    drills: ['xp', 'ddp', 'ddkP', 'dwwP'],
  }),
  sk(3, 'put.dup', 'Duplicate a line', ['yyp', 'yyP', ':t.'], ['put.put'], 'yyp copies the line and puts the copy right below it.', {
    tags: ['yyp'],
    drills: ['yyp', 'yyP', ':t.<CR>'],
  }),
  sk(3, 'dot.move-repeat', 'Move, then repeat', ['j.', 'w.', 'n.', ';.'], ['dot.repeat', 'mo.find-repeat'], 'Make a change once, then move and press . wherever it is needed again.', {
    tags: ['.'],
    drills: ['A;<Esc>j.', 'dwj.', 'x2l.', 'I# <Esc>j.j.'],
  }),
  sk(3, 'un.chunks', 'Undo in chunks', ['3u'], ['un.redo', 'in.insert'], 'A count undoes several changes at once; a whole Insert session is one change.', {
    drills: ['xxx»3u', 'dwdw»2u', 'ddjdd»2u', 'A ‹t›<Esc>A ‹t›<Esc>»2u'],
  }),

  // ---------- 4 Green: Objects ----------
  sk(4, 'to.word', 'Inner word', ['ciw', 'diw', 'yiw'], ['op.change'], 'iw is the word under the cursor, from anywhere inside it.', {
    tags: ['ciw', 'diw', 'yiw'],
    drills: ['diw', 'ciw‹t›<Esc>', 'wdiw', 'yiwP'],
  }),
  sk(4, 'to.a-word', 'A word', ['daw', 'caw', 'yaw'], ['to.word'], 'aw is the word and the space after it, so daw leaves no gap.', {
    tags: ['daw', 'caw'],
    drills: ['daw', 'wdaw', 'caw‹t› <Esc>'],
  }),
  sk(4, 'to.bigword', 'WORD objects', ['ciW', 'daW'], ['to.a-word', 'mo.bigword'], 'iW and aW take a whole space-separated WORD.', {
    drills: ['daW', 'ciW‹t›<Esc>', 'diW'],
  }),
  sk(4, 'to.quote', 'Inside quotes', ['ci"', "di'", 'da"'], ['to.word'], 'i" is the text between the quotes; it even finds quotes later on the line.', {
    tags: ['ci"', "ci'"],
    drills: ['ci"‹t›<Esc>', 'di"', "ci'‹t›<Esc>", 'da"', "di'"],
  }),
  sk(4, 'to.paren', 'Inside parentheses', ['ci(', 'di)', 'dab'], ['to.word', 'mo.match'], 'i( is everything between the parentheses around the cursor.', {
    tags: ['di(', 'ci('],
    drills: ['di(', 'ci(‹t›<Esc>', 'da(', 'dib'],
  }),
  sk(4, 'to.bracket', 'Square and angle brackets', ['ci[', 'da]', 'ci<'], ['to.paren'], 'i[ and i< work like i( for square and angle brackets.', {
    drills: ['di[', 'ci[‹t›<Esc>', 'da[', 'di<'],
  }),
  sk(4, 'to.brace', 'Brace blocks', ['ci{', 'di}', 'daB'], ['to.paren'], 'i{ is the inside of a brace block, even across lines.', {
    drills: ['di{', 'ci{‹t›<Esc>', 'da{', 'diB'],
  }),
  sk(4, 'to.paragraph', 'Paragraph object', ['dip', 'dap', 'yap'], ['to.word', 'mo.paragraph'], 'ip is the paragraph around the cursor; ap adds the blank line after it.', {
    drills: ['dap', 'dip', 'yapP'],
  }),
  sk(4, 'op.line-range', 'Operate over lines', ['dj', 'dk', 'dG', 'd}'], ['op.delete-line', 'mo.paragraph'], 'With j, k, gg or G an operator takes whole lines: dj deletes two. d} does too from the start of a line.', {
    tags: ['dj', 'd'],
    drills: ['dj', 'dk', 'dG', 'dgg', 'd}', 'yjP'],
  }),
  sk(4, 'op.indent', 'Shift lines', ['>>', '<<', '3>>', '>ip'], ['op.delete-line'], '>> indents the line and << outdents it; > takes a motion too.', {
    tags: ['>>', '<<', '>', '<'],
    drills: ['>>', '<<', '2>>', '>j', '>ip'],
  }),
  sk(4, 'cs.operator', 'Case operators', ['gUiw', 'guu', 'g~w', 'gUU'], ['to.word', 'op.delete'], 'gU uppercases what a motion covers, gu lowercases it, g~ flips it.', {
    tags: ['g~', 'gU', 'gu'],
    drills: ['gUiw', 'guiw', 'g~w', 'gUU', 'guu', 'gUe'],
  }),
  sk(4, 'put.linewise', 'Line puts and word puts', ['yyjp', 'yiwjp'], ['put.put', 'to.word'], 'A yanked line goes in below the cursor line; a yanked word goes in after the cursor.', {
    drills: ['yyjp', 'yiwjp', 'yyjP', 'yiwjP'],
  }),
  sk(4, 'dot.craft', 'Changes made to repeat', ['A;<Esc>', 'ciw', 'daw'], ['dot.move-repeat', 'to.word'], 'Shape a change so the dot can repeat it anywhere: A; rather than $a;, ciw rather than bcw.', {
    drills: ['A;<Esc>j.', 'ciw‹t›<Esc>w.', 'dawj.', 'I- <Esc>j.'],
  }),
  sk(4, 'mo.line-hop', 'Line hops', ['+', '-', '<CR>'], ['mo.first-nonblank'], '+ and Enter go to the first non-blank of the next line, - of the previous one.', {
    drills: ['+', '-', '2+', '<CR>'],
  }),
  sk(4, 'num.count', 'Add or subtract N', ['5<C-a>', '10<C-x>'], ['num.step', 'ct.operator'], 'A count on Ctrl-A or Ctrl-X changes a number by that much.', {
    drills: ['5<C-a>', '3<C-x>', '10<C-a>', '7<C-x>'],
  }),

  // ---------- 5 Blue: Selection ----------
  sk(5, 'vis.char', 'Visual mode', ['v'], ['op.delete'], 'v starts a selection; move to grow it, then press an operator.', {
    drills: ['vjd', 'v2ed', 'vf‹c›d', 'vf‹c›c‹t›<Esc>', 'vey$p'],
  }),
  sk(5, 'vis.line', 'Line selection', ['V', 'Vjd', 'Vj>'], ['op.delete-line'], 'V selects whole lines.', {
    tags: ['V'],
    drills: ['Vjd', 'Vj>', 'Vjjd', 'VkJ'],
  }),
  sk(5, 'vis.block', 'Block selection', ['<C-v>jjI', '<C-v>j$A', '<C-v>jc'], ['vis.line'], 'Ctrl-V selects a rectangle; I, A or c then types on every row of it, and $ stretches it to each line end.', {
    tags: ['<C-v>'],
    drills: ['<C-v>jI# <Esc>', '<C-v>jjd', '<C-v>j$A;<Esc>', '<C-v>jjr-', '<C-v>jc‹t›<Esc>', '<C-v>jeU'],
  }),
  sk(5, 'vis.object', 'Select by object', ['viw', 'vi(', 'vip'], ['vis.char', 'to.paren'], 'Text objects select in Visual mode too: viw, vi(, vip.', {
    drills: ['viwd', 'vi(d', 'vipd', 'vi"c‹t›<Esc>', 'vawd'],
  }),
  sk(5, 'vis.other-end', 'Swap the selection end', ['o'], ['vis.char'], 'o jumps to the other end of the selection, so you can grow it that way.', {
    drills: ['Vjokd', 'vjohd', 'veobd'],
  }),
  sk(5, 'vis.reselect', 'Reselect', ['gv'], ['vis.line'], 'gv selects the last selection again.', {
    tags: ['vis.reselect'],
    drills: ['Vj>gv>', 'Vjdgvd'],
  }),
  sk(5, 'vis.ops', 'Selection edits', ['U', 'u', '~', 'J', 'r'], ['vis.char'], 'On a selection, U uppercases, u lowercases, ~ flips, J joins and r fills.', {
    tags: ['vis.ops'],
    drills: ['veU', 'vjJ', 'Vu', 'v3l~', 'ver‹x›'],
  }),
  sk(5, 'op.overtype', 'Replace mode', ['R'], ['op.replace'], 'R types over the existing text instead of pushing it along.', {
    drills: ['R‹t›<Esc>', 'wR‹t›<Esc>'],
  }),
  sk(5, 'ct.insert', 'Repeat an insert', ['3ix<Esc>', '5A!<Esc>', '3o<Esc>'], ['in.line-ends', 'ct.operator'], 'A count before i, A or o types the text that many times.', {
    drills: ['3i-<Esc>', '5A!<Esc>', '2o‹t›<Esc>', '3a=<Esc>'],
  }),
  sk(5, 'in.erase', 'Erase while typing', ['<C-w>', '<C-u>', '<C-h>'], ['in.insert'], 'In Insert mode Ctrl-W erases a word and Ctrl-U the whole insert.', {
    drills: ['A<C-w>‹t›<Esc>', 'A<C-w><C-w>‹t›<Esc>', 'A<C-u>‹t›<Esc>'],
  }),
  sk(5, 'mk.last-insert', 'Resume the last insert', ['gi'], ['in.line-ends'], 'gi goes back to where you last typed and starts typing again.', {
    drills: ['wi‹t› <Esc>G»gi‹t› <Esc>', 'ea ‹t›<Esc>gg»gi ‹t›<Esc>', 'wwi‹t› <Esc>G»gi‹t› <Esc>'],
  }),
  sk(5, 'to.tag', 'Tag objects', ['cit', 'dat'], ['to.brace'], 'it is the text between an opening and a closing tag; at includes the tags.', {
    drills: ['dit', 'cit‹t›<Esc>', 'dat'],
  }),
  sk(5, 'to.nested', 'Counted objects', ['d2aw', '2di(', 'c2aw'], ['to.paren', 'ct.operator'], 'A count grows an object: d2aw takes two words, 2di( the second pair of parentheses out.', {
    drills: ['d2aw', 'c2aw‹t› <Esc>', 'd2i(', '2daw'],
  }),
  sk(5, 'dot.search-formula', 'Search, change, repeat', ['*', 'cw', 'n.'], ['dot.craft', 'se.star'], 'Find the word with *, change it once, then n. for each next one.', {
    tags: ['.', 'n'],
    drills: ['*ciw‹t›<Esc>n.', '/‹w›<CR>cw‹t›<Esc>n.'],
  }),
  sk(5, 'dot.count', 'Count the dot', ['3.', 'Vj>.'], ['dot.repeat', 'ct.operator', 'vis.line'], "A count on the dot replaces the change's count: after dw, 3. deletes three words.", {
    drills: ['x3.', 'dd2.', 'Vj>.'],
  }),
  sk(5, 'se.case', 'Ignore case in a search', ['/word\\c<CR>'], ['se.search'], '\\c anywhere in a pattern makes the search ignore case.', {
    drills: ['/‹W›\\c<CR>'],
  }),
  sk(5, 'dot.gn', 'Change the next match', ['cgn', 'dgn'], ['dot.search-formula'], 'gn is the next match of the search: cgn changes it, and each dot changes the next.', {
    drills: ['*Ncgn‹t›<Esc>.', '/‹w›<CR>cgn‹t›<Esc>', '/‹w›<CR>dgn.'],
  }),

  // ---------- 6 Purple: Registers and Marks ----------
  sk(6, 'reg.yank0', 'The yank register', ['"0p'], ['put.swap'], 'Register 0 keeps your last yank, even after deletes have filled the default register.', {
    tags: ['"0'],
    drills: ['yiwjdd"0P', 'yyjdd"0p', 'yiwwdiw"0P'],
  }),
  sk(6, 'reg.named', 'Named registers', ['"ayy', '"ap'], ['reg.yank0'], '"a before a yank or put uses register a, so you can keep several texts at once.', {
    tags: ['"a'],
    drills: ['"ayyj"ap', '"ayiwj"aP', '"byyG"bp'],
  }),
  sk(6, 'reg.blackhole', 'Black hole register', ['"_dd', '"_ciw'], ['reg.yank0'], '"_ deletes without touching any register, so your yank survives.', {
    drills: ['yiwj"_ddP', 'yyj"_ddp'],
  }),
  sk(6, 'reg.append', 'Append to a register', ['"Ayy', '"Ayiw'], ['reg.named'], 'A capital register name adds to the register instead of replacing it.', {
    tags: ['"A'],
    drills: ['"ayyj"AyyG"ap', '"ayiww"Ayiw$"ap'],
  }),
  sk(6, 'reg.numbered', 'The delete ring', ['"1p', '"2p', '"-p'], ['reg.yank0'], 'Deleted lines rotate through registers 1 to 9; small deletes go to "-.', {
    drills: ['ddjdd"2p', 'dddd"2P', 'diwj"-P'],
  }),
  sk(6, 'reg.insert-paste', 'Paste while typing', ['<C-r>0', '<C-r>a'], ['reg.named', 'in.insert'], 'In Insert mode Ctrl-R and a register name types that register out.', {
    drills: ['yiwo<C-r>0<Esc>', 'yiwA <C-r>"<Esc>', '"ayiwjA <C-r>a<Esc>'],
  }),
  sk(6, 'reg.visual-put', 'Replace a selection', ['viwp', 'Vp'], ['vis.object', 'reg.yank0'], 'p on a selection replaces it with the register.', {
    tags: ['Vp', 'viwp'],
    drills: ['yiwwviwp', 'yyjVp', 'yiwjviwp'],
  }),
  sk(6, 'put.count', 'Counted puts', ['3p', 'gp', 'gP'], ['put.dup', 'ct.operator'], 'A count puts several copies; gp leaves the cursor after what it put.', {
    drills: ['yy2p', 'yiw2P', 'yy3p', 'yl3p'],
  }),
  sk(6, 'mk.set-jump', 'Marks', ['ma', '`a', "'a"], ['mo.goto-line'], "ma drops mark a; `a jumps back to the exact spot and 'a to its line.", {
    drills: ['maGx`ax', "maggx'ax", 'maGA;<Esc>`ax'],
  }),
  sk(6, 'mk.context', 'Jump back', ['``', "''"], ['se.next', 'mo.file-edge'], '`` returns to where you were before the last jump.', {
    drills: ['Gx``x', '/‹w›<CR>x``x'],
  }),
  sk(6, 'mk.operate', 'Marks as targets', ["d'a", 'y`a', ":'a,'bd"], ['mk.set-jump', 'op.line-range'], "Operators reach marks too: d'a deletes the lines from here to mark a.", {
    drills: ["majjd'a", 'mallld`a', "majjy'aP"],
  }),
  sk(6, 'mk.visual', 'Selection marks', ["'<", "'>", '`<', '`>'], ['vis.reselect', 'mk.set-jump'], "'< and '> mark the first and last line of the last selection.", {
    drills: ["Vj<Esc>G'<dd", 'vee<Esc>gg`>x'],
  }),
  sk(6, 'op.search-target', 'Operate up to a match', ['d/x<CR>', 'c/x<CR>', 'dn'], ['op.find-target', 'se.next'], 'A search is a motion too: d/end<CR> deletes up to the next "end".', {
    drills: ['d/‹w›<CR>', 'c/‹w›<CR>‹t› <Esc>', 'y/‹w›<CR>P'],
  }),
  sk(6, 'jn.raw', 'Join without spaces', ['gJ'], ['jn.join'], 'gJ joins lines exactly as they are, adding and removing no spaces.', {
    drills: ['gJ', '3gJ', 'jgJ'],
  }),

  // ---------- 7 Brown: Command Line ----------
  sk(7, 'ex.sub', 'Substitute', [':s/old/new/', ':s/a/b/g'], ['se.search'], ':s/old/new/ replaces the first match on the line; add g for every match.', {
    tags: [':s'],
    drills: [':s/‹lw›/‹t›/<CR>', ':s/ /_/g<CR>', ':s/‹lw›/‹t›/g<CR>'],
  }),
  sk(7, 'ex.range', 'Ranges', [':%s', ':2,5s', ':.,$d', ':.,+2y'], ['ex.sub', 'mo.goto-line'], 'A range picks the lines a command works on: % is all, 2,5 lines two to five, .,+2 this line and the next two.', {
    drills: [':%s/‹w›/‹t›/g<CR>', ':.,+1d<CR>', ':1,2s/ /_/g<CR>', ':%s/ /-/<CR>', ':.,+1y<CR>P'],
  }),
  sk(7, 'ex.lines', 'Lines by address', [':d', ':3,5d', ':y', ':pu'], ['ex.range'], ':d deletes, :y yanks and :pu puts whole lines by address.', {
    tags: [':d'],
    drills: [':d<CR>', ':2d<CR>', ':1,2d<CR>', ':y<CR>:pu<CR>'],
  }),
  sk(7, 'ex.sort', 'Sort lines', [':sort', ':sort n', ':sort u'], ['ex.range'], ':sort orders lines; n sorts by number, u drops duplicates, ! reverses.', {
    drills: [':sort<CR>', ':%sort!<CR>', ':%sort n<CR>', ':%sort u<CR>'],
  }),
  sk(7, 'ex.sub-repeat', 'Repeat a substitution', ['&', 'g&', ':&&', '@:'], ['ex.range'], '& repeats the last :s on this line, :&& with its flags, g& on every line, @: repeats any command line.', {
    tags: [':&&'],
    drills: [':s/ /_/<CR>j&', ':s/ /_/<CR>g&', ':s/ /-/<CR>j@:', ':s/ /-/<CR>j:&&<CR>'],
  }),
  sk(7, 'ex.sub-flags', 'Substitute flags', [':s/a/b/i', ':s/a/b/ge'], ['ex.sub'], 'Flags after :s: i ignores case, I minds it, e stays quiet on no match, a count covers that many lines.', {
    drills: [':s/‹LW›/‹t›/i<CR>', ':%s/‹W›/‹t›/gi<CR>', ':%s/‹w›/‹t›/ge<CR>', ':s/‹lw›/‹t›/g 2<CR>'],
  }),
  sk(7, 'ex.move-copy', 'Move and copy lines', [':m0', ':m+1', ':t.', ':co$'], ['ex.lines'], ':m moves the line below an address and :t (or :co) copies it there; a range moves several.', {
    tags: [':m', ':t'],
    drills: [':m0<CR>', ':m+1<CR>', ':t$<CR>', ':m$<CR>', ':t0<CR>', ':co0<CR>', ':.,+1m$<CR>'],
  }),
  sk(7, 'ex.join-shift', 'Join and shift by range', [':j', ':%j', ':>', ':<'], ['ex.lines', 'jn.join'], ':j joins and :> shifts every line of a range.', {
    drills: [':j<CR>', ':%j<CR>', ':><CR>', ':.,+1><CR>', ':.,+2j<CR>'],
  }),
  sk(7, 'ex.normal', 'Normal over a range', [':%norm A;', ':2,5norm dw'], ['ex.range', 'dot.craft'], ':norm types Normal-mode keys on every line of a range.', {
    tags: [':norm'],
    drills: [':%norm A;<CR>', ':%norm I- <CR>', ':.,+1norm x<CR>', ':%norm dw<CR>'],
  }),
  sk(7, 'vis.ex', 'Commands on a selection', ['V…:s/a/b/', 'V…:norm'], ['vis.line', 'ex.range'], 'Press : on a selection and the command works on just those lines.', {
    tags: ['vis.ex'],
    drills: ['Vj:s/ /_/g<CR>', 'Vj:norm A;<CR>', 'Vjj:sort<CR>', 'Vj:j<CR>'],
  }),
  sk(7, 'ex.cmdline-keys', 'Command-line keys', ['<C-r><C-w>', '<C-r>0', '<C-u>'], ['ex.sub', 'reg.insert-paste'], 'On the command line Ctrl-R Ctrl-W types the word under the cursor and Ctrl-R 0 your yank.', {
    drills: [':s/<C-r><C-w>/‹t›/<CR>', 'yiw:%s/<C-r>0/‹t›/g<CR>'],
  }),
  sk(7, 'se.regex-core', 'Pattern atoms', ['.', '*', '^', '$', '[a-z]', '\\d', '\\s', '\\+'], ['se.search'], '. matches any character, * repeats, \\d is a digit, [abc] any of a set.', {
    drills: ['/\\d\\+<CR>', ':s/\\d\\+/0/<CR>', '/[A-Z]<CR>', ':s/^\\s*//<CR>', ':s/[aeiou]//g<CR>'],
  }),
  sk(7, 'se.regex-word', 'Whole words', ['\\<word\\>'], ['se.regex-core'], '\\< and \\> match only at word edges, so \\<in\\> skips "print".', {
    tags: ['se.regex-word'],
    drills: ['/\\<‹w›\\><CR>', ':%s/\\<‹w›\\>/‹t›/g<CR>'],
  }),
  sk(7, 'se.reuse', 'Reuse the last pattern', ['//', ':s//new/'], ['se.next', 'ex.sub'], 'An empty pattern means the last search: search first, then :s//new/.', {
    drills: ['/‹w›<CR>:s//‹t›/<CR>', '*:s//‹t›/<CR>', '/‹w›<CR>:%s//‹t›/g<CR>'],
  }),

  // ---------- 8 Red: Automation ----------
  sk(8, 'mac.record', 'Record and replay', ['qa…q', '@a'], ['dot.move-repeat'], 'qa records your keys into register a until q; @a plays them back.', {
    tags: ['q', '@'],
    drills: ['qaA;<Esc>jq@a', 'qqI- <Esc>jq@q', 'qaxjq@a'],
  }),
  sk(8, 'mac.repeat', 'Repeat a macro', ['@@', '5@a'], ['mac.record', 'ct.operator'], '@@ replays the last macro again; a count plays it that many times.', {
    tags: ['q', '@'],
    drills: ['qaA;<Esc>jq2@a', 'qqxjq@q@@', 'qaI# <Esc>jq2@a'],
  }),
  sk(8, 'mac.robust', 'Robust macros', ['qa0…jq'], ['mac.repeat', 'mo.line-hop'], 'Start a macro from a fixed point (0, ^, A) and end it on the next line, so it works anywhere.', {
    tags: ['q', '@'],
    drills: ['qa0i- <Esc>jq2@a', 'qa^dwjq@a', 'qaA;<Esc>+q2@a'],
  }),
  sk(8, 'num.sequence', 'Number sequences', ['yyp<C-a>'], ['num.count', 'mac.record'], 'Copy a line and bump its number, and repeat, to count upward.', {
    tags: ['<C-a>'],
    drills: ['yyp<C-a>', 'yyp<C-a>yyp<C-a>', 'qayyp<C-a>q2@a'],
  }),
  sk(8, 'ex.global', 'Global delete', [':g/pat/d', ':v/pat/d'], ['ex.lines', 'se.regex-core'], ':g/pat/d deletes every line that matches; :v deletes every line that does not.', {
    tags: [':g', ':v'],
    drills: [':g/‹w›/d<CR>', ':v/‹w›/d<CR>', ':g/^$/d<CR>'],
  }),
  sk(8, 'ex.global-cmd', 'Global with any command', [':g/pat/s/a/b/', ':g/^/m0'], ['ex.global', 'ex.normal', 'ex.move-copy'], ':g runs any command on the matching lines: :g/^/m0 reverses the file.', {
    drills: [':g/^/m0<CR>', ':g/‹w›/norm A;<CR>', ':g/‹w›/s/ /_/g<CR>', ':g/‹w›/t$<CR>'],
  }),
  sk(8, 'mac.parallel', 'Macros over a range', [':%norm @a', ':g/pat/norm @a'], ['mac.robust', 'ex.normal'], ':norm @a runs a macro once on every line of a range.', {
    drills: ['ggqaA;<Esc>q:2,$norm @a<CR>', 'ggqaI- <Esc>q:2,3norm @a<CR>'],
  }),
  sk(8, 'se.regex-group', 'Groups and alternatives', ['\\|', '\\(…\\)', '\\v'], ['se.regex-core'], '\\| means or, \\( \\) group, and \\v makes all of them work without backslashes.', {
    tags: ['se.regex-group'],
    drills: [':s/\\v(\\w+) (\\w+)/\\2 \\1/<CR>', ':%s/\\v‹w›|‹lw›/‹t›/g<CR>'],
  }),
  sk(8, 'ex.sub-special', 'Special replacements', ['\\1', '&', '\\u', '\\U', '\\r'], ['ex.range', 'se.regex-group'], 'In a replacement & is the match, \\1 a group, \\U uppercases and \\r breaks the line.', {
    tags: ['ex.sub-special'],
    drills: [':s/‹lw›/\\U&/<CR>', ':s/‹lw›/[&]/<CR>', ':s/\\(\\w\\+\\) \\(\\w\\+\\)/\\2 \\1/<CR>', ':s/ /\\r/<CR>'],
  }),
  sk(8, 'ex.address', 'Pattern and mark addresses', [':/a/,/b/d', ":'a,'bm$"], ['ex.range', 'mk.operate'], 'Addresses can be searches or marks: :/start/,/end/d.', {
    drills: [':/‹w›/d<CR>', ':/‹w›/m0<CR>', "majj:'a,.d<CR>", "majmb:'a,'bm0<CR>"],
  }),

  // ---------- 9 Black: Wizard ----------
  sk(9, 'mac.recursive', 'Recursive macros', ['qaqqa…@aq@a'], ['mac.robust'], 'A macro that ends by calling itself runs until it fails, through the whole file.', {
    drills: ['ggqaqqaA;<Esc>j@aq@a', 'ggqqqqqI- <Esc>j@qq@q', 'ggjqaqqaI# <Esc>j@aq@a'],
  }),
  sk(9, 'mac.edit', 'Extend a macro', ['qA…q', '"ap'], ['mac.record', 'reg.append'], 'qA records more keys onto the end of macro a.', {
    drills: ['qaA;<Esc>qqAjq@a'],
  }),
  sk(9, 'se.regex-bounds', 'Match bounds and counts', ['\\zs', '\\ze', '\\{2}', '\\{-}'], ['se.regex-group'], '\\zs and \\ze trim the match; \\{n} counts and \\{-} matches as little as it can.', {
    drills: [':s/‹lw›\\zs/!/<CR>', ':s/\\w\\+\\ze(/‹t›/<CR>', ':s/\\d\\{2}/##/<CR>'],
  }),
  sk(9, 'ex.chain', 'Chained commands', [':s/a/b/|s/c/d/'], ['ex.range'], '| runs several commands from one command line.', {
    drills: [':s/ /_/|s/ /_/<CR>', ':d|d<CR>', ':s/‹lw›/‹t›/|s/ /-/<CR>'],
  }),
  sk(9, 'reg.special', 'Read-only registers', ['":p', '"/p', '<C-r>/'], ['reg.insert-paste', 'ex.sub'], '". holds your last insert, "/ the last search and ": the last command line.', {
    drills: ['/‹w›<CR>o<C-r>/<Esc>', 'A ‹t›<Esc>j".p'],
  }),
  sk(9, 'op.force', 'Force charwise or linewise', ['dvj', 'dVw', 'dve'], ['op.line-range'], 'v or V after an operator flips its motion between charwise and linewise.', {
    drills: ['dvj', 'dVw', 'dvk'],
  }),
  sk(9, 'cs.rot13', 'Rot13', ['g??', 'g?iw'], ['cs.operator'], 'g? rotates letters by 13, a classic way to hide spoilers.', {
    drills: ['g??', 'g?iw', 'g?w'],
  }),
];

const BY_ID = new Map(SKILLS.map((s) => [s.id, s]));

export function skillById(id: string): Skill | undefined {
  return BY_ID.get(id);
}

export function isSkill(id: string): boolean {
  return BY_ID.has(id);
}

export function beltOf(n: number): Belt {
  return BELTS[Math.max(1, Math.min(BELTS.length, n)) - 1];
}

export function skillsInBelt(n: number): Skill[] {
  return SKILLS.filter((s) => s.belt === n);
}

/** Challenge tags that drill these skills, for a Forge request (forgeChallenge({ skills: forgeTags(ids) })). */
export function forgeTags(ids: readonly string[]): string[] {
  return [...new Set(ids.flatMap((id) => BY_ID.get(id)?.tags ?? []))];
}
