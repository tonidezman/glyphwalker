/** Shell preferences kept outside the save: they survive starting a new adventure. */
import { DIFFICULTIES, getDifficulty, setDifficulty, type Difficulty } from './index';

const FREE_PLAY_KEY = 'glyphwalker.freeplay';
/** Set once the player picks a free-play mode in Options: from then on it never follows an adventure. */
const FREE_PLAY_CHOSEN_KEY = 'glyphwalker.freeplay.chosen';
const HOW_TO_KEY = 'glyphwalker.howto';

function read(key: string): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* playing without persistence is fine */
  }
}

function storedFreePlay(): Difficulty | null {
  const v = read(FREE_PLAY_KEY);
  return v !== null && (DIFFICULTIES as readonly string[]).includes(v) ? (v as Difficulty) : null;
}

/**
 * The mode of the Arena and the Golf Dojo. An adventure keeps its own mode and puts it in effect
 * while it runs, so this one is stored apart. Until it is chosen it is the mode last in effect.
 */
export function freePlayDifficulty(): Difficulty {
  return storedFreePlay() ?? getDifficulty();
}

export function setFreePlayDifficulty(d: Difficulty) {
  write(FREE_PLAY_KEY, d);
  write(FREE_PLAY_CHOSEN_KEY, '1');
  setDifficulty(d);
}

/**
 * A new adventure starts in mode `d`. Until the player has picked a free-play mode in Options, free play (the
 * Arena, the Dojo, the Daily, Practice, the Gauntlet) follows it, so a learner on Easy is not met by Medium
 * katas. A mode picked in Options is kept.
 */
export function adoptFreePlay(d: Difficulty) {
  if (read(FREE_PLAY_CHOSEN_KEY) === '1') return;
  write(FREE_PLAY_KEY, d);
}

/** The title screen is free play: put its mode back in effect (and pin it, so it stops following adventures). */
export function enterFreePlay(): Difficulty {
  const d = freePlayDifficulty();
  if (storedFreePlay() === null) write(FREE_PLAY_KEY, d);
  setDifficulty(d);
  return d;
}

/** The one-screen "how to play" card is shown once. */
export function howToSeen(): boolean {
  return read(HOW_TO_KEY) === '1';
}

export function markHowToSeen() {
  write(HOW_TO_KEY, '1');
}
