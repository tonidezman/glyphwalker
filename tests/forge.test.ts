import { describe, expect, it } from 'vitest';
import { challengeDeck, FAMILY_OF, FORGE_LEVEL, UNDERTEXT, type Challenge } from '../src/battle/challenges';
import { rng } from '../src/core/util';
import { FAMILY_LEVEL, FORGE_VERSION, forgeChallenge, parseForgeId, reforge, type Family } from '../src/forge';
import { CORPUS } from '../src/forge/corpus';
import { FILES } from '../src/forge/files';
import { eligibleOps, forge, forgeOp, MAX_LEVEL, problems, RUNTIME_PROOF } from '../src/forge/forge';
import { forgeId } from '../src/forge/ids';
import { commandsOf } from '../src/forge/nav';
import { opById, OPS } from '../src/forge/ops';
import { prove } from '../src/forge/prove';
import { strHash } from '../src/forge/rand';
import { typed } from '../src/forge/text';
import { parseKeys, Vim, type Pos } from '../src/vim';
import { BUG_KINDS, type BugKind } from '../src/world/logic';

/** Replays keys from the start: true when the run reaches the target in Normal mode without a single bell. */
function lands(text: string, cursor: Pos, keys: string, target: string): boolean {
  const v = new Vim({ text, cursor });
  for (const k of parseKeys(keys)) if (v.feed(k).bell) return false;
  return v.mode === 'normal' && v.getText() === target;
}

const len = (keys: string) => parseKeys(keys).length;
const opOf = (c: Challenge) => parseForgeId(c.id ?? '')?.op;

describe('corpus', () => {
  const clean = (id: string, l: string) => {
    expect(l, id).toMatch(/^[\x20-\x7e]*$/);
    expect(l, id).not.toMatch(/\s$/);
    expect(l.length, id).toBeLessThanOrEqual(40);
  };

  it('has 90+ snippets of 1-6 clean lines, in several kinds', () => {
    expect(CORPUS.length).toBeGreaterThanOrEqual(90);
    expect(new Set(CORPUS.map((s) => s.id)).size).toBe(CORPUS.length);
    expect(new Set(CORPUS.map((s) => s.kind)).size).toBeGreaterThanOrEqual(6);
    for (const s of CORPUS) {
      const lines = s.text.split('\n');
      expect(lines.length, s.id).toBeLessThanOrEqual(6);
      for (const l of lines) clean(s.id, l);
    }
  });

  it('has 15+ long files of 20-50 clean lines for search, macros and registers', () => {
    expect(FILES.length).toBeGreaterThanOrEqual(15);
    const ids = [...CORPUS, ...FILES].map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(FILES.map((s) => s.kind)).size).toBeGreaterThanOrEqual(5);
    for (const s of FILES) {
      const lines = s.text.split('\n');
      expect(lines.length, s.id).toBeGreaterThanOrEqual(20);
      expect(lines.length, s.id).toBeLessThanOrEqual(50);
      for (const l of lines) clean(s.id, l);
    }
  });

  it('every long file feeds some Act II family', () => {
    const files = OPS.filter((o) => o.source === 'files');
    for (const s of FILES) {
      const lines = s.text.split('\n');
      const fits = files.filter((op) => Array.from({ length: 8 }, (_, k) => op.apply(lines, rng(k))).some(Boolean));
      expect(fits.length, s.id).toBeGreaterThanOrEqual(1);
    }
  });

  it('typed() escapes only what parseKeys would misread', () => {
    for (const s of ['a<b>c', 'x <CR> y', '<lt>', 'one\ntwo', '<<<', 'if (a < b) {']) {
      const toks = parseKeys(typed(s)).map((t) => (t === '<CR>' ? '\n' : t));
      expect(toks.join('')).toBe(s);
    }
    expect(typed('<li>')).toBe('<li>');
  });
});

describe('forge determinism', () => {
  it('never reads Math.random, Date or the clock', () => {
    const sources = import.meta.glob<string>('../src/forge/**/*.ts', { query: '?raw', import: 'default', eager: true });
    expect(Object.keys(sources).length).toBeGreaterThanOrEqual(14);
    for (const [file, src] of Object.entries(sources)) {
      const code = src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      expect(code, file).not.toMatch(/Math\.random|\bDate\b|performance\.now/);
    }
  });

  it('the same request forges the same challenge; different seeds differ', () => {
    const ids = new Set<string>();
    for (let seed = 0; seed < 60; seed++) {
      const a = forgeChallenge({ seed, level: 3 });
      expect(a).not.toBeNull();
      expect(forgeChallenge({ seed, level: 3 })).toEqual(a);
      ids.add(a!.id!);
    }
    expect(ids.size).toBeGreaterThan(55);
  });

  it('any number is a usable seed', () => {
    for (const seed of [-1, 0.5, 2 ** 40, Number.NaN, Infinity]) expect(forgeChallenge({ seed })).not.toBeNull();
  });
});

describe('forge ids', () => {
  it('are versioned: forge@<version>:<operator>:<seed>', () => {
    expect(FORGE_VERSION).toBe(2);
    for (let seed = 0; seed < 30; seed++) {
      const c = forgeChallenge({ seed })!;
      expect(c.id).toMatch(/^forge@2:[a-z0-9-]+:\d+(\.\d+)?$/);
      const p = parseForgeId(c.id!)!;
      expect(opById(p.op)).toBeDefined();
      expect(forgeId(p.op, p.seed, p.attempt)).toBe(c.id);
    }
    expect(parseForgeId('forge@2:dup-letter:12.3')).toEqual({ version: 2, op: 'dup-letter', seed: 12, attempt: 3 });
    for (const old of ['forge:dup-letter:12', 'beetle.brrown', 'forge@2:dup-letter', '']) expect(parseForgeId(old)).toBeNull();
  });

  it('a stored id rebuilds its challenge; ids of another version or operator do not', () => {
    for (const req of [{}, { level: 2 as const }, { families: ['macro' as Family] }, { families: ['search' as Family] }])
      for (let seed = 0; seed < 12; seed++) {
        const c = forgeChallenge({ seed, ...req })!;
        expect(reforge(c.id!, req), c.id).toEqual(c);
      }
    expect(reforge('forge@1:dup-letter:5')).toBeNull();
    expect(reforge('forge@2:no-such-op:5')).toBeNull();
    expect(reforge('wraith.old')).toBeNull();
  });

  /**
   * An id must keep naming the same puzzle. When one of these fails because an operator, the corpus or the
   * start choice changed on purpose, bump FORGE_VERSION (src/forge/ids.ts) and re-pin.
   */
  const PINS: [string, number, number][] = [
    ['dup-letter', 7, 1349706545],
    ['wrong-word', 11, 1679766185],
    ['repeat-end', 3, 992166367],
    ['count-dd', 5, 2670217969],
    ['count-cw', 9, 3053438697],
    ['dot-n-change', 4, 1240842897],
    ['dot-f-space', 2, 2194581791],
    ['seek-word', 8, 1991160924],
    ['macro-wrap', 6, 1977368573],
    ['macro-count', 1, 3978534587],
    ['reg-paste-word', 3, 3273580131],
    ['reg-gather', 10, 3174928675],
    // Act III works on its own sheets (src/forge/sheets.ts): a new sheet reshuffles these too
    ['block-change', 4, 1977528348],
    ['visual-indent', 6, 58029281],
    ['range-move', 5, 1411460151],
    ['sub-reformat', 2, 1812358199],
    ['global-norm', 3, 3817211840],
    ['norm-macro', 1, 1375470327],
  ];
  it(`pinned puzzles still match forge version ${FORGE_VERSION}`, () => {
    for (const [op, seed, hash] of PINS) {
      const c = forgeOp(opById(op)!, seed)!.challenge;
      expect(strHash(JSON.stringify([c.text, c.target, c.cursor])), `${op} ${seed}: bump FORGE_VERSION and re-pin`).toBe(hash);
    }
  });
});

describe('forge requests', () => {
  it('level picks the operators and the navigation the level has taught', () => {
    const late = new Set(['f', 't', 'F', 'T', ';']);
    for (const level of [1, 2, 3, 4, 5] as const)
      for (let seed = 0; seed < 40; seed++) {
        const f = forge({ seed, level })!;
        expect(f, `level ${level} seed ${seed}`).not.toBeNull();
        expect(f.op.level).toBeLessThanOrEqual(level);
        expect(f.op.source, f.challenge.id).not.toBe('files');
        if (level <= 2) expect(f.commands.filter((k) => late.has(k)), f.challenge.solution).toEqual([]);
      }
  });

  it('Act II and Act III levels add their families; without a level everything may come', () => {
    expect(MAX_LEVEL).toBe(15);
    for (const [family, level] of Object.entries(FAMILY_LEVEL) as [Family, number][]) {
      const fresh = OPS.filter((o) => o.level === level);
      expect(fresh.length, family).toBeGreaterThanOrEqual(2);
      expect(fresh.every((o) => o.family === family), family).toBe(true);
    }
    const seen = new Set(Array.from({ length: 200 }, (_, seed) => opOf(forgeChallenge({ seed })!)));
    for (const family of Object.keys(FAMILY_LEVEL)) expect([...seen].some((id) => opById(id!)!.family === family), family).toBe(true);
    // an Act II request never deals Act III's command-line fixes
    for (let seed = 0; seed < 40; seed++) expect(opById(opOf(forgeChallenge({ seed, level: 10 })!)!)!.level, `seed ${seed}`).toBeLessThanOrEqual(10);
  });

  it('families keep only their own operators', () => {
    for (const family of Object.keys(FAMILY_LEVEL) as Family[]) {
      expect(eligibleOps({ seed: 0, families: [family] }).every((o) => o.family === family)).toBe(true);
      for (let seed = 0; seed < 25; seed++) {
        const c = forgeChallenge({ seed, families: [family], level: FAMILY_LEVEL[family] });
        expect(c, `${family} ${seed}`).not.toBeNull();
        expect(opById(opOf(c!)!)!.family, c!.id).toBe(family);
        expect(problems(c!), c!.id).toEqual([]);
      }
    }
  });

  it('skills keep only challenges that drill one of them', () => {
    for (const skills of [['ciw'], ['dd', 'D'], ['.'], ['<C-a>', '<C-x>'], ['gU'], ['O'], ['q'], ['@'], ['"0'], ['"a'], ['/'], ['>>'], ['n']])
      for (let seed = 0; seed < 15; seed++) {
        const c = forgeChallenge({ seed, skills });
        expect(c, `${skills} ${seed}`).not.toBeNull();
        expect(c!.skills!.some((k) => skills.includes(k)), `${skills}: ${c!.solution}`).toBe(true);
      }
    expect(forgeChallenge({ seed: 1, skills: ['no-such-skill'] })).toBeNull();
    expect(forgeChallenge({ seed: 1, skills: ['f'], level: 1 })).toBeNull();
    expect(forgeChallenge({ seed: 1, skills: ['q'], level: 8 })).toBeNull();
  });

  it('motion skills come from the route, so a few seeds may find none (null), never a wrong one', () => {
    for (const skills of [['f'], ['w']]) {
      const got = Array.from({ length: 30 }, (_, seed) => forgeChallenge({ seed, skills }));
      expect(got.filter(Boolean).length, `${skills}`).toBeGreaterThanOrEqual(24);
      for (const c of got) if (c) expect(c.skills!.some((k) => skills.includes(k)), `${skills}: ${c.solution}`).toBe(true);
      // a motion drill stays on short snippets
      for (const c of got) if (c) expect(opById(opOf(c)!)!.level, c.id).toBeLessThanOrEqual(6);
    }
  });

  it('deny seals keys out of every command of the teaching solution', () => {
    for (const deny of [['h', 'j', 'k', 'l'], ['x'], ['w', 'b', 'e'], ['f', 't'], ['q'], ['/', 'n']])
      for (let seed = 0; seed < 25; seed++) {
        const f = forge({ seed, deny });
        expect(f, `${deny} ${seed}`).not.toBeNull();
        expect(f!.commands.filter((k) => deny.includes(k)), f!.challenge.solution).toEqual([]);
        const all = commandsOf(f!.challenge.text, f!.challenge.cursor, f!.challenge.solution)!;
        expect(all.filter((k) => deny.includes(k)), f!.challenge.solution).toEqual([]);
      }
  });

  it('commandsOf leaves out typed text (Esc included) and command arguments', () => {
    expect(commandsOf('ab cd', { row: 0, col: 0 }, 'fcrxA!<Esc>')).toEqual(['f', 'r', 'A']);
    expect(commandsOf('ab\ncd\nef\ngh', { row: 0, col: 0 }, 'qaI-<Esc>jq2@a')).toEqual(['q', 'I', 'j', 'q', '2', '@']);
    expect(commandsOf('ab\ncd', { row: 0, col: 0 }, '"ayyj"ap/c<CR>')).toEqual(['"', 'y', 'y', 'j', '"', 'p', '/']);
    expect(commandsOf('ab', { row: 0, col: 0 }, 'xk')).toBeNull();
  });
});

describe('prover', () => {
  // Optima the par audit verified (.plan/study-paraudit.json): found, and nothing shorter exists in the alphabet.
  const AUDIT: [string, Pos, string, number][] = [
    ['The quick brrown fox', { row: 0, col: 0 }, 'The quick brown fox', 3],
    ['if (resdy) go()', { row: 0, col: 0 }, 'if (ready) go()', 4],
    ['Hello  World', { row: 0, col: 0 }, 'Hello World', 2],
    ['keep\nremove me\nkeep too', { row: 0, col: 0 }, 'keep\nkeep too', 2],
    ['header\n\n\n\nbody', { row: 0, col: 0 }, 'header\nbody', 2],
    ['aaa bbb ccc ddd', { row: 0, col: 0 }, 'aaa ddd', 3],
    ['total = price * qty // TODO', { row: 0, col: 0 }, 'total = price * qty', 3],
    ['result = compute(x) + offset;', { row: 0, col: 0 }, 'result = compute(x);', 3],
    ['grid[row + 1][col]', { row: 0, col: 6 }, 'grid[0][col]', 3],
    ['margin: 10px 20px 10px 20px;', { row: 0, col: 0 }, 'margin: 0;', 5],
    ['TODO: everything', { row: 0, col: 0 }, 'done', 6],
  ];
  for (const [text, cursor, target, optimum] of AUDIT)
    it(`finds the ${optimum}-key optimum for ${JSON.stringify(text)}`, () => {
      const p = prove(text, cursor, target, { maxKeys: optimum, maxNodes: 400000 });
      expect(p.keys).not.toBeNull();
      expect(len(p.keys!)).toBe(optimum);
      expect(lands(text, cursor, p.keys!, target)).toBe(true);
      const none = prove(text, cursor, target, { maxKeys: optimum - 1, maxNodes: 400000 });
      expect(none).toMatchObject({ keys: null, exhausted: true });
    });

  it('with repeat, the dot and ; join the alphabet and can beat every other answer', () => {
    const start = { row: 0, col: 0 };
    // rYw. (4 keys) against SYaY<Esc> (5) without the dot
    expect(prove('XaX', start, 'YaY', { maxKeys: 4, maxNodes: 100000 })).toMatchObject({ keys: null, exhausted: true });
    const dot = prove('XaX', start, 'YaY', { maxKeys: 4, maxNodes: 100000, repeat: true });
    expect(dot.keys).toMatch(/\.$/);
    expect(len(dot.keys!)).toBe(4);
    expect(lands('XaX', start, dot.keys!, 'YaY')).toBe(true);
    // ; and , only follow a find, the dot only a change; every answer replays
    for (const [text, target] of [['a1b1c1', 'abc'], ['ab, cd, ef', 'ab,cd,ef'], ['x-y-z', 'x+y+z']]) {
      const p = prove(text, start, target, { maxKeys: 6, maxNodes: 60000, repeat: true });
      if (p.keys) expect(lands(text, start, p.keys, target), p.keys).toBe(true);
    }
    expect(prove('ab', start, 'ab', { maxKeys: 3, repeat: true }).keys).toBe('');
  });

  it('respects seals, seeds and the node budget', () => {
    const p = prove('The quick brrown fox', { row: 0, col: 0 }, 'The quick brown fox', { maxKeys: 3, deny: ['x'] });
    expect(p.keys).not.toBeNull();
    expect(parseKeys(p.keys!)).not.toContain('x');
    const seeded = prove('The quick brrown fox', { row: 0, col: 0 }, 'The quick brown fox', { maxKeys: 0, seeds: ['wwlx', 'bogus'] });
    expect(seeded.keys).toBe('wwlx');
    const cut = prove('The quick brrown fox', { row: 0, col: 0 }, 'The quick brown fox', { maxKeys: 3, maxNodes: 50 });
    expect(cut).toMatchObject({ exhausted: false });
    expect(cut.nodes).toBeLessThanOrEqual(51);
    const sealed = prove('XaX', { row: 0, col: 0 }, 'YaY', { maxKeys: 4, maxNodes: 100000, repeat: true, deny: ['.'] });
    expect(sealed.keys).toBeNull();
  });

  it('keeps the runtime budget small (throughput measured here, see prove.ts)', () => {
    const t0 = performance.now();
    const p = prove('margin: 10px 20px 10px 20px;', { row: 0, col: 0 }, 'margin: 0;', { maxKeys: 4, maxNodes: 1e6, repeat: true });
    const perNode = (performance.now() - t0) / p.nodes;
    expect(p.exhausted).toBe(true);
    // At even 10 microseconds a node (a slow browser), the runtime cap stays well under 50 ms.
    expect(RUNTIME_PROOF.maxNodes * Math.max(perNode, 0.01)).toBeLessThan(50);
  });

  it('forges a family challenge well inside a frame budget', () => {
    const times: number[] = [];
    for (const family of Object.keys(FAMILY_LEVEL) as Family[])
      for (let seed = 0; seed < 12; seed++) {
        const t0 = performance.now();
        expect(forgeChallenge({ seed, families: [family] })).not.toBeNull();
        times.push(performance.now() - t0);
      }
    const mean = times.reduce((a, b) => a + b, 0) / times.length;
    // Measured in Node: a few milliseconds each. A browser several times slower still stays near 50 ms.
    expect(mean).toBeLessThan(15);
  });
});

describe('challenge decks', () => {
  it('deal hand-written items first, then mix in forged ones that replay', () => {
    for (const kind of ['beetle', 'wraith', 'golem', 'klik'] as const) {
      const next = challengeDeck(kind, false, rng(11));
      const dealt = Array.from({ length: 40 }, next);
      const edits = dealt.filter((c) => c.kind === 'edit');
      expect(edits.slice(0, 2).every((c) => !c.id?.startsWith('forge')), kind).toBe(true);
      const forged = edits.filter((c) => parseForgeId(c.id ?? ''));
      expect(forged.length, kind).toBeGreaterThanOrEqual(5);
      for (const c of edits) expect(lands(c.text, c.cursor, c.solution, c.target!), `${kind} ${c.id}`).toBe(true);
    }
  });

  it('forged rounds match the tier: beetle rounds stay at level 1', () => {
    expect(FORGE_LEVEL.beetle).toBe(1);
    const next = challengeDeck('beetle', true, rng(3));
    const forged = Array.from({ length: 60 }, next).filter((c) => parseForgeId(c.id ?? ''));
    const level1 = new Set(OPS.filter((o) => o.level === 1).map((o) => o.id));
    for (const c of forged) expect(level1.has(opOf(c)!), c.id).toBe(true);
  });

  const ACT_TWO: BugKind[] = ['crab', 'cricket', 'eel', 'wasp', 'owl'];
  for (const kind of ACT_TWO)
    it(`${kind}: deals mostly its own family, every challenge sound`, () => {
      const family = FAMILY_OF[kind]!;
      for (const warden of [false, true]) {
        const dealt = Array.from({ length: 30 }, challengeDeck(kind, warden, rng(kind.length * 7 + (warden ? 1 : 0))));
        for (const c of dealt) {
          if (c.kind === 'reach') {
            const v = new Vim({ text: c.text, cursor: c.cursor, readonly: true });
            v.feedKeys(c.solution);
            expect(v.cursor, `${kind} reach`).toEqual(c.goal);
          } else expect(problems(c), `${kind} ${c.id}`).toEqual([]);
        }
        const own = dealt.filter((c) => opById(opOf(c) ?? '')?.family === family);
        expect(own.length, `${kind} warden=${warden}`).toBeGreaterThanOrEqual(warden ? 28 : 15);
        expect(new Set(own.map(opOf)).size, kind).toBeGreaterThanOrEqual(2);
        if (!warden) expect(own.length, kind).toBeLessThan(30);
      }
    });

  const ACT_THREE: BugKind[] = ['spider', 'mole', 'shifter', 'toad', 'automaton'];
  for (const kind of ACT_THREE)
    it(`${kind}: deals mostly its own Act III family and reviews older ones, every challenge sound`, () => {
      const family = FAMILY_OF[kind]!;
      expect(FAMILY_LEVEL[family], kind).toBeGreaterThanOrEqual(11);
      for (const warden of [false, true]) {
        const dealt = Array.from({ length: 30 }, challengeDeck(kind, warden, rng(kind.length * 11 + (warden ? 1 : 0))));
        for (const c of dealt) expect(problems(c), `${kind} ${c.id}`).toEqual([]);
        const own = dealt.filter((c) => opById(opOf(c) ?? '')?.family === family);
        expect(own.length, `${kind} warden=${warden}`).toBeGreaterThanOrEqual(warden ? 30 : 20);
        expect(new Set(own.map(opOf)).size, kind).toBeGreaterThanOrEqual(3);
        if (!warden) {
          const others = dealt.filter((c) => opById(opOf(c) ?? '')?.family !== family);
          expect(others.length, kind).toBeGreaterThanOrEqual(5);
          // a review is always something the road taught before this region
          for (const c of others) expect(opById(opOf(c)!)!.level, `${kind} ${c.id}`).toBeLessThan(FAMILY_LEVEL[family]);
        }
      }
    });

  it('The Overwriter deals every Act III family in turn, warden or not', () => {
    expect(UNDERTEXT).toEqual(ACT_THREE.map((k) => FAMILY_OF[k]));
    for (const warden of [false, true]) {
      const dealt = Array.from({ length: 20 }, challengeDeck('overwriter', warden, rng(warden ? 31 : 30)));
      for (const c of dealt) expect(problems(c), c.id).toEqual([]);
      const families = dealt.map((c) => opById(opOf(c) ?? '')?.family);
      expect(families.slice(0, 5)).toEqual([...UNDERTEXT]);
      expect(families.slice(5, 10)).toEqual([...UNDERTEXT]);
      expect(new Set(dealt.map(opOf)).size).toBeGreaterThanOrEqual(10);
    }
  });

  it('every enemy kind has a deck, and the same seed deals the same rounds', () => {
    for (const kind of BUG_KINDS) {
      const a = Array.from({ length: 12 }, challengeDeck(kind, false, rng(5)));
      const b = Array.from({ length: 12 }, challengeDeck(kind, false, rng(5)));
      expect(a, kind).toEqual(b);
    }
  });
});
