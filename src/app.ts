import type { BattleConfig } from './battle/scene';
import { Game, type Scene } from './core/game';
import { guardTabClose } from './core/leave';
import { clearSave, loadSave, newSave, watchSave, whenStale, writeSave, type SaveData } from './core/save';
import type { GolfConfig } from './golf/scene';
import { rules, setDifficulty, type Difficulty } from './rules';
import { adoptFreePlay } from './rules/prefs';
import type { Familiarity } from './rules/start';
import { TitleScene } from './ui/title';

type At = { x: number; y: number };

/** The card a tab shows once another tab has saved the adventure it is playing. */
export const STALE_TEXT = 'This adventure went on in another tab, so this tab has stopped saving it. Press Enter to return to the title; Continue picks up the latest save.';

/** The longest a New Adventure waits for the achievements check that banks the old save's tallies. */
const CHECK_WAIT_MS = 4000;

/**
 * Top-level navigation between the game's modes. Only the title is part of the first download: every other
 * scene is a chunk of its own, fetched on first use. The methods below still switch at once as far as callers
 * can tell (the transition starts, the game is busy), and the screen stays covered until the scene is there.
 */
export class App {
  readonly game = new Game();
  /** The adventure this tab is playing (from Continue or New Adventure until the title), if any. */
  private live: SaveData | null = null;
  /** The latest achievements check (they run one after another, and never reject). */
  private checked: Promise<void> = Promise.resolve();

  constructor() {
    // the crash card's Enter
    this.game.fallback = () => this.title();
    // another tab saved this adventure: this tab's copy is out of date and may no longer be written
    const stale = () => {
      if (this.live) this.game.halt(STALE_TEXT, () => this.title());
    };
    whenStale(stale);
    watchSave(() => this.live, stale);
    // where Ctrl-W closes tabs, a Vim reflex must not end the session: during play, closing the tab asks first
    guardTabClose(() => this.playing);
  }

  /** The game is being played: a scene other than the title is up, and no card has stopped it. */
  get playing(): boolean {
    const s = this.game.scene;
    return s !== null && !(s instanceof TitleScene) && !this.game.halting;
  }

  title() {
    this.live = null;
    this.game.go(new TitleScene(this), 'fade');
  }

  /**
   * Start the whole game again from what storage holds now: after a save is imported, or everything is erased, a
   * fresh page is the one way to be sure no copy still held in memory is written back over it.
   */
  restart() {
    this.live = null;
    location.reload();
  }

  /**
   * Start a new adventure (in the given mode, with the runes and scrolls the player's Vim familiarity earns)
   * or continue the saved one (in the mode it was started in).
   */
  adventure(fresh: boolean, difficulty?: Difficulty, familiarity?: Familiarity) {
    // a new adventure wipes the save: the check that banks its lifetime tallies goes first
    const ready = fresh ? Promise.race([this.checked, new Promise<void>((ok) => setTimeout(ok, CHECK_WAIT_MS))]) : Promise.resolve();
    const scene = ready.then(async () => {
      let save: SaveData | null = fresh ? null : loadSave();
      if (!save) {
        clearSave();
        save = newSave(difficulty, { familiarity });
        writeSave(save);
        adoptFreePlay(save.difficulty);
      }
      setDifficulty(save.difficulty);
      const { WorldScene } = await import('./world/scene');
      this.live = save;
      const world: Scene = new WorldScene(this, save);
      // a held h j k l walks the hero at the Key repeat pace; every other held key waits half a second (Scene.walks)
      world.walks = true;
      return world;
    });
    this.game.go(scene, 'iris');
  }

  battle(cfg: BattleConfig, at?: At) {
    // every fight (the adventure's, the Arena's, the Gauntlet's) ends with a look for new achievements, after the
    // caller has stored what the fight changed; the banners come once the next scene has faded in (and after a
    // seal's crack in the world)
    const onEnd: BattleConfig['onEnd'] = (r) => {
      cfg.onEnd(r);
      void this.noteAchievements(1700);
    };
    this.game.go(
      import('./battle/scene').then(({ BattleScene }) => new BattleScene(this, { ...cfg, onEnd })),
      'shatter',
      at,
    );
  }

  /**
   * Store and announce whatever has been earned since the last check (see src/achievements). Call it once the
   * stores hold the result: after a battle, a golf hole, a Daily kata or a Gauntlet run. The achievements code is
   * fetched on first use; the returned promise settles once the check has run (it never rejects).
   */
  noteAchievements(delayMs = 0): Promise<void> {
    const run = this.checked.then(async () => {
      const { announceAchievements, checkAchievements } = await import('./achievements');
      const earned = checkAchievements();
      if (!earned.length) return;
      if (delayMs > 0) setTimeout(() => announceAchievements(this.game.ui, earned), delayMs);
      else announceAchievements(this.game.ui, earned);
    });
    this.checked = run.catch((err: unknown) => console.error('[glyphwalker] the achievements check failed', err));
    return this.checked;
  }

  /** An endless Arena run in the mode in effect (the title puts free play's mode in effect). */
  arena() {
    const hp = rules().arena.hearts * 2;
    this.battle({
      kind: 'slime',
      warden: false,
      theme: 'meadow',
      hp,
      maxHp: hp,
      arena: true,
      onEnd: () => this.title(),
    });
  }

  golf(cfg: GolfConfig, at?: At) {
    this.game.go(
      import('./golf/scene').then(({ GolfScene }) => new GolfScene(this, cfg)),
      'iris',
      at,
    );
  }

  ending(save: SaveData) {
    this.game.go(
      import('./ui/ending').then(({ EndingScene }): Scene => new EndingScene(this, save)),
      'fade',
    );
  }
}
