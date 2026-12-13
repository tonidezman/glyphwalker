/**
 * A forged round's best line keeps to the tools its level has taught. The best line is what Hard judges criticals
 * against, what its clock is timed from and what a ghost rival types, so an Act II register round must not be
 * raced or judged by a `:g` line (Act III, level 14), nor an Act I or Act II repeat by a Visual block (level 11).
 * Without a level (free play) and at the tool's own level, the expert lines stay.
 */
import { describe, expect, it } from 'vitest';
import { FAMILY_LEVEL, forgeChallenge, type Family, type Level } from '../src/forge';
import { opById } from '../src/forge/ops';
import { Vim, type Pos } from '../src/vim';

/** The level that teaches each Act II and Act III tool, read off the engine's own command names. */
function toolLevel(text: string, cursor: Pos, keys: string): number {
  let top = 0;
  const v = new Vim({
    text,
    cursor,
    onCommand: (e) => {
      const lv =
        e.name === ':normal' ? 15
        : e.name === ':g' || e.name === ':v' ? 14
        : e.name === ':m' || e.name === ':t' || e.name === ':d' ? 12
        : e.kind === 'visual' ? 11
        : e.register ? 10
        : e.kind === 'macro' ? 9
        : 0;
      top = Math.max(top, lv);
    },
  });
  v.feedKeys(keys);
  return top;
}

const opOf = (id?: string) => opById(id?.split(':')[1] ?? '');

describe('best lines keep to the level', () => {
  const cases: [string, number, Family | undefined][] = [
    ['register rounds (the Cipher Owl)', FAMILY_LEVEL.register, 'register'],
    ['macro rounds (the Loop Wasp)', FAMILY_LEVEL.macro, 'macro'],
    ['dot rounds (the Echo Cricket)', FAMILY_LEVEL.dot, 'dot'],
    ['Act I wraith rounds', 2, undefined],
    ['Act I and II rounds of every kind', 10, undefined],
  ];
  for (const [what, level, family] of cases)
    it(what, () => {
      const over: string[] = [];
      let dealt = 0;
      for (let seed = 1; seed <= 90; seed++) {
        const c = forgeChallenge({ seed: seed * 7919, level: level as Level, ...(family ? { families: [family] } : {}) });
        if (c) dealt++;
        if (!c?.best) continue;
        // a tool the teaching line itself types is fair game (the Cipher Owl's own viwp is a Visual put)
        const cap = Math.max(level, toolLevel(c.text, c.cursor, c.solution));
        if (toolLevel(c.text, c.cursor, c.best) > cap) over.push(`${c.id}: ${c.best}`);
      }
      expect(over).toEqual([]);
      expect(dealt).toBeGreaterThanOrEqual(88);
    });

  it('a gathered register keeps the taught route as its par line, with no :g shortcut below level 14', () => {
    let gathers = 0;
    for (let seed = 1; seed <= 200 && gathers < 12; seed++) {
      const c = forgeChallenge({ seed, level: 10, families: ['register'] });
      if (opOf(c?.id)?.id !== 'reg-gather') continue;
      gathers++;
      expect(c!.best ?? '', c!.id).not.toMatch(/^:g/);
    }
    expect(gathers).toBe(12);
  });

  it('free play and the tool\'s own level keep the expert lines', () => {
    const gather = opById('reg-gather')!;
    const wrap = opById('macro-wrap')!;
    let g = 0;
    let block = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const c = forgeChallenge({ seed, families: ['register'] });
      if (opOf(c?.id) === gather && c!.best?.startsWith(':g')) g++;
      const m = forgeChallenge({ seed, level: 11, families: ['macro'] });
      if (opOf(m?.id) === wrap && m!.best?.includes('<C-v>')) block++;
    }
    expect(g).toBeGreaterThan(5);
    expect(block).toBeGreaterThan(5);
  });
});
