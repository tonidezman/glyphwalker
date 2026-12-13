import { describe, expect, it } from 'vitest';
import { cardHtml } from '../src/golf/card';
import { advance, dailyHole, dayOf, liveStreak, type DailyState } from '../src/golf/daily';
import { COURSES, courseIndexOf, HOLES, SHRINE_HOLES, UNDERTEXT_SHRINE_HOLES, type Hole } from '../src/golf/holes';
import { medalFor, medalLine, meetsClear } from '../src/golf/medals';
import { courseCleared, courseOpen, holeCleared, nextHole, playableHoles, type Bests } from '../src/golf/progress';
import { parseKeys, Vim } from '../src/vim';

/** Replays keys one by one; reports the first key after which the hole was already finished. */
function replay(h: Hole, keys: string) {
  const v = new Vim({ text: h.start, cursor: h.cursor });
  const toks = parseKeys(keys);
  let bells = 0;
  let finishedAt = -1;
  toks.forEach((t, i) => {
    if (v.feed(t).bell) bells++;
    if (finishedAt < 0 && v.mode === 'normal' && v.getText() === h.target) finishedAt = i + 1;
  });
  return { text: v.getText(), mode: v.mode, keys: v.keyCount, length: toks.length, bells, finishedAt };
}

const LEGACY = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7', 'h8', ...Array.from({ length: 10 }, (_, i) => `g${i + 9}`)];

describe('golf holes replay through the engine', () => {
  for (const h of HOLES) {
    const routes: [string, string | undefined][] = [
      ['par', h.solution],
      ['naive', h.naive],
      ['best', h.best],
    ];
    for (const [kind, keys] of routes) {
      if (keys === undefined) continue;
      it(`${h.id} "${h.name}" ${kind}: ${keys}`, () => {
        const r = replay(h, keys);
        expect(r.text).toBe(h.target);
        expect(r.mode).toBe('normal');
        expect(r.keys).toBe(r.length);
        // fair on tees where a bell is a stroke, and the hole is finished by the last key, not before
        expect(r.bells).toBe(0);
        expect(r.finishedAt).toBe(r.length);
      });
    }
  }
});

describe('golf content', () => {
  it('sixteen courses of nine holes with unique ids, keeping every original hole', () => {
    expect(COURSES).toHaveLength(16);
    for (const c of COURSES) expect(c.holes).toHaveLength(9);
    expect(HOLES).toHaveLength(144);
    const ids = HOLES.map((h) => h.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(COURSES.map((c) => c.id)).size).toBe(COURSES.length);
    for (const id of LEGACY) expect(ids).toContain(id);
    expect(ids.filter((id) => !LEGACY.includes(id)).length).toBeGreaterThanOrEqual(36 + 45);
  });

  it("Act II's four courses follow Act I's, in the order of its wings, and hold the six shrine holes", () => {
    expect(COURSES.slice(7, 11).map((c) => c.name)).toEqual(['Tally', 'Echo', 'Grep', 'Loops and Ledgers']);
    expect(SHRINE_HOLES).toEqual(['sc-hub', 'sc-tally', 'sc-echo', 'sc-grep', 'sc-hive', 'sc-archive']);
    const actTwo = COURSES.slice(7, 11).flatMap((c) => c.holes.map((h) => h.id));
    for (const id of SHRINE_HOLES) expect(actTwo).toContain(id);
    expect(courseIndexOf('sc-tally')).toBe(7);
    expect(courseIndexOf('sc-echo')).toBe(8);
    expect(courseIndexOf('sc-grep')).toBe(9);
    expect(courseIndexOf('sc-hive')).toBe(10);
    expect(courseIndexOf('sc-archive')).toBe(10);
  });

  it("Act III's five courses come last, in the order of the Undertext's regions, and hold its six shrine holes", () => {
    expect(COURSES.slice(11).map((c) => c.name)).toEqual(['Lattice', 'Burrows', 'Changelings', 'Glob', 'Foundry']);
    expect(UNDERTEXT_SHRINE_HOLES).toEqual(['ut-hub', 'ut-select', 'ut-range', 'ut-sub', 'ut-global', 'ut-norm']);
    // the hub opens the first course, and each region's shrine closes its own
    expect(COURSES[11].holes[0].id).toBe('ut-hub');
    expect(COURSES.slice(11).map((c) => c.holes[8].id)).toEqual(['ut-select', 'ut-range', 'ut-sub', 'ut-global', 'ut-norm']);
    expect(UNDERTEXT_SHRINE_HOLES.map(courseIndexOf)).toEqual([11, 11, 12, 13, 14, 15]);
    // no shrine id is shared between the acts
    expect(UNDERTEXT_SHRINE_HOLES.filter((id) => (SHRINE_HOLES as readonly string[]).includes(id))).toEqual([]);
  });

  it('every hole has a name, a blurb, a hint, and a buffer that changes', () => {
    for (const h of HOLES) {
      expect(h.name && h.blurb && h.hint, h.id).toBeTruthy();
      expect(h.start, h.id).not.toBe(h.target);
    }
  });

  it('buffers fit the editor pane (43 columns, 12 lines)', () => {
    for (const h of HOLES) {
      const lines = [...h.start.split('\n'), ...h.target.split('\n')];
      expect(Math.max(...lines.map((l) => l.length)), h.id).toBeLessThanOrEqual(43);
      expect(Math.max(h.start.split('\n').length, h.target.split('\n').length), h.id).toBeLessThanOrEqual(12);
    }
  });

  it('naive is longer than par (leaving room for silver), and a stored best is strictly shorter', () => {
    for (const h of HOLES) {
      const l = medalLine(h);
      expect(l.naive, h.id).toBeGreaterThanOrEqual(l.par + 2);
      expect(l.silver, h.id).toBeGreaterThan(l.par);
      if (h.best !== undefined) expect(parseKeys(h.best).length, h.id).toBeLessThan(l.par);
    }
  });

  // the skills the courses promise, each found in at least one par or best route
  const SKILLS: [string, RegExp][] = [
    ['counts', /(^|[^"\d])[2-9](<C-a>|[a-zA-Z~@.]|g[J])/],
    ['word motions', /[wbeWBE]/],
    ['f t ;', /[ft].*;/],
    ['text objects', /[ia][w"(\[tp]/],
    ['operator + motion', /[dcy>][wWeEbB$G}t]/],
    ['dot', /\./],
    ['yank register', /<C-r>0/],
    ['named register macro', /qa.*@a/],
    ['macros', /qq.*q\d?@q/],
    ['visual', /[vV]/],
    [':s with groups', /:%?s\/.*\\\(.*\\1/],
    [':g/pat/d', /:g\/[^/]+\/d/],
    [':v', /:v\//],
    [':norm', /:%?norm /],
    [':sort', /:sor/],
    ['Ctrl-A', /<C-a>/],
    ['J', /\dJ/],
    ['gJ', /gJ/],
    ['gU', /gU/],
    ['~', /~/],
    ['p and P', /[pP]/],
    [':t and :m', /:g\/[^/]*\/[tm][$0]/],
    // Act II
    ['counted operator', /d\dw|\d>>|>\dj|\ddd/],
    ['count on dot', /\d\./],
    ['counted insert', /\d[oA]/],
    ['* and n.', /\*.*n\./],
    [';.', /;\./],
    [':&&', /&&/],
    ['cgn', /cgn/],
    ['gn with another operator', /gUgn/],
    ['# and n', /#.*n/],
    ['search as a motion', /d\/\w+<CR>/],
    ['search offset', /\/e<CR>/],
    [':s very magic', /\\v/],
    [':s character class', /\[aeiou\]/],
    ['counted macro', /q\d@q/],
    ['@@', /@@/],
    ['append to a register', /"A/],
    ['a put over a selection that keeps the yank', /VP/],
    ['black hole register', /"_/],
    [':put', /:g\/[^/]*\/pu/],
    // Act III
    ['Visual r', /v[^:]*r./],
    ['Ctrl-V r', /<C-v>[^:]*r./],
    ['V r', /Vr./],
    ['Ctrl-V I', /<C-v>[^:]*I/],
    ['Ctrl-V c', /<C-v>\d?[jk][^:]*c\w/],
    ['Ctrl-V $A', /<C-v>\d?[jk]\$A/],
    ['Ctrl-V A padding a ragged edge', /<C-v>\d?[jk]A/],
    ['dot after a block insert', /<C-v>[^:]*I.*<Esc>\$?\./],
    ['gv', /gv/],
    ['Visual >', /gv>/],
    ['Ctrl-V <', /<C-v>\d?[jk]\d<$/],
    ['Visual u', /<C-v>G\$u/],
    ['Visual U', /<C-v>\d?jU/],
    [':m to an address', /:\$m1/],
    [':m and :t chained with |', /:\$m\d\|\dm\$/],
    [':t a range to 0', /:\d,\dt0/],
    [':t to $', /:\dt\$\|/],
    [':d in a chain', /:\dd\|/],
    [':sort a range', /:\d,\dsor/],
    [':s on a range to $', /:\d,\$s\//],
    ['\\> word end', /s\\>/],
    ['\\< word start', /\\<\./],
    ['\\u', /\\u/],
    ['\\r', /\\r/],
    ['i flag', /\/gi<CR>/],
    ['backreference in the pattern', /\(\.\)\\1/],
    [':&& on a range', /\|\d,\d&&/],
    ['three groups', /\\3\.\\2\.\\1/],
    [':v/./d', /:v\/\.\/d/],
    [':g/pat/m$', /:g\/[^/]+\/m\$/],
    [':g/pat/m0', /:g\/[^/]+\/m0/],
    [':g/pat/+d', /:g\/[^/]+\/\+d/],
    [':g/pat/t.', /:g\/[^/]+\/t\./],
    [':g on a range', /:\d,\dg\//],
    [':g then :s', /:g\/[^/]+\/s\//],
    [':g with two commands', /:g\/[^/]+\/m\$\|s/],
    [':g/pat/norm', /:g\/[^/]+\/norm /],
    [':g/pat/+norm', /:g\/[^/]+\/\+norm /],
    [':%norm', /:%norm /],
    [':norm on a Visual range', /vip:norm /],
    [':norm @q', /norm @[a-z]/],
    ['a macro cut from the buffer', /"[a-z]D/],
    ['counted macro with a search', /qq<C-a>\/.*q\d@q/],
  ];
  for (const [skill, re] of SKILLS) {
    it(`some hole teaches ${skill}`, () => {
      expect(HOLES.some((h) => re.test(h.solution) || (h.best !== undefined && re.test(h.best)))).toBe(true);
    });
  }
});

describe('medal lines', () => {
  const line = (par: number, naive: number, best?: number) => medalLine({ solution: 'x'.repeat(par), naive: 'x'.repeat(naive), best: best === undefined ? undefined : 'x'.repeat(best) } as Hole);

  it('silver sits at the midpoint of naive and par, rounded down', () => {
    expect(line(4, 9).silver).toBe(6);
    expect(line(4, 10).silver).toBe(7);
    expect(line(3, 4).silver).toBe(3);
  });

  it('silver allows two keys over par wherever the naive route leaves room, and never reaches the naive route', () => {
    expect(line(3, 6).silver).toBe(5); // the midpoint alone would allow one key over par
    expect(line(2, 5).silver).toBe(4);
    expect(line(8, 11).silver).toBe(10);
    expect(line(11, 13).silver).toBe(12); // no room: the naive route stays bronze
    expect(line(6, 8).silver).toBe(7);
    let tight = 0;
    for (const h of HOLES) {
      const l = medalLine(h);
      expect(l.silver, h.id).toBeLessThan(l.naive);
      expect(l.silver, h.id).toBeGreaterThanOrEqual(Math.min(l.naive - 1, l.par + 2));
      if (l.silver - l.par <= 1) tight++;
    }
    expect(tight).toBeLessThanOrEqual(10);
    const home = COURSES[0].holes.filter((h) => medalLine(h).silver - medalLine(h).par <= 1);
    expect(home.length).toBeLessThanOrEqual(3);
  });

  it('bronze for any solve, silver to the midpoint, gold at par', () => {
    const l = line(4, 10);
    expect(medalFor(40, l)).toBe('bronze');
    expect(medalFor(8, l)).toBe('bronze');
    expect(medalFor(7, l)).toBe('silver');
    expect(medalFor(5, l)).toBe('silver');
    expect(medalFor(4, l)).toBe('gold');
  });

  it('an ace needs a stored best: beating par without one is still gold', () => {
    expect(medalFor(2, line(4, 10)).toString()).toBe('gold');
    const withBest = line(5, 11, 3);
    expect(withBest.ace).toBe(3);
    expect(medalFor(4, withBest)).toBe('gold');
    expect(medalFor(3, withBest)).toBe('ace');
    expect(medalFor(2, withBest)).toBe('ace');
  });

  it('a best that is not shorter than par gives no ace line', () => {
    expect(line(5, 9, 5).ace).toBeNull();
  });

  it('clear rules', () => {
    const plain = line(4, 10);
    expect(meetsClear(null, 'any', plain)).toBe(false);
    expect(meetsClear('bronze', 'any', plain)).toBe(true);
    expect(meetsClear('bronze', 'silver', plain)).toBe(false);
    expect(meetsClear('silver', 'silver', plain)).toBe(true);
    expect(meetsClear('silver', 'gold', plain)).toBe(false);
    expect(meetsClear('gold', 'gold', plain)).toBe(true);
    // without an ace line, 'ace' asks for gold; with one, it asks for the ace
    expect(meetsClear('gold', 'ace', plain)).toBe(true);
    expect(meetsClear('gold', 'ace', line(5, 11, 3))).toBe(false);
    expect(meetsClear('ace', 'ace', line(5, 11, 3))).toBe(true);
  });

  it('real holes: par earns gold, naive earns bronze', () => {
    for (const h of HOLES) {
      const l = medalLine(h);
      expect(medalFor(l.par, l), h.id).toBe('gold');
      expect(medalFor(l.naive, l), h.id).toBe('bronze');
      if (h.best !== undefined) expect(medalFor(parseKeys(h.best).length, l), h.id).toBe('ace');
    }
  });
});

describe('the next hole', () => {
  const list = [...COURSES[0].holes, ...COURSES[1].holes];
  const last = list[list.length - 1];

  it('steps along the playable holes, both ways', () => {
    expect(nextHole(list, list[0].id, 1, () => false)?.id).toBe(list[1].id);
    expect(nextHole(list, list[0].id, -1, () => false)?.id).toBe(last.id);
    expect(nextHole(list, 'no-such-hole', 1, () => false)).toBeUndefined();
  });

  it("past the last hole, goes to the first one still to clear, not course 1's first", () => {
    const left = COURSES[0].holes[4];
    expect(nextHole(list, last.id, 1, (h) => h.id !== left.id)?.id).toBe(left.id);
    // with every other hole cleared, the hole list instead (never the same hole again)
    expect(nextHole(list, last.id, 1, (h) => h.id !== last.id)).toBeNull();
    expect(nextHole(list, last.id, 1, () => true)).toBeNull();
  });
});

describe('course unlocks', () => {
  /** Best stroke counts that earn `medal` on every hole of the given courses. */
  function scores(courses: number[], medal: 'par' | 'silver' | 'naive'): Record<string, number> {
    const out: Record<string, number> = {};
    for (const i of courses) {
      for (const h of COURSES[i].holes) {
        const l = medalLine(h);
        out[h.id] = medal === 'par' ? l.par : medal === 'silver' ? l.silver : l.naive;
      }
    }
    return out;
  }

  it('only the first course is open on a fresh save', () => {
    expect(COURSES.map((_, i) => courseOpen(i, {}, 'any'))).toEqual([true, ...Array(COURSES.length - 1).fill(false)]);
    expect(playableHoles({}, 'gold')).toEqual(COURSES[0].holes);
  });

  it('a course opens when every hole of the one before is cleared', () => {
    const silver = scores([0], 'silver');
    expect(courseOpen(1, silver, 'silver')).toBe(true);
    expect(courseOpen(1, silver, 'any')).toBe(true);
    expect(courseOpen(2, silver, 'silver')).toBe(false);
    const almost: Bests = { ...silver };
    delete (almost as Record<string, number>)[COURSES[0].holes[8].id];
    expect(courseOpen(1, almost, 'any')).toBe(false);
  });

  it('the clear rule decides which medals count', () => {
    const naive = scores([0], 'naive');
    // naive routes earn bronze or silver: enough on Easy, not on Hard
    expect(courseCleared(COURSES[0], naive, 'any')).toBe(true);
    expect(courseCleared(COURSES[0], naive, 'gold')).toBe(false);
    const gold = scores([0, 1], 'par');
    expect(courseOpen(2, gold, 'gold')).toBe(true);
    expect(holeCleared(COURSES[1].holes[0], gold, 'gold')).toBe(true);
    expect(playableHoles(gold, 'gold')).toHaveLength(27);
  });

  it("each of the Undertext's courses also opens once its region is reached in the adventure", () => {
    const at = (id: string) => COURSES.findIndex((c) => c.id === id);
    const regions: [string, string][] = [['lattice', 'lattice'], ['burrows', 'burrows'], ['changelings', 'masks'], ['glob', 'marsh'], ['foundry', 'foundry']];
    for (const [course, map] of regions) {
      const i = at(course);
      expect(COURSES[i].region?.map, course).toBe(map);
      expect(courseOpen(i, {}, 'silver'), course).toBe(false);
      expect(courseOpen(i, {}, 'silver', new Set([map])), course).toBe(true);
      // reaching another region opens only that region's course
      expect(courseOpen(i, {}, 'silver', new Set(['undertext', 'core'])), course).toBe(false);
    }
    expect(playableHoles({}, 'silver', new Set(['marsh']))).toEqual([...COURSES[0].holes, ...COURSES[at('glob')].holes]);
    // only the Undertext's courses follow a region
    expect(COURSES.filter((c) => c.region).map((c) => c.id)).toEqual(regions.map(([c]) => c));
  });

  it('Act II courses open in turn after Command Line', () => {
    const actOne = scores([0, 1, 2, 3, 4, 5, 6], 'par');
    expect(courseOpen(7, actOne, 'gold')).toBe(true);
    expect(courseOpen(8, actOne, 'gold')).toBe(false);
    const tally = scores([0, 1, 2, 3, 4, 5, 6, 7], 'silver');
    expect(courseOpen(8, tally, 'silver')).toBe(true);
    expect(courseOpen(8, tally, 'gold')).toBe(false);
    const all = scores([...COURSES.keys()], 'par');
    expect(playableHoles(all, 'gold')).toHaveLength(HOLES.length);
    expect(playableHoles(all, 'ace').length).toBeLessThan(HOLES.length);
  });

  it('Act III courses open in turn after Loops and Ledgers', () => {
    const actTwo = scores([...Array(11).keys()], 'par');
    expect(courseOpen(11, actTwo, 'gold')).toBe(true);
    expect(courseOpen(12, actTwo, 'gold')).toBe(false);
    expect(playableHoles(actTwo, 'gold')).toHaveLength(108);
    const lattice = scores([...Array(12).keys()], 'silver');
    expect(courseOpen(12, lattice, 'silver')).toBe(true);
    expect(courseOpen(12, lattice, 'gold')).toBe(false);
    const almost: Record<string, number> = scores([...Array(15).keys()], 'par');
    expect(courseOpen(15, almost, 'gold')).toBe(true);
    delete almost['ut-global'];
    expect(courseOpen(15, almost, 'gold')).toBe(false);
    expect(courseOpen(14, almost, 'gold')).toBe(true);
  });
});

describe('daily hole', () => {
  it('is the same all day and differs from day to day', () => {
    expect(dailyHole('2026-12-11')).toBe(dailyHole('2026-12-11'));
    expect(dailyHole('2026-12-11')).not.toBe(dailyHole('2026-12-12'));
  });

  it('visits every hole once before repeating', () => {
    const start = Date.UTC(2027, 0, 1);
    const seen = new Set<string>();
    for (let d = 0; d < HOLES.length; d++) {
      const t = new Date(start + d * 86_400_000);
      seen.add(dailyHole(dayOf(new Date(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()))).id);
    }
    expect(seen.size).toBe(HOLES.length);
  });

  it('dayOf uses the local calendar date', () => {
    expect(dayOf(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('streaks grow on consecutive days and reset after a gap', () => {
    let s: DailyState = { last: null, streak: 0, longest: 0 };
    s = advance(s, '2026-12-30');
    s = advance(s, '2026-12-31');
    s = advance(s, '2027-01-01');
    expect(s).toEqual({ last: '2027-01-01', streak: 3, longest: 3 });
    expect(advance(s, '2027-01-01')).toBe(s);
    expect(liveStreak(s, '2027-01-02')).toBe(3);
    expect(liveStreak(s, '2027-01-03')).toBe(0);
    s = advance(s, '2027-01-03');
    expect(s).toEqual({ last: '2027-01-03', streak: 1, longest: 3 });
  });
});

describe('result card', () => {
  const h = HOLES[0];
  const base = {
    hole: h,
    line: medalLine(h),
    golf: { tee: 'Club', hints: 'ladder', attempts: null, bellIsStroke: false, showPar: true, clearWith: 'silver' } as const,
    strokes: 9,
    bells: 0,
    medal: 'bronze' as const,
    assisted: false,
    best: 9,
    improved: true,
    log: ['j', 'j', 'j', 'j'],
    canRetry: true,
    single: false,
    opened: null,
    streak: null,
  };

  it('shows the coach tip with its keys as keycaps', () => {
    const html = cardHtml({ ...base, coach: 'jjjj: try 4j' });
    expect(html).toContain('<div class="r-tip"><span class="lbl">coach</span><kbd>jjjj</kbd>: try <kbd>4j</kbd></div>');
  });

  it('on a tee without hints, says what clears the hole and where help lives, until the hole is cleared', () => {
    const pro = { tee: 'Pro', hints: 'none', attempts: null, bellIsStroke: false, showPar: true, clearWith: 'gold' } as const;
    const silver = cardHtml({ ...base, golf: pro, medal: 'silver', strokes: base.line.silver });
    expect(silver).toContain(`There is a way in <b>${base.line.par}</b>. Press <kbd>r</kbd> to try again. Gold clears a hole on the Pro tee; if you are stuck, the Club tee (Medium) has <kbd>:hint</kbd>, and your Pro bests stay here.`);
    expect(silver).not.toContain('Peek with');
    // the Club tee still points at its hints, and says nothing of other tees
    const club = cardHtml({ ...base, medal: 'bronze' });
    expect(club).toContain('Peek with <kbd>:hint</kbd> during the hole.');
    expect(club).not.toContain('clears a hole');
  });

  it('shows no tip without one, or when the solution was shown', () => {
    expect(cardHtml(base)).not.toContain('r-tip');
    expect(cardHtml({ ...base, coach: null })).not.toContain('r-tip');
    expect(cardHtml({ ...base, assisted: true, coach: 'jjjj: try 4j' })).not.toContain('r-tip');
  });

  it('keeps a long attempt (and a long best run) to its last 48 keys, so the card fits the window', () => {
    const long = [...Array.from({ length: 80 }, (_, i) => (i % 2 ? 'h' : 'l')), 'W', 'x'];
    const row = (html: string, label: string) => new RegExp(`<span class="lbl">${label}</span>(.*?)</div>`).exec(html)?.[1] ?? '';
    const html = cardHtml({ ...base, strokes: long.length, log: long, improved: false, ghost: long });
    for (const label of ['you typed', 'your best run']) {
      const keys = row(html, label);
      expect(keys.match(/<kbd/g)?.length, label).toBe(48);
      expect(keys, label).toMatch(/^<span class="more">…<\/span>/);
      expect(keys, label).toMatch(/<kbd class="">W<\/kbd><kbd class="">x<\/kbd>$/);
    }
    // a short one is shown whole
    expect(row(cardHtml(base), 'you typed').match(/<kbd/g)?.length).toBe(4);
  });
});
