import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toAchievement } from '../src/achievements';
import { factsOf } from '../src/achievements/facts';
import { blankLifetime } from '../src/achievements/lifetime';
import { ACHIEVEMENTS, GROUPS } from '../src/achievements/list';
import type { Stores } from '../src/achievements/stores';
import { newSave } from '../src/core/save';
import { blankEntry } from '../src/learn/ledger';
import { SKILLS } from '../src/learn/skills';
import { blankTally } from '../src/learn/tally';
import { listModes } from '../src/modes/registry';
import '../src/modes/practice';
import '../src/modes/profile';
import { dateText, duration, moveSel, nextUp, num, profileHtml, rankOf, TABS, type Badge, type Tab } from '../src/modes/profile/view';

class MemoryStorage {
  m = new Map<string, string>();
  getItem = (k: string) => this.m.get(k) ?? null;
  setItem = (k: string, v: string) => void this.m.set(k, String(v));
  removeItem = (k: string) => void this.m.delete(k);
}

const NOW = Date.UTC(2026, 11, 12, 9);

function stores(over: Partial<Stores> = {}): Stores {
  return {
    now: NOW,
    save: null,
    lifetime: blankLifetime(),
    clock: { minutes: 192, days: 4, keys: 12345 },
    golf: {},
    golfDaily: { streak: 2, longest: 5 },
    arena: { medium: 2450 },
    daily: { days: {}, best: 0 },
    runs: [],
    ledger: { skills: { 'op.x': { ...blankEntry(), stage: 3 } } },
    tally: blankTally(),
    katas: { best: {}, passed: {} },
    placement: null,
    ...over,
  };
}

const badges = (earnedIds: string[] = []): Badge[] =>
  ACHIEVEMENTS.map((a) => ({ ...toAchievement(a, earnedIds.includes(a.id) ? NOW : null), have: 0, need: 1, fresh: earnedIds.includes(a.id) }));

const page = (tab: Tab, over: Partial<Stores> = {}, sel = 0) => profileHtml({ facts: factsOf(stores(over)), badges: badges(['first-squash']), tab, sel });

describe('the Profile mode', () => {
  beforeEach(() => vi.stubGlobal('localStorage', new MemoryStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it('is in the title menu after Practice', () => {
    const modes = listModes();
    const profile = modes.find((m) => m.id === 'profile');
    const practice = modes.find((m) => m.id === 'practice')!;
    expect(profile?.label).toBe('Profile');
    expect(profile!.order).toBeGreaterThan(practice.order);
    expect(profile!.note()).toMatch(/^0 \/ \d+ achievements$/);
  });
});

describe('the Profile pages', () => {
  it('show the lifetime record, Arena bests, the Gauntlet, the Daily and golf medals', () => {
    const html = page('record');
    expect(html).toContain('12,345');
    expect(html).toContain('3h 12m');
    expect(html).toContain('2,450');
    expect(html).toContain('Golf medals');
    expect(html).toContain('Daily hole: streak <b>2</b>');
    for (const t of TABS) expect(html).toContain(t.name);
  });

  it('count criticals as perfects, in the lifetime record and the adventure alike (as the battle and the ending do)', () => {
    const banked = (crits: number) => ({ ...blankLifetime(), banked: { battles: 20, crits, steps: 0, keys: 0 } });
    const record = page('record', { lifetime: banked(12) });
    expect(record).toMatch(/12<\/b>\s*<span[^>]*>perfects</);
    expect(page('record', { lifetime: banked(1) })).toMatch(/1<\/b>\s*<span[^>]*>perfect</);
    const save = { ...newSave('medium'), stats: { keys: 50, battles: 3, crits: 1, steps: 40, startedAt: NOW } };
    expect(page('adventure', { save })).toMatch(/1<\/b>\s*<span[^>]*>perfect</);
    for (const html of [record, page('adventure', { save })]) expect(html).not.toMatch(/criticals?</);
  });

  it('show the adventure, or say there is none', () => {
    expect(page('adventure')).toContain('No adventure in progress');
    const html = page('adventure', { save: { ...newSave('hard'), bugs: ['hamlet.G'], flags: [] } });
    expect(html).toContain('Homerow Hamlet');
    expect(html).toContain('Hard');
    // Act II regions keep their names until Act II opens, and the Undertext's until the Archivist falls
    expect(html).toContain('???');
    const act2 = page('adventure', { save: { ...newSave('hard'), flags: ['act2'] } });
    expect(act2).toContain('The Scriptorium');
    expect(page('adventure', { save: { ...newSave('hard'), flags: ['act2', 'act2:done'] } })).not.toContain('???');
  });

  it('show every belt with its skills by stage', () => {
    const html = page('belts');
    expect(html.match(/class="pf-belt"/g)?.length).toBe(9);
    const cells = (html.match(/<span class="cells">.*?<\/span>/g) ?? []).join('');
    expect(cells.match(/<i class="s\d"><\/i>/g)?.length).toBe(SKILLS.length);
    expect(html).toContain('<i class="s3"></i>');
    expect(html).toContain('in Practice places you');
    expect(page('belts', { placement: { at: NOW, belts: ['passed', 'partial', 'failed', 'untested', 'untested', 'untested', 'untested', 'untested', 'untested'], raised: 20 } })).toContain('pf-tag place passed');
  });

  it('show the achievements by group, with the chosen one in full', () => {
    const html = page('achievements', {}, 0);
    for (const g of GROUPS) expect(html).toContain(g.name);
    expect(html.match(/class="pf-cell/g)?.length).toBe(ACHIEVEMENTS.length);
    expect(html).toContain('pf-cell sel fresh');
    expect(html).toContain(`Earned ${dateText(NOW)}`);
    expect(html).toContain('<em class="pf-new">new</em>');
  });

  it('read numbers and times the short way', () => {
    expect(num(1234567)).toBe('1,234,567');
    expect(duration(45)).toBe('45m');
    expect(duration(192)).toBe('3h 12m');
    expect(duration(41 * 60 + 5)).toBe('41h');
  });
});

describe('moving through the badges', () => {
  const all = badges();
  const firstOf = (g: string) => all.findIndex((b) => b.group === g);

  it('steps with h and l and stays inside the list', () => {
    expect(moveSel(all, 0, 'l')).toBe(1);
    expect(moveSel(all, 0, 'h')).toBe(0);
    expect(moveSel(all, all.length - 1, 'l')).toBe(all.length - 1);
  });

  it('jumps between groups with j and k, keeping the column where it can', () => {
    const second = GROUPS[1].id;
    expect(moveSel(all, 2, 'j')).toBe(firstOf(second) + 2);
    expect(moveSel(all, firstOf(second) + 2, 'k')).toBe(2);
    expect(moveSel(all, 0, 'k')).toBe(0);
    // a long row into a short one lands on its last badge
    const arena = firstOf('arena');
    const arenaSize = all.filter((b) => b.group === 'arena').length;
    expect(moveSel(all, firstOf('record') + 12, 'j')).toBe(arena + arenaSize - 1);
    expect(moveSel(all, 5, '0')).toBe(0);
    expect(all[moveSel(all, 0, '$')].group).toBe(all[0].group);
  });
});

describe('the next achievements', () => {
  it('put the ones furthest along first', () => {
    const list = badges().map((b) => (b.id === 'keys-25k' ? { ...b, have: 20000, need: 25000 } : b.id === 'keys-1k' ? { ...b, have: 100, need: 1000 } : b));
    const next = nextUp(list, 3);
    expect(next.map((b) => b.id).slice(0, 2)).toEqual(['keys-25k', 'keys-1k']);
    expect(next.length).toBe(3);
    expect(nextUp(badges(ACHIEVEMENTS.map((a) => a.id)))).toEqual([]);
  });
});

describe('the belt the Profile wears', () => {
  it('is the last belt earned in a row from White', () => {
    const f = (ids: string[]) => factsOf(stores({ ledger: { skills: Object.fromEntries(ids.map((id) => [id, { ...blankEntry(), stage: 2 }])) } })).belts;
    expect(rankOf(f([]))).toBe(0);
    expect(rankOf(f(SKILLS.filter((s) => s.belt <= 2).map((s) => s.id)))).toBe(2);
    // a gap in the Yellow belt stops the rank at White, whatever comes after
    expect(rankOf(f(SKILLS.filter((s) => s.belt !== 2).map((s) => s.id)))).toBe(1);
  });
});
