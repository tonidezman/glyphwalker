/**
 * The Gauntlet's map: three quires (acts) of six rows each. Rows 0 to 4 hold two nodes, row 5 the quire's
 * boss; every node leads to the node ahead in its lane and sometimes across, so a path always visits six
 * nodes and the choices are which ones. Layouts are generated once, frozen into the run pool (see
 * pools/generate.ts) and chosen by the run seed, so a run code keeps its map whatever this generator becomes.
 */
import type { MusicName } from '../../audio';
import type { BugKind } from '../../world/logic';
import type { RunPool } from '../pools/types';
import { mix, pick, salt, shuffle } from '../shared/seed';

export type NodeKind = 'fight' | 'elite' | 'puzzle' | 'rest' | 'boss' | 'shop' | 'anvil' | 'trial';

export interface RunNode {
  /** `<act>.<row>.<lane>` */
  id: string;
  act: number;
  row: number;
  lane: number;
  kind: NodeKind;
  /** Ids of the nodes in the next row this one leads to (none for a boss). */
  next: string[];
  /** Fights, elites and bosses. */
  enemy?: BugKind;
  warden?: boolean;
}

export interface Quire {
  name: string;
  /** Battle backdrop (a key of THEMES). */
  theme: string;
  music: MusicName;
  fights: readonly BugKind[];
  elites: readonly BugKind[];
  bosses: readonly (readonly [BugKind, boolean])[];
}

/**
 * Act III's families join the later quires in the order the Undertext teaches them: selections and ranges in the
 * second, substitution, :global and :normal in the third, each with a warden among the bosses.
 */
export const QUIRES: readonly Quire[] = [
  {
    name: 'The Ruled Margins',
    theme: 'meadow',
    music: 'forest',
    fights: ['slime', 'beetle', 'wraith'],
    elites: ['golem'],
    bosses: [
      ['beetle', true],
      ['wraith', true],
    ],
  },
  {
    name: 'The Damp Stacks',
    theme: 'swamp',
    music: 'mire',
    fights: ['golem', 'crab', 'cricket', 'spider', 'mole'],
    elites: ['eel', 'crab', 'spider'],
    bosses: [
      ['golem', true],
      ['crab', true],
      ['mole', true],
    ],
  },
  {
    name: 'The Molten Colophon',
    theme: 'peaks',
    music: 'peaks',
    fights: ['eel', 'wasp', 'owl', 'shifter', 'toad', 'automaton'],
    elites: ['owl', 'wasp', 'toad', 'automaton'],
    bosses: [
      ['klik', false],
      ['owl', true],
      ['wasp', true],
      ['automaton', true],
    ],
  },
];

export const ROWS = 6;
export const LANES = 2;
/** Node kinds a quire holds at most one of. */
export const ONCE: readonly NodeKind[] = ['rest', 'shop', 'anvil', 'trial'];

export interface ActMap {
  act: number;
  rows: RunNode[][];
}

export interface RunMap {
  seed: number;
  acts: ActMap[];
}

const MAP_SALT = salt('gauntlet-map');

const nodeId = (act: number, row: number, lane: number) => `${act}.${row}.${lane}`;
const isFight = (k: NodeKind) => k === 'fight' || k === 'elite' || k === 'boss';

/** The run's map: one frozen layout per quire, chosen by the seed. */
export function buildMap(seed: number, pool: RunPool): RunMap {
  return {
    seed,
    acts: QUIRES.map((_, act) => {
      const layouts = pool.quires[act].layouts;
      return decodeAct(layouts[mix(seed, MAP_SALT, act) % layouts.length], act);
    }),
  };
}

/**
 * A fresh quire layout (the pool generator's; runs read frozen ones). Rows 1 to 3 roll their nodes: elites
 * only once the quire has warmed up, a rest only in row 2 (so it never leads into the rest before the boss),
 * and at most one stationer, anvil and trial. The row before the boss pairs a rest with something to earn.
 */
export function generateAct(r: () => number, act: number): ActMap {
  const q = QUIRES[act];
  const count = new Map<NodeKind, number>();
  const has = (k: NodeKind) => count.get(k) ?? 0;
  const maxElites = act === 0 ? 1 : 2;
  const middle: NodeKind[] = [];
  for (let i = 0; i < (ROWS - 3) * LANES; i++) {
    const row = 1 + Math.floor(i / LANES);
    const roll = r();
    let k: NodeKind = 'fight';
    if (roll < 0.16) {
      if (has('elite') < maxElites && (act > 0 || row >= 2)) k = 'elite';
    } else if (roll < 0.32) k = 'puzzle';
    else if (roll < 0.42) {
      if (!has('trial')) k = 'trial';
    } else if (roll < 0.52) {
      if (!has('shop') && row >= 2) k = 'shop';
    } else if (roll < 0.6) {
      if (!has('anvil') && row >= 2) k = 'anvil';
    } else if (roll < 0.7 && row === 2 && !has('rest')) k = 'rest';
    count.set(k, has(k) + 1);
    middle.push(k);
  }
  if (!has('puzzle')) {
    const fights = middle.flatMap((k, i) => (k === 'fight' ? [i] : []));
    middle[fights.length ? pick(fights, r) : 0] = 'puzzle';
  }
  // every quire offers at least one of the stationer, the anvil and a trial, in row 2 or 3
  if (!has('shop') && !has('anvil') && !has('trial')) {
    const fights = middle.flatMap((k, i) => (k === 'fight' && i >= LANES ? [i] : []));
    if (fights.length) {
      const k = pick<NodeKind>(['shop', 'anvil', 'trial'], r);
      middle[pick(fights, r)] = k;
      count.set(k, 1);
    }
  }
  const kinds: NodeKind[][] = [['fight', 'fight']];
  for (let row = 0; row < ROWS - 3; row++) kinds.push(middle.slice(row * LANES, row * LANES + LANES));
  const earn: NodeKind[] = ['fight', 'puzzle', 'elite', ...(has('shop') ? [] : ['shop' as const])];
  kinds.push(shuffle(['rest', pick(earn, r)], r));
  kinds.push(['boss']);

  const rows: RunNode[][] = kinds.map((ks, row) =>
    ks.map((kind, lane) => {
      const n: RunNode = { id: nodeId(act, row, lane), act, row, lane, kind, next: [] };
      if (kind === 'fight') n.enemy = pick(q.fights, r);
      else if (kind === 'elite') n.enemy = pick(q.elites, r);
      else if (kind === 'boss') {
        const [enemy, warden] = pick(q.bosses, r);
        n.enemy = enemy;
        if (warden) n.warden = true;
      }
      return n;
    }),
  );
  for (let row = 0; row < ROWS - 1; row++) {
    const here = rows[row];
    const ahead = rows[row + 1];
    if (ahead.length === 1) {
      for (const n of here) n.next.push(ahead[0].id);
      continue;
    }
    for (const n of here) n.next.push(ahead[n.lane].id);
    // at most one crossing per gap, so paths never cut across each other
    const roll = r();
    if (roll < 0.35) here[0].next.push(ahead[1].id);
    else if (roll < 0.7) here[1].next.push(ahead[0].id);
  }
  return { act, rows };
}

/* ---------- the frozen layout format ---------- */

const CODE: Record<NodeKind, string> = { fight: 'F', elite: 'E', puzzle: 'P', rest: 'R', boss: 'B', shop: 'S', anvil: 'A', trial: 'T' };
const KIND_OF = new Map(Object.entries(CODE).map(([k, c]) => [c, k as NodeKind]));

/**
 * A quire as one line: rows split by `;`, nodes by `,`; a node is its kind letter, `/enemy` (with `!` for a
 * warden) when it fights, then `>` and the lanes it leads to. E.g. `F/slime>01,F/beetle>1;…;B/wraith!>`.
 */
export function encodeAct(a: ActMap): string {
  return a.rows
    .map((row) =>
      row
        .map((n) => {
          const foe = n.enemy ? `/${n.enemy}${n.warden ? '!' : ''}` : '';
          return `${CODE[n.kind]}${foe}>${n.next.map((id) => id.split('.')[2]).join('')}`;
        })
        .join(','),
    )
    .join(';');
}

export function decodeAct(line: string, act: number): ActMap {
  const rows = line.split(';').map((row, ri) =>
    row.split(',').map((cell, lane): RunNode => {
      const m = /^([A-Z])(?:\/([a-z]+)(!?))?>(\d*)$/.exec(cell);
      const kind = m ? KIND_OF.get(m[1]) : undefined;
      if (!m || !kind) throw new Error(`bad layout cell "${cell}"`);
      const n: RunNode = { id: nodeId(act, ri, lane), act, row: ri, lane, kind, next: [...m[4]].map((l) => nodeId(act, ri + 1, Number(l))) };
      if (m[2]) {
        n.enemy = m[2] as BugKind;
        if (m[3]) n.warden = true;
      }
      return n;
    }),
  );
  return { act, rows };
}

export function nodeById(map: RunMap, id: string): RunNode | undefined {
  const act = Number(id.split('.')[0]);
  return map.acts[act]?.rows.flat().find((n) => n.id === id);
}

/** Everything wrong with a map (empty when it is sound). */
export function mapProblems(map: RunMap): string[] {
  const out: string[] = [];
  if (map.acts.length !== QUIRES.length) out.push(`expected ${QUIRES.length} acts`);
  const ids = new Set<string>();
  map.acts.forEach((a, act) => {
    const all = a.rows.flat();
    if (a.rows.length !== ROWS) out.push(`act ${act}: ${a.rows.length} rows`);
    a.rows.forEach((row, ri) => {
      const want = ri === ROWS - 1 ? 1 : LANES;
      if (row.length !== want) out.push(`act ${act} row ${ri}: ${row.length} nodes`);
      row.forEach((n, lane) => {
        if (n.id !== nodeId(act, ri, lane) || n.act !== act || n.row !== ri || n.lane !== lane) out.push(`${n.id}: bad position`);
        if (ids.has(n.id)) out.push(`${n.id}: duplicate id`);
        ids.add(n.id);
        if (isFight(n.kind) !== (n.enemy !== undefined)) out.push(`${n.id}: enemy does not match kind ${n.kind}`);
        if (n.enemy && n.kind !== 'boss' && !(n.kind === 'elite' ? QUIRES[act].elites : QUIRES[act].fights).includes(n.enemy)) out.push(`${n.id}: ${n.enemy} does not belong in this quire`);
        if (n.kind === 'boss' && !(n.warden || n.enemy === 'klik')) out.push(`${n.id}: a boss must be a warden or the king`);
        if (ri === 0 && n.kind !== 'fight') out.push(`${n.id}: a quire opens with fights`);
        if ((ri === ROWS - 1) !== (n.kind === 'boss')) out.push(`${n.id}: the boss belongs in the last row`);
        if (ri < ROWS - 1 && !n.next.length) out.push(`${n.id}: dead end`);
        if (ri === ROWS - 1 && n.next.length) out.push(`${n.id}: the boss leads nowhere`);
        if (new Set(n.next).size !== n.next.length) out.push(`${n.id}: duplicate edge`);
        for (const id of n.next) {
          const m = all.find((x) => x.id === id);
          if (!m || m.row !== ri + 1) out.push(`${n.id}: edge to ${id} skips a row`);
          else if (n.kind === 'rest' && m.kind === 'rest') out.push(`${n.id}: rest leads into a rest`);
        }
      });
    });
    // every node reachable from the first row
    const seen = new Set(a.rows[0]?.map((n) => n.id) ?? []);
    for (const row of a.rows) for (const n of row) if (seen.has(n.id)) n.next.forEach((id) => seen.add(id));
    for (const n of all) if (!seen.has(n.id)) out.push(`${n.id}: unreachable`);
    if (!all.some((n) => n.kind === 'puzzle')) out.push(`act ${act}: no puzzle`);
    if (!all.some((n) => n.kind === 'rest')) out.push(`act ${act}: no rest`);
    for (const k of ONCE.filter((k) => k !== 'rest')) if (all.filter((n) => n.kind === k).length > 1) out.push(`act ${act}: more than one ${k}`);
    if (all.filter((n) => n.kind === 'rest').length > 2) out.push(`act ${act}: too many rests`);
    if (act === 0 && all.some((n) => n.kind === 'elite' && n.row < 2)) out.push('act 0: an elite too early');
  });
  return out;
}
