/**
 * The New Adventure setup as plain state, so it can be tested without a page:
 * (erase the old save?) → difficulty → how well do you know Vim → confirm → (how to play, once) → start.
 * The title screen draws it and acts on the events `key` returns.
 */
import { DIFFICULTIES, type Difficulty } from './index';
import { FAMILIARITIES, type Familiarity } from './start';

export type SetupStep = 'overwrite' | 'difficulty' | 'familiarity' | 'confirm' | 'howto';

/** `move` changed the choice, `next`/`back` changed the step, `cancel` returns to the title menu, `start` begins. */
export type SetupEvent = 'none' | 'move' | 'next' | 'back' | 'cancel' | 'start';

/** A one-line warning shown under a mode's card while it is chosen. */
export const DIFFICULTY_WARNING: Partial<Record<Difficulty, string>> = {
  hardcore: 'Unforgiving: every slip costs hearts, and a fall rewinds the whole region.',
};

const OK = ['<CR>', ' '];
const BACK = ['<Esc>', '<C-[>', '<C-c>', 'q'];
const UP = ['k', '<Up>'];
const DOWN = ['j', '<Down>'];
const LEFT = ['h', '<Left>'];
const RIGHT = ['l', '<Right>'];

export class NewGameSetup {
  step: SetupStep;
  difficulty: Difficulty = 'medium';
  familiarity: Familiarity = 'new';
  private readonly howTo: boolean;

  constructor(opts: { hasSave: boolean; showHowTo: boolean }) {
    this.step = opts.hasSave ? 'overwrite' : 'difficulty';
    this.howTo = opts.showHowTo;
  }

  /** 1-based position among the steps, for a "2 / 3" header (0 outside them): the how-to card is the fourth when it follows. */
  get stepNumber(): number {
    return ['difficulty', 'familiarity', 'confirm', 'howto'].indexOf(this.step) + 1;
  }

  /** How many steps the header counts: the three choosing steps, and the how-to card when it will follow them. */
  get stepCount(): number {
    return this.howTo ? 4 : 3;
  }

  /** Enter on this step begins the adventure (the confirm card only when no how-to card follows it). */
  get begins(): boolean {
    return this.step === 'howto' || (this.step === 'confirm' && !this.howTo);
  }

  key(tok: string): SetupEvent {
    switch (this.step) {
      case 'overwrite':
        if (tok === 'y' || tok === 'Y') return this.go('difficulty', 'next');
        return tok === 'n' || tok === 'N' || BACK.includes(tok) ? 'cancel' : 'none';
      case 'difficulty': {
        // the cards sit in a row: h/l move along it (j/k too), 0 and $ jump to its ends
        if (BACK.includes(tok)) return 'cancel';
        if (OK.includes(tok)) return this.go('familiarity', 'next');
        const i = DIFFICULTIES.indexOf(this.difficulty);
        const to =
          tok === '0' || tok === '^' ? 0
          : tok === '$' ? DIFFICULTIES.length - 1
          : [...LEFT, ...UP].includes(tok) ? i - 1
          : [...RIGHT, ...DOWN].includes(tok) ? i + 1
          : i;
        return this.choose(DIFFICULTIES, i, to, (d) => (this.difficulty = d));
      }
      case 'familiarity': {
        // a list: j/k move, l opens the choice and h steps back, as on the title menu
        if (BACK.includes(tok) || LEFT.includes(tok)) return this.go('difficulty', 'back');
        if (OK.includes(tok) || RIGHT.includes(tok)) return this.go('confirm', 'next');
        const i = FAMILIARITIES.indexOf(this.familiarity);
        const to = UP.includes(tok) ? i - 1 : DOWN.includes(tok) ? i + 1 : i;
        return this.choose(FAMILIARITIES, i, to, (f) => (this.familiarity = f));
      }
      case 'confirm':
        if (BACK.includes(tok) || LEFT.includes(tok)) return this.go('familiarity', 'back');
        if (OK.includes(tok) || RIGHT.includes(tok)) return this.howTo ? this.go('howto', 'next') : 'start';
        return 'none';
      case 'howto':
        if (BACK.includes(tok) || LEFT.includes(tok)) return this.go('confirm', 'back');
        return OK.includes(tok) || RIGHT.includes(tok) ? 'start' : 'none';
    }
  }

  private go(step: SetupStep, ev: SetupEvent): SetupEvent {
    this.step = step;
    return ev;
  }

  /** Moves stop at the ends, like a cursor at the edge of a line. */
  private choose<T>(list: readonly T[], from: number, to: number, set: (v: T) => void): SetupEvent {
    const i = Math.max(0, Math.min(list.length - 1, to));
    if (i === from) return 'none';
    set(list[i]);
    return 'move';
  }
}
