import { describe, expect, it } from 'vitest';
import { DIFFICULTIES, rules } from '../src/rules';
import { newSave } from '../src/core/save';
import { getMark, setMark, type MarkBook } from '../src/world/jumps';
import { parseMap, type MapDef } from '../src/world/logic';
import type { ScriptBook } from '../src/world/script';
import {
  bugDelay,
  bugHunts,
  defeatNote,
  hazardHit,
  heartsText,
  hurts,
  isHazard,
  nearestOpen,
  planDefeat,
  rewindVisit,
  settleDefeat,
  shrineHeals,
  startVisit,
  wakeHp,
} from '../src/world/stakes';

const here = { map: 'mire', x: 20, y: 14 };
const entry = { map: 'mire', x: 1, y: 16 };
const shrine = { map: 'wordwood', x: 5, y: 12 };

describe('hazards', () => {
  it('only embers, liquid and mire hurt', () => {
    expect(['ember', 'liquid', 'mire'].every((w) => isHazard(w as never))).toBe(true);
    expect(['wall', 'entity', 'none', 'tall', 'nobracket'].some((w) => isHazard(w as never))).toBe(false);
  });

  it('hurt when a step, leap or seek lands on one, or a dash would end in the mire', () => {
    expect(hurts('liquid', 'l')).toBe(true);
    expect(hurts('ember', 'w')).toBe(true);
    expect(hurts('ember', 'f')).toBe(true);
    expect(hurts('mire', '$')).toBe(true);
    expect(hurts('wall', 'l')).toBe(false);
    expect(hurts('entity', 'h')).toBe(false);
  });

  it('do not hurt a dash that cannot even start (`$` at the end of the line stays put)', () => {
    expect(hurts('liquid', '$')).toBe(false);
    expect(hurts('ember', '0')).toBe(false);
    expect(hurts('liquid', 'G')).toBe(false);
  });

  it('cost the mode’s damage and empty hearts count as a defeat', () => {
    expect(hazardHit(6, 0)).toEqual({ hp: 6, lost: 0, defeated: false });
    expect(hazardHit(6, 1)).toEqual({ hp: 5, lost: 1, defeated: false });
    expect(hazardHit(2, 2)).toEqual({ hp: 0, lost: 2, defeated: true });
    expect(hazardHit(1, 2)).toEqual({ hp: 0, lost: 1, defeated: true });
  });

  it('a hero somehow left with no hearts is not immune: a hit that should hurt floors him', () => {
    expect(hazardHit(0, 2)).toEqual({ hp: 0, lost: 0, defeated: true });
    expect(hazardHit(0, 1).defeated).toBe(true);
    // Easy's free bounce (and the grace after a hit) stays free
    expect(hazardHit(0, 0).defeated).toBe(false);
  });

  it('per mode: Easy bounces for free, Medium costs half a heart, Hard and Hardcore a whole one', () => {
    expect(DIFFICULTIES.map((d) => hazardHit(6, rules(d).world.hazardDamage).lost)).toEqual([0, 1, 2, 2]);
  });

  it('describe the loss in hearts', () => {
    expect(heartsText(1)).toBe('½ heart');
    expect(heartsText(2)).toBe('1 heart');
    expect(heartsText(3)).toBe('1½ hearts');
    expect(heartsText(4)).toBe('2 hearts');
  });
});

describe('defeat', () => {
  const ctx = { here, entry, checkpoint: shrine };

  it('retry refights a battle at once, and shakes off a hazard where you stand', () => {
    expect(planDefeat('retry', 'battle', ctx)).toMatchObject({ refight: true, rewind: false, heal: 'full' });
    expect(planDefeat('retry', 'hazard', ctx)).toMatchObject({ refight: false, at: here, heal: 'full' });
  });

  it('shrine wakes at the checkpoint with half hearts, or at the map entry without one', () => {
    expect(planDefeat('shrine', 'battle', ctx)).toMatchObject({ refight: false, rewind: false, at: shrine, heal: 'half', note: 'shrine' });
    expect(planDefeat('shrine', 'hazard', { here, entry })).toMatchObject({ at: entry, heal: 'half', note: 'entry' });
    expect(planDefeat('shrine', 'battle', { here, entry, checkpoint: null }).at).toEqual(entry);
  });

  it('entry wakes at the map entry with full hearts; rewind also undoes the region', () => {
    expect(planDefeat('entry', 'battle', ctx)).toMatchObject({ rewind: false, at: entry, heal: 'full' });
    expect(planDefeat('rewind', 'hazard', ctx)).toMatchObject({ rewind: true, refight: false, at: entry, heal: 'full' });
  });

  it('follows each mode’s rule', () => {
    const notes = DIFFICULTIES.map((d) => planDefeat(rules(d).world.defeat, 'battle', ctx).note);
    expect(notes).toEqual(['refight', 'shrine', 'shrine', 'rewind']);
  });

  it('says before a fight what losing it will cost (the defeat card)', () => {
    const note = (d: (typeof DIFFICULTIES)[number], c: Parameters<typeof planDefeat>[2] = ctx) => defeatNote(planDefeat(rules(d).world.defeat, 'battle', c), 6);
    expect(note('easy')).toBe('Nothing is lost: you try again at once, with 3 hearts.');
    expect(note('medium')).toBe('You will wake at the last shrine you visited, with 1½ hearts.');
    expect(note('medium', { here, entry, checkpoint: null })).toBe('You will wake where you entered this land, with 1½ hearts.');
    expect(note('hardcore')).toMatch(/^The land rewinds: .* where you entered, with 3 hearts\.$/);
  });

  it('settling a defeat rewinds first (taking back a heart container), then restores hearts', () => {
    const save = { ...newSave('hardcore'), hp: 0 };
    const visit = startVisit(save, entry);
    save.maxHp += 2;
    save.chests.push('hamlet.q');
    settleDefeat(save, visit, planDefeat('rewind', 'hazard', { here, entry }), () => 'heart');
    expect(save.chests).toEqual([]);
    expect(save.hp).toBe(visit.maxHp);
    const medium = { ...newSave('medium'), hp: 0 };
    settleDefeat(medium, startVisit(medium, entry), planDefeat('shrine', 'battle', { here, entry, checkpoint: shrine }), () => undefined);
    expect(medium.hp).toBe(Math.ceil(medium.maxHp / 2));
  });

  it('half hearts round up and never wake you at zero', () => {
    expect(wakeHp('half', 6)).toBe(3);
    expect(wakeHp('half', 8)).toBe(4);
    expect(wakeHp('half', 1)).toBe(1);
    expect(wakeHp('full', 8)).toBe(8);
  });
});

describe('shrines', () => {
  const base = { finished: true, healedThisVisit: false, hp: 2, maxHp: 6 };
  it('heal per mode: always, once per region visit, never', () => {
    expect(shrineHeals('always', { ...base, healedThisVisit: true })).toBe(true);
    expect(shrineHeals('once', base)).toBe(true);
    expect(shrineHeals('once', { ...base, healedThisVisit: true })).toBe(false);
    expect(shrineHeals('never', base)).toBe(false);
  });
  it('only finished shrines heal, and only when you are hurt', () => {
    expect(shrineHeals('always', { ...base, finished: false })).toBe(false);
    expect(shrineHeals('always', { ...base, hp: 6 })).toBe(false);
  });
});

describe('roaming bugs', () => {
  it('step within the mode’s interval', () => {
    for (const d of DIFFICULTIES) {
      const s = rules(d).world.bugStep;
      expect(bugDelay(s, 0)).toBe(s[0]);
      expect(bugDelay(s, 0.999)).toBeLessThan(s[1]);
    }
  });
  it('hunt only when taught, close enough, not cooling down, and the mode allows chasing', () => {
    const near = { dist: 3, taught: true, cooldown: 0 };
    expect(bugHunts(4, near)).toBe(true);
    expect(bugHunts(4, { ...near, dist: 5 })).toBe(false);
    expect(bugHunts(4, { ...near, taught: false })).toBe(false);
    expect(bugHunts(4, { ...near, cooldown: 2 })).toBe(false);
    expect(bugHunts(rules('easy').world.bugChase, near)).toBe(false);
    expect(bugHunts(rules('hardcore').world.bugChase, { ...near, dist: 8 })).toBe(true);
  });
});

describe('region rewind', () => {
  it('undoes bugs, chests (with their runes, hearts and pages) and thorns from this visit only', () => {
    const save = newSave('hardcore');
    save.bugs = ['hamlet.g'];
    save.chests = ['hamlet.c'];
    save.runes = ['w', 'b', 'e'];
    save.scrolls = ['basics', 'words', 'edits'];
    save.flags = ['talk:elder', 'cut:hamlet.t'];
    const v = startVisit(save, { map: 'wordwood', x: 0, y: 10 });

    save.bugs.push('wordwood.e');
    save.chests.push('wordwood.c', 'wordwood.q');
    save.runes.push('x');
    save.scrolls.push('fixes', 'blade', 'heart');
    save.flags.push('talk:quill', 'cut:wordwood.t');
    save.maxHp += 2;
    v.healed = true;

    const lessons: Record<string, string> = { 'wordwood.c': 'blade', 'wordwood.q': 'heart', 'hamlet.c': 'words' };
    rewindVisit(save, v, (id) => lessons[id]);
    expect(save.bugs).toEqual(['hamlet.g']);
    expect(save.chests).toEqual(['hamlet.c']);
    expect(save.runes).toEqual(['w', 'b', 'e']);
    expect(save.maxHp).toBe(6);
    // pages from talks stay; pages from the closed chests go
    expect(save.scrolls).toEqual(['basics', 'words', 'edits', 'fixes']);
    expect(save.flags).toEqual(['talk:elder', 'cut:hamlet.t', 'talk:quill']);
    expect(v.healed).toBe(false);
  });
});

describe('region rewind: marks and melted wax', () => {
  it('puts every mark back as it stood on arrival: new ones vanish, moved ones return, capitals too', () => {
    const save = newSave('hardcore');
    const book = save as typeof save & MarkBook;
    setMark(book, 'a', { map: 'hive', x: 1, y: 1 });
    setMark(book, 'A', { map: 'echo', x: 5, y: 5 });
    setMark(book, "'", { map: 'hive', x: 2, y: 2 });
    const v = startVisit(book, { map: 'hive', x: 1, y: 10 });

    setMark(book, 'a', { map: 'hive', x: 9, y: 9 });
    setMark(book, 'b', { map: 'hive', x: 3, y: 3 });
    setMark(book, 'A', { map: 'hive', x: 4, y: 4 });
    setMark(book, 'B', { map: 'hive', x: 6, y: 6 });
    setMark(book, "'", { map: 'hive', x: 7, y: 7 });
    rewindVisit(book, v, () => undefined);
    expect(getMark(book, 'a', 'hive')).toEqual({ map: 'hive', x: 1, y: 1 });
    expect(getMark(book, 'b', 'hive')).toBe(null);
    expect(getMark(book, 'A', 'hive')).toEqual({ map: 'echo', x: 5, y: 5 });
    expect(getMark(book, 'B', 'hive')).toBe(null);
    expect(getMark(book, "'", 'hive')).toEqual({ map: 'hive', x: 2, y: 2 });
    // the snapshot is a copy: marks dropped after the rewind do not leak into it
    setMark(book, 'c', { map: 'hive', x: 8, y: 8 });
    rewindVisit(book, v, () => undefined);
    expect(getMark(book, 'c', 'hive')).toBe(null);
  });

  it('a land with no marks on arrival has none after the rewind', () => {
    const save = newSave('hardcore') as ReturnType<typeof newSave> & MarkBook;
    const v = startVisit(save, { map: 'tally', x: 0, y: 0 });
    setMark(save, 'q', { map: 'tally', x: 3, y: 3 });
    rewindVisit(save, v, () => undefined);
    expect(getMark(save, 'q', 'tally')).toBe(null);
  });

  it('wax melted during the visit sets again; wax melted before stays melted', () => {
    const save = newSave('hardcore');
    save.flags = ['melt:hive.M'];
    const v = startVisit(save, { map: 'hive', x: 1, y: 10 });
    save.flags.push('melt:hive.N', 'talk:qora');
    rewindVisit(save, v, () => undefined);
    expect(save.flags).toEqual(['melt:hive.M', 'talk:qora']);
  });

  it('script rooms read again as they did on arrival: edits made in the visit are taken back', () => {
    const save = newSave('hardcore') as ReturnType<typeof newSave> & ScriptBook;
    save.scripts = { 'undertext.E': ['mend'] };
    const v = startVisit(save, { map: 'undertext', x: 21, y: 24 });
    save.scripts['undertext.E'] = [''];
    save.scripts['undertext.B'] = ['silken', 'silken', 'silken'];
    rewindVisit(save, v, () => undefined);
    expect(save.scripts).toEqual({ 'undertext.E': ['mend'] });
    // a copy, not the save's own record
    save.scripts['undertext.E'].push('x');
    rewindVisit(save, v, () => undefined);
    expect(save.scripts).toEqual({ 'undertext.E': ['mend'] });
  });
});

describe('a safe place to wake', () => {
  const def: MapDef = {
    id: 't',
    name: 't',
    theme: 'meadow',
    rows: ['#####', '#.~s#', '#~~.#', '#####'],
    marks: { s: { t: 'sign', text: ['hi'] } },
  };
  it('is the nearest standable cell nobody occupies', () => {
    const m = parseMap(def);
    expect(nearestOpen(m, 1, 1)).toEqual({ x: 1, y: 1 });
    expect(nearestOpen(m, 3, 1)).toEqual({ x: 3, y: 2 });
    expect(nearestOpen(m, 2, 2)).toEqual({ x: 3, y: 2 });
    expect(nearestOpen(m, 1, 2)).toEqual({ x: 1, y: 1 });
  });
});
