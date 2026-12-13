/**
 * First meetings. When the rules allow lessons, the first fight against an enemy kind and the first
 * round of each encounter type open with an intro card and a ghost demo, then an untimed round.
 * What has been met is remembered in localStorage under `glyphwalker.met`.
 */
import type { BattleRules } from '../../rules';
import type { BugKind } from '../../world/logic';
import type { EncounterType, LessonCard } from './types';

export const ENEMY_CARDS: Partial<Record<BugKind, LessonCard>> = {
  slime: {
    id: 'enemy:slime',
    title: 'Glitch Slime',
    body: 'Slimes hide a weak point in the text. Move your cursor onto the glowing cell before the bar runs out. Fewer keys hit harder: reach it within par for a critical.',
  },
  beetle: {
    id: 'enemy:beetle',
    title: 'Typo Beetle',
    body: 'Beetles chew single letters. Repair the left buffer until it matches the goal, and finish in Normal mode. Your tools: `x` `r` `~` `i` `a` `A` `I` `o` `O`.',
  },
  wraith: {
    id: 'enemy:wraith',
    title: 'Line Wraith',
    body: 'Wraiths haunt whole words and lines. Operators take a motion: `dw` deletes a word, `cw` changes one, `dd` takes the line. The dot `.` repeats your last change.',
  },
  golem: {
    id: 'enemy:golem',
    title: 'Bracket Golem',
    body: 'Golems live inside brackets and quotes. Text objects such as `ci"` and `di(` change what is inside without hunting for the edges.',
  },
  klik: {
    id: 'enemy:klik',
    title: 'King Klik',
    body: 'The king defaces the Keyboard Charter in three waves. Every wound you close costs him a point of HP. His last wave is a race against his ghost.',
  },
  crab: {
    id: 'enemy:crab',
    title: 'Tally Crab',
    body: 'Crabs count every key. The same command three times in a row is refused, so put a count in front instead: `5j` walks five lines, `3dd` deletes three, `d4w` four words, `3J` joins three lines.',
  },
  cricket: {
    id: 'enemy:cricket',
    title: 'Echo Cricket',
    body: 'Crickets repeat their damage. Make the fix once, move to the next place, and press the dot `.` to repeat your last change. `j.` and `w.` are the cricket\'s bane.',
  },
  eel: {
    id: 'enemy:eel',
    title: 'Grep Eel',
    body: 'Eels hide far down long files. Search instead of scrolling: `/word` then Enter jumps to the next match, `n` to the one after, `N` back. `*` and `#` search for the word under the cursor.',
  },
  wasp: {
    id: 'enemy:wasp',
    title: 'Loop Wasp',
    body: 'Wasps repeat a pattern on many lines. Record a macro: `qq`, make the edit, end on the next line, `q`. Then `@q` replays it, `@@` replays it again, and `5@q` five times.',
  },
  owl: {
    id: 'enemy:owl',
    title: 'Cipher Owl',
    body: 'Owls hoard text. Registers are named boxes: `"ayy` yanks a line into a, `"ap` puts it back. A capital `"A` appends, and a plain yank also lands in `"0`, where no delete can reach it.',
  },
  spider: {
    id: 'enemy:spider',
    title: 'Lattice Spider',
    body: 'Spiders string one fault down a column. `Ctrl-V` starts a block: stretch it with a count and `j`, then `I` or `A` types on every row, `c` `r` `d` `U` change it all, and `gv` takes it again. `$` reaches each ragged end.',
  },
  mole: {
    id: 'enemy:mole',
    title: 'Range Mole',
    body: 'Moles move whole lines. Name lines by number instead of walking: `:3,7d` deletes lines 3 to 7, `:12m.` brings line 12 under the cursor, `:2t.` copies line 2 there, `:.,+2m$` sends three lines to the end. Marks work too: `:\'a,\'bd`.',
  },
  shifter: {
    id: 'enemy:shifter',
    title: 'Glyph Shifter',
    body: 'Shifters rewrite every match. `:%s/old/new/g` changes each one in the file. `\\<word\\>` matches whole words, `\\(` `\\)` capture and `\\1` puts back, `&` is the match. After one `:s`, `g&` repeats it everywhere and `:&&` on a new range.',
  },
  toad: {
    id: 'enemy:toad',
    title: 'Glob Toad',
    body: 'Toads swallow every line that matches. `:g/pat/d` deletes them all, `:v/pat/d` deletes all the others, and `:g/pat/normal A;` types keys on each. `:g/^/m0` moves every line to the top in turn: the file comes out reversed.',
  },
  automaton: {
    id: 'enemy:automaton',
    title: 'Norm Automaton',
    body: 'Automatons run one recipe on every line. `:%norm A;` types `A;` on each, `:5,9norm .` repeats your last change there, `:%norm @q` plays a macro, and a line where the keys fail is skipped. Their seal jams typing by hand outside `:normal`.',
  },
  overwriter: {
    id: 'enemy:overwriter',
    title: 'The Overwriter',
    body: 'It means to `:%d` the world. Four phases, every Act III tool: blocks, ranges, `:s`, `:g` and `:normal`, with old tricks between. Each wound you close costs it a point. Its last phase races its ghost, typing its best line.',
  },
};

/** Duels need no card of their own: the enemy's card explains them. */
export const ENCOUNTER_CARDS: Partial<Record<EncounterType, LessonCard>> = {
  hydra: {
    id: 'enc:hydra',
    title: 'Hydra',
    body: 'One fault repeats down the file. Fix it once, then repeat the fix with the dot `.`. Line by line blows the key budget, and every time it does, a fixed line grows back.',
  },
  ghost: {
    id: 'enc:ghost',
    title: 'Ghost duel',
    body: 'A rival ghost types the best known answer, one key at a time. The pips above the editor are its progress. Finish before the last pip lights or take the hit.',
  },
  boss: {
    id: 'enc:boss',
    title: 'Boss file',
    body: 'A warden wounds a whole file. Each wound is one fault, and its HP is the wounds still open. Close them all before the long clock runs out. New wounds open in the next phase.',
  },
  seal: {
    id: 'enc:seal',
    title: 'Seal',
    body: 'This bug jams some keys. A sealed key rings the bell and does nothing. The buffer can still be repaired without them: find another way.',
  },
  echo: {
    id: 'enc:echo',
    title: 'Echo',
    body: 'The same change is needed in several places, and the key budget only fits typing it once. Make it, move on, press `.` to repeat it. Type it out again and the budget breaks: the bug strikes.',
  },
  trawl: {
    id: 'enc:trawl',
    title: 'Trawl',
    body: 'A long file, and the fault hides far below. The goal shows only the spot, not its line number. Search for a word you can see there: `/word` Enter, then `n` for the next match.',
  },
  trial: {
    id: 'enc:trial',
    title: 'Macro trial',
    body: 'Many lines need the same edit in several steps, too many for the dot. Record it once with `qq` … `q`, ending on the next line, then replay with a count. Line by line blows the budget.',
  },
  heist: {
    id: 'enc:heist',
    title: 'Heist',
    body: 'The owl snatches the unnamed register, so `p` alone is refused. Yank or delete into a named register, as in `"add`, and put from it with `"ap`. After a delete, `"0p` puts your last yank.',
  },
  web: {
    id: 'enc:web',
    title: 'Web',
    body: 'The same edit at the same column of many lines, and a budget that only fits one selection. `Ctrl-V` and a count make the block; one `I`, `A`, `c` or `r` does every row. Line by line breaks the budget: the bug strikes.',
  },
  burrow: {
    id: 'enc:burrow',
    title: 'Burrow',
    body: 'Lines that belong far away, and a budget too small to walk there and back. Read the numbers in the gutter: `:18m.` brings line 18 here, `:3t.` copies line 3 here. Counting `j` and `k` blows the budget.',
  },
  shift: {
    id: 'enc:shift',
    title: 'Shift',
    body: 'Every match in the file needs the same rewrite, and the budget fits one command line. `:%s/pat/new/g` does them all; `\\<` `\\>`, groups and `&` make the pattern exact. Rewriting each one by hand blows the budget.',
  },
  glob: {
    id: 'enc:glob',
    title: 'Glob',
    body: 'Lines scattered through the file need the same thing done. `:g/pat/` finds every line that matches and runs a command on each: `d`, `m0`, `t$`, `s/a/b/` or `normal` keys. Fixing them one by one blows the budget.',
  },
  norm: {
    id: 'enc:norm',
    title: 'Assembly line',
    body: 'Many lines, one recipe of Normal-mode keys. `:%norm` or `:2,9norm` runs it on every line, and a counted macro (`7@q`) runs a recorded one. In a command line, `Ctrl-V` types the next key as it is. Line by line blows the budget.',
  },
};

/** The boss card for a file of weak points to strike (Elder Glitch): no wounds to repair, only cells to reach. */
export const BOSS_REACH_CARD: LessonCard = {
  id: 'enc:boss',
  title: 'Boss file',
  body: 'A warden hides weak points all over a whole file. Its HP is the weak points still glowing: strike each by moving onto it before the long clock runs out. New weak points open in the next phase.',
};

/** Shown before the first race against a warden's ghost (its phase stays a race). */
export const GHOST_PHASE_CARD: LessonCard = {
  id: 'enc:ghost-phase',
  title: 'Ghost race',
  body: 'This warden sends its ghost to race you. The ghost types the best known answer, one key at a time. Close every wound before it finishes, or take the hit and race again.',
};

export interface MetStore {
  has(id: string): boolean;
  add(id: string): void;
}

const MET_KEY = 'glyphwalker.met';

/** The met registry in localStorage, or in memory when storage is unavailable. */
export function localMet(): MetStore {
  let set = new Set<string>();
  try {
    const raw = JSON.parse(localStorage.getItem(MET_KEY) ?? '[]') as unknown;
    if (Array.isArray(raw)) set = new Set(raw.filter((x): x is string => typeof x === 'string'));
  } catch {
    /* no storage: remember for this session only */
  }
  return {
    has: (id) => set.has(id),
    add(id) {
      set.add(id);
      try {
        localStorage.setItem(MET_KEY, JSON.stringify([...set]));
      } catch {
        /* ignore */
      }
    },
  };
}

export function memoryMet(ids: string[] = []): MetStore {
  const set = new Set(ids);
  return { has: (id) => set.has(id), add: (id) => void set.add(id) };
}

/** The cards still unseen for a round, in the order to show them. */
export function unmetCards(met: MetStore, kind: BugKind, type: EncounterType, firstRound: boolean): LessonCard[] {
  const out: LessonCard[] = [];
  const card = ENEMY_CARDS[kind];
  if (firstRound && card && !met.has(card.id)) out.push(card);
  const enc = ENCOUNTER_CARDS[type];
  if (enc && !met.has(enc.id)) out.push(enc);
  return out;
}

export const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** What earns a critical under these rules, in a few words ("Par or better is a critical."). */
export function critRule(b: BattleRules): string {
  const clean = b.critClean ? ', with no undo or bell,' : '';
  if (b.critPar === 'best') return `Matching the best known line${clean} is a critical.`;
  if (b.critSlack > 0) return `Up to ${b.critSlack} keys over par${clean} is a critical.`;
  return `Par or better${clean} is a critical.`;
}

/**
 * The one-line tip on the very first round of a kind (game text: `keys` become keycaps). Its critical rule is
 * read from the mode, so it is right on Hard and Hardcore too. A round that opened with a lesson card needs no tip.
 */
export function howToFight(kind: 'reach' | 'edit', b: BattleRules): string {
  const what = kind === 'reach' ? 'Move onto the glowing cell before the bar runs out.' : 'Match the goal, and finish in Normal mode.';
  return `${what} ${critRule(b)}`;
}
