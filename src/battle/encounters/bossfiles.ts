/**
 * Boss files: a warden wounds a whole file. Each wound is one separate fault, the boss's HP is the
 * number of wounds left, and every phase opens new wounds. All text is original.
 * Tests verify each phase: `solution` reaches the target (or strikes every point), each wound's
 * `fix` closes that wound alone, and no wound is closed before it is fixed.
 */
import type { BugKind } from '../../world/logic';
import { ACT2_BOSS_FILES } from './act2/bosses';
import { ACT3_BOSS_FILES } from './act3/bosses';
import type { BossFile } from './types';

const at = (row: number, col: number) => ({ row, col });
const lines = (...l: string[]) => l.join('\n');

/* ---------- Elder Glitch: weak points on a notice board (motions only) ---------- */

const ELDER_GLITCH: BossFile = {
  id: 'boss-elder-glitch',
  file: 'notice-board.txt',
  phases: [
    {
      kind: 'reach',
      prompt: 'The Elder Glitch hides in the notices. Strike all three weak points.',
      text: lines(
        'HAMLET NOTICE BOARD',
        '===================',
        'The well is fixed.',
        'Bring your own bucket.',
        '',
        'Lost: one small frog,',
        'answers to Pip.',
        'Found: one small frog,',
        'does not answer at all.',
        '',
        'Market day is moved',
        'to the first dry morning.',
      ),
      cursor: at(0, 0),
      points: [at(5, 16), at(6, 11), at(11, 13)],
      solution: '5j4wjb5jw',
    },
    {
      kind: 'reach',
      prompt: 'It splits and hides again. Three more weak points.',
      text: lines(
        'HAMLET NOTICE BOARD',
        '===================',
        'Wanted: one brave cursor',
        'to chase the glitch out',
        'of the old mill loft.',
        '',
        'Reward: a warm pie,',
        'two if you are quick.',
        '',
        'Ask for Elder Esc',
        'by the village well.',
        'Please do not feed the slimes.',
      ),
      cursor: at(0, 0),
      points: [at(2, 12), at(6, 15), at(11, 23)],
      solution: '2j3w4jw5j2w',
    },
  ],
};

/* ---------- Queen Typo: a letter full of typos (x r ~ i a A I o O) ---------- */

const QUEEN_TYPO: BossFile = {
  id: 'boss-queen-typo',
  file: 'letter-to-quill.txt',
  phases: [
    {
      kind: 'edit',
      prompt: 'The Queen chewed three letters into this one. Close every wound.',
      text: lines(
        'Dear Quill',
        '',
        'The wood is quiett today.',
        'The beetlas have gone to ground,',
        'but their queen still bites.',
        '',
        'She chews the vowels off signposts',
        'and leaves the consonants to rot.',
        'Bring your sharpest r and x.',
        '',
        'Yours, with ink on every finger,',
        'Blink',
      ),
      target: lines(
        'Dear Quill,',
        '',
        'The wood is quiet today.',
        'The beetles have gone to ground,',
        'but their queen still bites.',
        '',
        'She chews the vowels off signposts',
        'and leaves the consonants to rot.',
        'Bring your sharpest r and x.',
        '',
        'Yours, with ink on every finger,',
        'Blink',
      ),
      cursor: at(0, 0),
      wounds: [
        { name: 'a missing comma', at: 'Dear Quill', fix: 'A,<Esc>', heal: ['Dear Quill,'] },
        { name: 'a doubled letter', at: 'The wood is quiett today.', fix: '3wex', heal: ['The wood is quiet today.'] },
        { name: 'a wrong letter', at: 'The beetlas have gone to ground,', fix: 'wehre', heal: ['The beetles have gone to ground,'] },
      ],
      solution: 'A,<Esc>2jwexjbbehre',
    },
    {
      kind: 'edit',
      prompt: 'She bites back with three new wounds, and her ghost races you.',
      ghost: true,
      text: lines(
        'Dear Quill,',
        '',
        'The wood is quiet today.',
        'The beetles have gone to ground,',
        'but theri queen still bites.',
        '',
        'SHE chews the vowels off signposts',
        'and leaves the consonants to rot.',
        'Bring your sharpest r and x.',
        '',
        'Yours, with ink on every finger,',
      ),
      target: lines(
        'Dear Quill,',
        '',
        'The wood is quiet today.',
        'The beetles have gone to ground,',
        'but their queen still bites.',
        '',
        'She chews the vowels off signposts',
        'and leaves the consonants to rot.',
        'Bring your sharpest r and x.',
        '',
        'Yours, with ink on every finger,',
        'Blink',
      ),
      cursor: at(0, 0),
      wounds: [
        { name: 'two swapped letters', at: 'but theri queen still bites.', fix: 'werrhri', heal: ['but their queen still bites.'] },
        { name: 'a shouting word', at: 'SHE chews the vowels off signposts', fix: 'l2~', heal: ['She chews the vowels off signposts'] },
        { name: 'a missing signature', at: 'Yours, with ink on every finger,', fix: 'oBlink<Esc>', heal: ['Yours, with ink on every finger,', 'Blink'] },
      ],
      solution: '4jwerrhri2j0l2~4joBlink<Esc>',
    },
  ],
};

/* ---------- The Null Wraith: a haunted watch log (operators, counts, the dot) ---------- */

const WATCH_LOG = [
  '# mire watch, night four',
  'lamp: lit',
  'fog: thick',
  'reeds: whispering',
  'frogs: silent',
  'wraiths seen: one',
  'wraiths banished: none',
  'note: do not answer it',
  'note: do not follow it',
  'note: it knows the paths',
  'sign off: Blink',
];

const NULL_WRAITH: BossFile = {
  id: 'boss-null-wraith',
  file: 'watch-log.txt',
  phases: [
    {
      kind: 'edit',
      prompt: 'The Null Wraith haunts the watch log. Close every wound.',
      text: lines(
        '# mire watch, night four',
        'lamp: lit',
        'fog: thick thick',
        'reeds: whispering',
        '%%%% %% %%%%%%',
        'frogs: silent',
        'wraiths seen: one',
        'wraiths banished: none',
        'note: do not answer it zzzz zzz',
        'note: do not follow it',
        'note: it knows the paths',
        'sign off: Blink',
      ),
      target: lines(...WATCH_LOG),
      cursor: at(0, 0),
      wounds: [
        { name: 'a doubled word', at: 'fog: thick thick', fix: '2wdw', heal: ['fog: thick'] },
        { name: 'a haunted line', at: '%%%% %% %%%%%%', fix: 'dd', heal: ['reeds: whispering', 'frogs: silent'] },
        { name: 'trailing whispers', at: 'note: do not answer it zzzz zzz', fix: 'tzD', heal: ['note: do not answer it'] },
      ],
      solution: '2j2wdw2jdd3jtzD',
    },
    {
      kind: 'edit',
      prompt: 'The wraith rewrites the night, and its ghost races you. Three new wounds.',
      ghost: true,
      text: lines(
        '# mire watch, night four',
        'lamp: lit',
        'fog: thick',
        'reeds: whispering',
        'frogs: silent',
        'wraiths seen: many',
        'wraiths banished: none',
        'note: do not answer it',
        'note: do not follow it',
        '???? ???',
        '!!!! !!!!!',
        'note: it knows the paths',
        'sign off: The Null Wraith',
      ),
      target: lines(...WATCH_LOG),
      cursor: at(0, 0),
      wounds: [
        { name: 'a wrong word', at: 'wraiths seen: many', fix: '3wcwone<Esc>', heal: ['wraiths seen: one'] },
        { name: 'two haunted lines', at: '???? ???', fix: '2dd', heal: ['note: do not follow it', 'note: it knows the paths'] },
        { name: 'a forged signature', at: 'sign off: The Null Wraith', fix: 'fTCBlink<Esc>', heal: ['sign off: Blink'] },
      ],
      solution: '5j3wcwone<Esc>4j2ddGfTCBlink<Esc>',
    },
  ],
};

/* ---------- Bracket Golem: a cracked config (text objects, f and t, yank and put) ---------- */

const GOLEM_CONFIG = [
  '// the golem guards the pass',
  'const golem = {',
  '  name: "Bracket Golem",',
  '  home: "the high pass",',
  '  hp: (stone + moss) * 2,',
  '  weak: ["moss", "rain"],',
  '  says: "Rumble.",',
  '  guard(gate) {',
  '    return gate.open === false;',
  '  },',
  '  sleep() {},',
  '};',
];

const BRACKET_GOLEM: BossFile = {
  id: 'boss-bracket-golem',
  file: 'golem.js',
  phases: [
    {
      kind: 'edit',
      prompt: 'The Golem cracked its own config. Close every wound.',
      text: lines(
        '// the golem guards the pass',
        'const golem = {',
        '  name: "Bracket Goblin",',
        '  home: "the high pass",',
        '  hp: (stone + moss) * 2,',
        '  weak: ["moss", "rain"]["rain"],',
        '  says: "Grrrk! Crunch! Smash!",',
        '  guard(gate) {',
        '    return gate.open === false;',
        '  },',
        '  sleep() {},',
        '};',
      ),
      target: lines(...GOLEM_CONFIG),
      cursor: at(0, 0),
      wounds: [
        { name: 'a wrong name', at: '  name: "Bracket Goblin",', fix: 'fGciwGolem<Esc>', heal: ['  name: "Bracket Golem",'] },
        { name: 'a doubled list', at: '  weak: ["moss", "rain"]["rain"],', fix: 'f]lda[', heal: ['  weak: ["moss", "rain"],'] },
        { name: 'a garbled string', at: '  says: "Grrrk! Crunch! Smash!",', fix: 'ci"Rumble.<Esc>', heal: ['  says: "Rumble.",'] },
      ],
      solution: '2jfGciwGolem<Esc>3jf]lda[jci"Rumble.<Esc>',
    },
    {
      kind: 'edit',
      prompt: 'Stone grinds on stone, and its ghost races you. Three new wounds.',
      ghost: true,
      text: lines(
        '// the golem guards the pass',
        'const golem = {',
        '  name: "Bracket Golem",',
        '  home: "the high pass",',
        '  hp: (stone + ) * 2,',
        '  weak: ["moss", "rain"],',
        '  says: "Rumble.",',
        '  guard(gate, mouse, cursor) {',
        '    return gate.open === false;',
        '  },',
        '  sleep() { wake(); roar(); },',
        '};',
      ),
      target: lines(...GOLEM_CONFIG),
      cursor: at(0, 0),
      wounds: [
        { name: 'a missing word', at: '  hp: (stone + ) * 2,', fix: 'jf"lyiwkf)P', heal: ['  hp: (stone + moss) * 2,'] },
        { name: 'extra arguments', at: '  guard(gate, mouse, cursor) {', fix: 'f,dt)', heal: ['  guard(gate) {'] },
        { name: 'a restless body', at: '  sleep() { wake(); roar(); },', fix: 'f{di{', heal: ['  sleep() {},'] },
      ],
      solution: '5jf"lyiwkf)P3jF,dt)3jdi{',
    },
  ],
};

/* ---------- King Klik: the Keyboard Charter, in three phases ---------- */

const CHARTER = [
  'THE KEYBOARD CHARTER',
  '====================',
  '1. Every hand may rest on the home row.',
  '2. Every motion has a name.',
  '3. Every change can be repeated.',
  '4. Every mistake can be undone.',
  '5. No one shall be forced to use a mouse.',
  '',
  'Witnessed in the Peaks,',
  '  Elder Esc (of the Hamlet)',
  '  Quill (of the Wordwood)',
  '  Blink (cursor-knight)',
];

const KING_KLIK: BossFile = {
  id: 'boss-king-klik',
  file: 'keyboard-charter.txt',
  phases: [
    {
      kind: 'edit',
      prompt: 'King Klik defaces the Keyboard Charter! Close every wound.',
      text: lines(
        'THE KEYBOARD CHARTER',
        '====================',
        '1. Every hand may rest on the home rot.',
        '2. every motion has a name.',
        '3. Every change can be repeated.',
        '4. Every mistake can be undone.',
        '5. No one shall be forced to use a mouse.',
        '',
        'Witnessed in the Peaks',
        '  Elder Esc (of the Hamlet)',
        '  Quill (of the Wordwood)',
        '  Blink (cursor-knight)',
      ),
      target: lines(...CHARTER),
      cursor: at(0, 0),
      wounds: [
        { name: 'a rotten word', at: '1. Every hand may rest on the home rot.', fix: '$hrw', heal: ['1. Every hand may rest on the home row.'] },
        { name: 'a small capital', at: '2. every motion has a name.', fix: 'fe~', heal: ['2. Every motion has a name.'] },
        { name: 'a missing comma', at: 'Witnessed in the Peaks', fix: 'A,<Esc>', heal: ['Witnessed in the Peaks,'] },
      ],
      solution: '2j$hrwj0fe~5jA,<Esc>',
    },
    {
      kind: 'edit',
      prompt: '"Fine! Then I rewrite the articles!" Three new wounds.',
      text: lines(
        'THE KEYBOARD CHARTER',
        '====================',
        '1. Every hand may rest on the home row.',
        '1b. Every hand must also hold a mouse.',
        '2. Every motion has a name.',
        '3. Every change can be clicked.',
        '4. Every mistake can be undone.',
        '5. No one shall be forced to use a mouse. Except me. -K',
        '',
        'Witnessed in the Peaks,',
        '  Elder Esc (of the Hamlet)',
        '  Quill (of the Wordwood)',
        '  Blink (cursor-knight)',
      ),
      target: lines(...CHARTER),
      cursor: at(0, 0),
      wounds: [
        { name: 'a forged article', at: '1b. Every hand must also hold a mouse.', fix: 'dd', heal: ['1. Every hand may rest on the home row.', '2. Every motion has a name.'] },
        { name: 'a wrong word', at: '3. Every change can be clicked.', fix: '$bcwrepeated<Esc>', heal: ['3. Every change can be repeated.'] },
        { name: 'a royal footnote', at: '5. No one shall be forced to use a mouse. Except me. -K', fix: 'tED', heal: ['5. No one shall be forced to use a mouse.'] },
      ],
      solution: '3jddj$bcwrepeated<Esc>2jtED',
    },
    {
      kind: 'edit',
      prompt: 'The king races you with his ghost. Close the last wounds first!',
      ghost: true,
      text: lines(
        'THE KEYBOARD CHARTER',
        '====================',
        '1. Every hand may rest on the home row.',
        '2. Every motion has a name.',
        '3. Every change can be repeated.',
        '4. Every mistake can be undone.',
        '5. No one shall be forced to use a mouse.',
        '',
        'Witnessed in the Peaks,',
        '  Elder Esc (of the Mousepad)',
        '  Qiull (of the Wordwood)',
        '  Blink (mouse-knight)',
      ),
      target: lines(...CHARTER),
      cursor: at(0, 0),
      wounds: [
        { name: 'a wrong home', at: '  Elder Esc (of the Mousepad)', fix: 'fMciwHamlet<Esc>', heal: ['  Elder Esc (of the Hamlet)'] },
        { name: 'two swapped letters', at: '  Qiull (of the Wordwood)', fix: 'wlxp', heal: ['  Quill (of the Wordwood)'] },
        { name: 'a wrong title', at: '  Blink (mouse-knight)', fix: 'f(lcwcursor<Esc>', heal: ['  Blink (cursor-knight)'] },
      ],
      solution: '9jfMciwHamlet<Esc>j0wlxpjf(lcwcursor<Esc>',
    },
  ],
};

/** The boss file each warden fights with. Every warden after the first ends in a race against its ghost. */
export const BOSS_FILES: Partial<Record<BugKind, BossFile>> = {
  slime: ELDER_GLITCH,
  beetle: QUEEN_TYPO,
  wraith: NULL_WRAITH,
  golem: BRACKET_GOLEM,
  klik: KING_KLIK,
  ...ACT2_BOSS_FILES,
  ...ACT3_BOSS_FILES,
};
