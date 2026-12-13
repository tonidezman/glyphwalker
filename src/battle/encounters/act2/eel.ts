/**
 * Grep Eel trawls: long files (30-60 lines) where the fault hides far from the cursor. `/pattern` Enter, `n`
 * and `*` (or `?` and `#` going up) are the efficient routes; the editor scrolls to follow the cursor.
 * Each trawl corrupts one clean text in one place. All text is original.
 */
import type { Challenge } from '../../challenges';

/** A trawl is a challenge with a named file (the editor title). */
export type Trawl = Challenge & { file: string };

const at = (row: number, col: number) => ({ row, col });

const HARBOUR_LOG = [
  'HARBOUR LOG - EELMOUTH QUAY',
  '===========================',
  'day 1: fog at dawn, cleared by noon',
  '  boats out: Gull, Minnow, Patience',
  '  catch: herring, a little cod',
  '  note: the north bollard is loose',
  'day 2: wind from the west',
  '  boats out: Gull, Patience',
  '  catch: mackerel',
  '  note: Minnow stays in for repairs',
  'day 3: rain all day',
  '  boats out: none',
  '  catch: none',
  '  note: mended nets in the shed',
  'day 4: calm sea, bright sky',
  '  boats out: Gull, Minnow, Patience, Heron',
  '  catch: herring, sprat, one crab',
  '  note: Heron is new, crewed by twins',
  'day 5: swell from the south',
  '  boats out: Heron',
  '  catch: cod',
  '  note: lantern on the breakwater went dark',
  'day 6: fog again',
  '  boats out: Gull',
  '  catch: whiting',
  '  note: something long under the jetty',
  'day 7: still fog',
  '  boats out: none',
  '  catch: none',
  '  note: the long thing again, by the slipway',
  'day 8: clear and cold',
  '  boats out: Gull, Minnow, Heron',
  '  catch: herring, herring, herring',
  '  note: eel seen at last, thick as a rope',
  'day 9: wind dropping',
  '  boats out: Patience, Heron',
  '  catch: plaice',
  '  note: eel gone deep, nets left alone',
  'day 10: market day',
  '  boats out: none',
  '  catch: sold the lot',
  '  note: new lantern for the breakwater',
];

const STORES = [
  'LIGHTHOUSE STORES, WINTER',
  '=========================',
  '[lamp room]',
  'oil: 14 cans',
  'wicks, spare: 30',
  'mantles: 6',
  'polish: 2 tins',
  'rags: a heap',
  '[kitchen]',
  'flour: 3 sacks',
  'salt: 1 sack',
  'oats: 2 sacks',
  'dried beans: 4 jars',
  'tea: 5 tins',
  'honey: 1 jar',
  'apples: 1 barrel',
  '[store room]',
  'rope, thick: 3 coils',
  'rope, thin: 5 coils',
  'nails: 1 box',
  'tar: 2 pots',
  'canvas: 1 roll',
  'paint, white: 2 tins',
  'paint, red: 1 tin',
  '[boat house]',
  'oars: 4',
  'bailer: 1',
  'anchor, small: 1',
  'net floats: 20',
  'lantern, hand: 2',
  "[keeper's notes]",
  'oil runs low by midwinter',
  'the kitchen tap drips',
  'something chews the canvas at night',
  'the gulls steal the apples',
  'order more tea',
];

const LOCKS = [
  '# canal lock controller',
  '[general]',
  'name = Eelmouth Flight',
  'locks = 6',
  'keeper = Wren',
  'open_hours = 06:00-20:00',
  '',
  '[lock.1]',
  'rise = 2.1',
  'gate = timber',
  'paddles = 2',
  'status = ok',
  '',
  '[lock.2]',
  'rise = 2.4',
  'gate = timber',
  'paddles = 2',
  'status = ok',
  '',
  '[lock.3]',
  'rise = 1.8',
  'gate = iron',
  'paddles = 4',
  'status = ok',
  '',
  '[lock.4]',
  'rise = 2.2',
  'gate = iron',
  'paddles = 4',
  'status = ok',
  '',
  '[lock.5]',
  'rise = 2.0',
  'gate = iron',
  'paddles = 2',
  'status = ok',
  '',
  '[lock.6]',
  'rise = 2.6',
  'gate = iron',
  'paddles = 4',
  'status = ok',
];

/** The clean text with some rows replaced. */
function corrupt(clean: readonly string[], rows: Record<number, string>): string {
  return clean.map((l, i) => rows[i] ?? l).join('\n');
}

interface Spec {
  id: string;
  file: string;
  clean: readonly string[];
  prompt: string;
  /** Rows the eel rewrote (edit trawls). */
  bad?: Record<number, string>;
  /** Reach trawls: the cell to strike. */
  goal?: { row: number; col: number };
  cursor?: { row: number; col: number };
  solution: string;
  best?: string;
  skills: string[];
}

function trawl(s: Spec): Trawl {
  const clean = s.clean.join('\n');
  const base = { id: `eel.${s.id}`, file: s.file, skills: s.skills, prompt: s.prompt, cursor: s.cursor ?? at(0, 0), solution: s.solution, ...(s.best ? { best: s.best } : {}) };
  return s.goal ? { ...base, kind: 'reach', text: clean, goal: s.goal } : { ...base, kind: 'edit', text: corrupt(s.clean, s.bad ?? {}), target: clean };
}

const LOG = 'harbour-log.txt';
const STORE = 'stores.txt';
const CFG = 'locks.cfg';

export const TRAWLS: Trawl[] = [
  trawl({
    id: 'log-ropp',
    file: LOG,
    clean: HARBOUR_LOG,
    prompt: 'Far below, something bit "rope" into "ropp". Search for it and fix it.',
    bad: { 33: '  note: eel seen at last, thick as a ropp' },
    solution: '/ropp<CR>$re',
    best: '/pp<CR>lre',
    skills: ['/', 'r'],
  }),
  trawl({
    id: 'log-lantern',
    file: LOG,
    clean: HARBOUR_LOG,
    prompt: 'The weak point sits on the second "lantern" in the log. Strike it!',
    goal: at(41, 12),
    solution: '/lantern<CR>n',
    skills: ['/', 'n'],
  }),
  trawl({
    id: 'log-dakr',
    file: LOG,
    clean: HARBOUR_LOG,
    prompt: 'Your cursor sits on "breakwater". The other "breakwater" line ends in a twisted "dakr". Fix it.',
    cursor: at(41, 28),
    bad: { 21: '  note: lantern on the breakwater went dakr' },
    solution: '#$hxp',
    skills: ['#', 'xp'],
  }),
  trawl({
    id: 'stores-oars',
    file: STORE,
    clean: STORES,
    prompt: 'Something nibbled the boat house: there are 4 oars, not 44.',
    bad: { 25: 'oars: 44' },
    solution: '/44<CR>x',
    skills: ['/', 'x'],
  }),
  trawl({
    id: 'stores-knots',
    file: STORE,
    clean: STORES,
    prompt: 'The thin rope is counted in coils, not "knots". Find it and fix it.',
    bad: { 18: 'rope, thin: 5 knots' },
    solution: '/knots<CR>cwcoils<Esc>',
    skills: ['/', 'cw'],
  }),
  trawl({
    id: 'stores-tons',
    file: STORE,
    clean: STORES,
    prompt: 'Your cursor sits on "tea". Up in the kitchen, the tea comes in tins, not "tons".',
    cursor: at(35, 11),
    bad: { 13: 'tea: 5 tons' },
    solution: '#fori',
    skills: ['#', 'f', 'r'],
  }),
  trawl({
    id: 'locks-leaking',
    file: CFG,
    clean: LOCKS,
    prompt: 'Lock 4 is mended. Change its status from "leaking" to "ok".',
    bad: { 29: 'status = leaking' },
    solution: '/leaking<CR>cwok<Esc>',
    skills: ['/', 'cw'],
  }),
  trawl({
    id: 'locks-timber',
    file: CFG,
    clean: LOCKS,
    prompt: 'The third "timber" gate in the file should be "iron".',
    bad: { 33: 'gate = timber' },
    solution: '/timber<CR>nncwiron<Esc>',
    skills: ['/', 'n', 'cw'],
  }),
  trawl({
    id: 'locks-iron',
    file: CFG,
    clean: LOCKS,
    prompt: 'The weak point sits on the fourth "iron" gate. Strike it!',
    goal: at(39, 7),
    solution: '/iron<CR>nnn',
    skills: ['/', 'n'],
  }),
];
