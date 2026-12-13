import { describe, expect, it } from 'vitest';
import { findRun, isClosed, woundStart } from '../src/battle/encounters/boss';
import { BOSS_FILES } from '../src/battle/encounters/bossfiles';
import { HYDRAS } from '../src/battle/encounters/hydras';
import { BOSS_REACH_CARD, ENCOUNTER_CARDS, ENEMY_CARDS, GHOST_PHASE_CARD, wordCount } from '../src/battle/encounters/lessons';
import { Round } from '../src/battle/encounters/round';
import { phaseChallenge } from '../src/battle/encounters/encounter';
import type { RoundPlan } from '../src/battle/encounters/types';
import { ENEMIES } from '../src/battle/challenges';
import { rules } from '../src/rules';
import { parseKeys, Vim } from '../src/vim';

const len = (k: string) => parseKeys(k).length;
const replay = (text: string, cursor: { row: number; col: number }, keys: string) => {
  const v = new Vim({ text, cursor });
  v.feedKeys(keys);
  return v;
};
const pace = { base: 5, perKey: 1.5 };

describe('hydras', () => {
  for (const h of HYDRAS) {
    describe(h.id, () => {
      it('has one fault repeated on 5 to 8 lines', () => {
        const a = h.text.split('\n');
        const b = h.target.split('\n');
        expect(a.length).toBe(b.length);
        const faulty = a.filter((l, i) => l !== b[i]).length;
        expect(faulty).toBeGreaterThanOrEqual(5);
        expect(faulty).toBeLessThanOrEqual(8);
      });

      for (const k of ['solution', 'best', 'lineByLine'] as const) {
        it(`${k} replays to the target`, () => {
          const v = replay(h.text, h.cursor, h[k]);
          expect(v.getText()).toBe(h.target);
          expect(v.mode).toBe('normal');
          expect(v.keyCount).toBe(len(h[k]));
        });
      }

      it('line by line blows the budget in every mode, the smart solution fits it', () => {
        // budget = 2 × par; par is the smart solution, or the best one where criticals use it
        expect(len(h.lineByLine)).toBeGreaterThan(2 * len(h.solution));
        expect(len(h.solution)).toBeLessThanOrEqual(2 * len(h.best));
        expect(len(h.best)).toBeLessThanOrEqual(len(h.solution));
        expect(h.solution).toMatch(/\.|@|:s|:%s|norm/);
      });

      it('fixing line by line through a round grows a head back', () => {
        const plan: RoundPlan = {
          type: 'hydra',
          ch: { kind: 'edit', prompt: h.prompt, text: h.text, cursor: h.cursor, target: h.target, solution: h.solution, best: h.best },
          timing: 'untimed',
          seal: null,
          hydra: h,
          phase: null,
          phaseNo: 0,
          phases: 0,
          lesson: [],
          demo: null,
          shown: false,
        };
        const r = new Round(plan, rules('medium').battle, pace);
        const heads: number[] = [];
        for (const k of parseKeys(h.lineByLine)) for (const e of r.key(k)) if (e.t === 'head') heads.push(e.row);
        expect(heads.length).toBeGreaterThan(0);
        expect(r.done).toBe(false);
        // the smart solution never does
        const smart = new Round(plan, rules('medium').battle, pace);
        for (const k of parseKeys(h.solution)) expect(smart.key(k).some((e) => e.t === 'head')).toBe(false);
        expect(smart.done).toBe(true);
      });
    });
  }

  it('ids are unique', () => {
    expect(new Set(HYDRAS.map((h) => h.id)).size).toBe(HYDRAS.length);
  });
});

/** King Klik and the Archivist (Act II's final boss) fight in three phases, the Overwriter in four; every other warden in two. */
/** Old Burrow's phases are three short ex commands each, so it digs a third (a warden as long as its neighbours). */
const PHASES: Partial<Record<string, number>> = { klik: 3, owl: 3, mole: 3, overwriter: 4 };
/** Deep Grep and the Archivist's index are long files that scroll; every other phase fits the editor. */
const LONG_FILES = new Set(['eel', 'owl']);

describe('boss files', () => {
  for (const [kind, file] of Object.entries(BOSS_FILES)) {
    const phases = PHASES[kind] ?? 2;
    it(`${kind} has ${phases} phases, the last a ghost race (except the first warden's)`, () => {
      expect(file.phases.length).toBe(phases);
      expect(file.phases.at(-1)!.ghost ?? false).toBe(kind !== 'slime');
      expect(file.phases.slice(0, -1).some((p) => p.ghost)).toBe(false);
    });

    file.phases.forEach((p, no) => {
      describe(`${kind} phase ${no + 1}`, () => {
        it(`is a 10 to ${LONG_FILES.has(kind) ? 40 : 20} line file`, () => {
          const n = p.text.split('\n').length;
          expect(n).toBeGreaterThanOrEqual(10);
          expect(n).toBeLessThanOrEqual(LONG_FILES.has(kind) ? 40 : 20);
        });

        if (p.kind === 'reach') {
          it('the solution strikes every weak point, read-only', () => {
            const plan: RoundPlan = {
              type: 'boss',
              ch: phaseChallenge(p, file.id, no),
              timing: 'untimed',
              seal: null,
              hydra: null,
              phase: p,
              phaseNo: no,
              phases: file.phases.length,
              lesson: [],
              demo: null,
              shown: false,
            };
            const r = new Round(plan, rules('hardcore').battle, pace);
            const left: number[] = [];
            for (const k of parseKeys(p.solution)) for (const e of r.key(k)) if (e.t === 'wounds') left.push(e.open);
            expect(left).toEqual(p.points.map((_, i) => p.points.length - 1 - i));
            expect(r.done).toBe(true);
            expect(r.bells).toBe(0);
          });
          it('weak points sit on text, not on blanks', () => {
            const lines = p.text.split('\n');
            for (const q of p.points) expect(lines[q.row][q.col] ?? ' ').not.toBe(' ');
          });
          return;
        }

        it('the solution closes every wound and reaches the target', () => {
          const v = replay(p.text, p.cursor, p.solution);
          expect(v.getText()).toBe(p.target);
          expect(v.mode).toBe('normal');
          for (const w of p.wounds) expect(isClosed(v.lines, w)).toBe(true);
        });

        it('every wound is open at the start and closed in the target, and its heal run is unique', () => {
          const start = p.text.split('\n');
          const target = p.target.split('\n');
          for (const w of p.wounds) {
            expect(isClosed(start, w)).toBe(false);
            expect(findRun(target, w.heal)).toBeGreaterThanOrEqual(0);
            expect(start.filter((l) => l === w.at).length).toBe(1);
          }
        });

        for (const w of p.wounds) {
          it(`"${w.name}" closes alone with its own fix`, () => {
            const v = replay(p.text, woundStart(p, w), w.fix);
            expect(v.mode).toBe('normal');
            expect(p.wounds.map((x) => isClosed(v.lines, x))).toEqual(p.wounds.map((x) => x === w));
          });
        }

        it('a round reports the wounds as they close', () => {
          const plan: RoundPlan = {
            type: 'boss',
            ch: phaseChallenge(p, file.id, no),
            timing: 'clock',
            seal: null,
            hydra: null,
            phase: p,
            phaseNo: no,
            phases: file.phases.length,
            lesson: [],
            demo: null,
            shown: false,
          };
          const r = new Round(plan, rules('medium').battle, pace);
          expect(r.open).toBe(p.wounds.length);
          let solved = false;
          for (const k of parseKeys(p.solution)) solved = r.key(k).some((e) => e.t === 'solved') || solved;
          expect(r.open).toBe(0);
          expect(solved).toBe(true);
          expect(r.verdict().crit).toBe(true);
        });
      });
    });
  }
});

describe('lesson cards', () => {
  it('every enemy kind has one, and each is at most 45 words', () => {
    for (const kind of Object.keys(ENEMIES)) expect(ENEMY_CARDS[kind as keyof typeof ENEMY_CARDS], kind).toBeDefined();
    for (const c of [...Object.values(ENEMY_CARDS), ...Object.values(ENCOUNTER_CARDS), GHOST_PHASE_CARD, BOSS_REACH_CARD]) {
      expect(wordCount(c!.body), c!.id).toBeLessThanOrEqual(45);
    }
  });
});
