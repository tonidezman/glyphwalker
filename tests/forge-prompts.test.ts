/**
 * Forge prompts read the way the game's hand-written text does: ranges as "lines 3 to 7", the dot named as a key
 * ("; and the dot"), and a fault described as what the player sees.
 */
import { describe, expect, it } from 'vitest';
import { forgeOp } from '../src/forge/forge';
import { opById, OPS } from '../src/forge/ops';

/** Prompts of up to `seeds` challenges of one operator. */
const prompts = (id: string, seeds = 60): string[] => {
  const op = opById(id)!;
  return Array.from({ length: seeds }, (_, seed) => forgeOp(op, seed + 1)?.challenge.prompt).filter((p): p is string => !!p);
};

describe('forge prompts', () => {
  it('write a range of lines as "lines 3 to 7", never "lines 3-7"', () => {
    const ranged: string[] = [];
    for (const op of OPS)
      for (const p of prompts(op.id, 30)) {
        // (quoted text such as a date "2026-12-01" may still hold a hyphen)
        expect(p, op.id).not.toMatch(/\blines \d+-\d+\b/i);
        if (/\b\d+ to \d+\b/.test(p)) ranged.push(op.id);
      }
    // the counted, block, macro and repeat faults all name ranges
    for (const id of ['count-dd', 'count-indent', 'macro-wrap', 'repeat-end', 'block-insert']) expect(ranged, id).toContain(id);
  });

  it('keep-only asks to delete all the others, not every other line', () => {
    const keep = prompts('global-keep');
    expect(keep.length).toBeGreaterThan(0);
    for (const p of keep) expect(p).toMatch(/^Keep only the lines with ".+": delete all the others with one :v\.$/);
  });

  it('a duplicated line appears twice (one copy), it was not copied twice', () => {
    const dup = prompts('extra-line', 120).filter((p) => /twice/.test(p));
    expect(dup.length).toBeGreaterThan(0);
    for (const p of dup) expect(p).toMatch(/^Line \d+ appears twice\. Delete one copy\.$/);
  });

  it('a repeat with ; names the dot as a key, not a full stop', () => {
    for (const id of ['dot-f-space', 'dot-f-swap']) {
      const ps = prompts(id);
      expect(ps.length, id).toBeGreaterThan(0);
      for (const p of ps) expect(p, id).toMatch(/Fix one, then repeat with ; and the dot\.$/);
    }
  });
});
