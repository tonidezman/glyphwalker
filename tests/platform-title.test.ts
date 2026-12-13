/**
 * The title opens a mode whose code and content load first (the Daily Kata and the Gauntlet fetch their pools):
 * the row says it is loading, the menu waits for it, Esc gives up waiting, a failure says so on screen, and a
 * late load never pulls the player out of whatever they chose next.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { App } from '../src/app';
import type { Scene } from '../src/core/game';
import { installDom, press } from './platform-dom';

const sounds = vi.hoisted(() => [] as string[]);
vi.mock('../src/audio', () => ({
  audio: { unlock() {}, sfx: (n: string) => void sounds.push(n), music() {}, duck() {}, getMusicVolume: () => 0.7, getSfxVolume: () => 0.8, setMusicVolume() {}, setSfxVolume() {} },
}));
// the modes under test register below; the real ones stay out of the menu
vi.mock('../src/modes', () => ({ loadModes: () => Promise.resolve() }));
vi.mock('../src/gfx/sprites', () => ({ sprite: () => ({}), spriteUrl: () => '' }));
// the adventure's world, as far as the App needs one
vi.mock('../src/world/scene', () => ({
  WorldScene: class {
    update() {}
    render() {}
    key() {}
  },
}));
vi.mock('../src/world/view', () => ({
  WorldView: class {
    map = { w: 10, h: 10, ents: [] };
    resize() {}
    update() {}
    follow() {}
    draw() {}
  },
}));

class Rec implements Scene {
  keys: string[] = [];
  entered = 0;
  enter() {
    this.entered++;
  }
  update() {}
  render() {}
  key(tok: string) {
    this.keys.push(tok);
  }
}

/** A promise settled from outside. */
function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((ok, no) => {
    resolve = ok;
    reject = no;
  });
  return { promise, resolve, reject };
}

let mods: {
  Game: typeof import('../src/core/game').Game;
  TitleScene: typeof import('../src/ui/title').TitleScene;
  registry: typeof import('../src/modes/registry');
};

beforeEach(async () => {
  installDom();
  vi.useFakeTimers();
  vi.resetModules();
  sounds.length = 0;
  mods = {
    Game: (await import('../src/core/game')).Game,
    TitleScene: (await import('../src/ui/title')).TitleScene,
    registry: await import('../src/modes/registry'),
  };
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/**
 * The title on a fresh profile, with a Daily whose pool arrives when the test says and a Practice that opens at
 * once. Rows: New Adventure, Battle Arena, Golf Dojo, Daily Kata, Practice, Options.
 */
async function titleWithModes(daily: () => Promise<Scene>) {
  const practice = new Rec();
  mods.registry.registerMode({ id: 'daily', label: 'Daily Kata', order: 40, note: () => '#1', open: daily, via: 'iris' });
  mods.registry.registerMode({ id: 'practice', label: 'Practice', order: 45, note: () => 'tree', open: async () => practice });
  const game = new mods.Game();
  const app = { game, noteAchievements: () => Promise.resolve(), adventure() {}, arena() {}, golf() {}, title() {}, restart() {} } as unknown as App;
  const title = new mods.TitleScene(app);
  // every drawing of the title, in order (the fake page keeps HTML as text)
  const drawn: string[] = [];
  const root = (title as unknown as { root: object }).root;
  Object.defineProperty(root, 'innerHTML', { get: () => drawn.at(-1) ?? '', set: (html: string) => void drawn.push(html) });
  game.go(title, 'none');
  await vi.advanceTimersByTimeAsync(100);
  const menu = () => (title as unknown as { menuHtml(): string }).menuHtml();
  return { game, title, practice, menu, drawn };
}

/** Press keys one by one, letting the game run a little after each. */
async function keys(...ks: string[]) {
  for (const k of ks) {
    press(k);
    await vi.advanceTimersByTimeAsync(60);
  }
}

describe('opening a mode that loads first', () => {
  it('a late Daily pool no longer pulls the player out of Practice', async () => {
    const pool = deferred<Scene>();
    const { game, title, practice, menu } = await titleWithModes(() => pool.promise);
    await keys('j', 'j', 'j', 'Enter'); // Daily Kata
    expect(game.scene).toBe(title);
    expect(menu()).toContain('Loading…');
    expect(menu()).toContain('Esc');
    // nothing seems to happen, so the player gives up and picks Practice
    await keys('Escape', 'j', 'Enter');
    await vi.advanceTimersByTimeAsync(1500);
    expect(game.scene).toBe(practice);
    // seconds later the Daily's pool arrives: the player stays where they are
    pool.resolve(new Rec());
    await vi.advanceTimersByTimeAsync(3000);
    expect(game.scene).toBe(practice);
  });

  it('while it loads, the menu waits: other choices are ignored, and the mode opens once it is in', async () => {
    const pool = deferred<Scene>();
    const daily = new Rec();
    const { game, title, practice } = await titleWithModes(() => pool.promise);
    await keys('j', 'j', 'j', 'Enter');
    await keys('j', 'Enter', 'k', 'l', ' ');
    await vi.advanceTimersByTimeAsync(1500);
    expect(game.scene).toBe(title);
    expect(practice.entered).toBe(0);
    pool.resolve(daily);
    await vi.advanceTimersByTimeAsync(1500);
    expect(game.scene).toBe(daily);
    expect(daily.entered).toBe(1);
  });

  it('a load that fails says so on screen (not only with a sound), and the menu works again', async () => {
    const { game, practice, menu } = await titleWithModes(() => Promise.reject(new Error('offline')));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await keys('j', 'j', 'j', 'Enter');
    expect(menu()).toContain('Daily Kata could not load');
    expect(menu()).not.toContain('Loading…');
    await keys('j', 'Enter');
    await vi.advanceTimersByTimeAsync(1500);
    expect(game.scene).toBe(practice);
    vi.mocked(console.error).mockRestore();
  });

  it('a scene that arrives after the title has gone is dropped', async () => {
    const pool = deferred<Scene>();
    const { game, title } = await titleWithModes(() => pool.promise);
    await keys('j', 'j', 'j', 'Enter');
    const elsewhere = new Rec();
    game.go(elsewhere, 'none'); // the title is left some other way (a card's Enter, say)
    pool.resolve(new Rec());
    await vi.advanceTimersByTimeAsync(2000);
    expect(game.scene).toBe(elsewhere);
    expect(title).toBeTruthy();
  });
});

describe('the New Adventure setup', () => {
  it('the Ready? card says how the difficulty plays, apart from how well you know Vim, and lists the grimoire pages', async () => {
    const { drawn } = await titleWithModes(async () => new Rec());
    // New Adventure → Easy → "Vim is my home" → Ready?
    await keys('Enter', 'h', 'Enter', 'j', 'j', 'Enter');
    const card = drawn.at(-1)!;
    expect(card).toContain('Ready?');
    expect(card).toContain('No pressure. Learn at your own pace.');
    expect(card).toContain('Vim is my home');
    // the kit holds rune pages (Word Boots) as well as scrolls: the grimoire calls them all pages
    expect(card).toMatch(/<span class="c-k">Pages<\/span><span class="c-v">[^<]*Word Boots/);
    expect(card).not.toContain('Scrolls');
  });

  it('the Options help calls the adventure\'s setting its difficulty, and says what Fast key repeat hurries', async () => {
    const { title } = await titleWithModes(async () => new Rec());
    const help = (title as unknown as { optRows: { label: string; help: string }[] }).optRows;
    expect(help.find((r) => r.label === 'Difficulty')!.help).toContain('An adventure keeps the difficulty it was started on.');
    expect(help.find((r) => r.label === 'Key repeat')!.help).toMatch(/On Fast, a held h j k l walks almost at once\./);
  });
});

describe('an adventure begun from the title', () => {
  it('opens a world where a held h j k l walks at the Key repeat pace (Scene.walks)', async () => {
    const { App } = await import('../src/app');
    const app = new App();
    app.adventure(true, 'medium', 'new');
    await vi.advanceTimersByTimeAsync(2000);
    expect(app.game.scene?.constructor.name).toBe('WorldScene');
    expect(app.game.scene?.walks).toBe(true);
  });
});

describe('the title logo', () => {
  it('drops in once, not on every keystroke', async () => {
    const { drawn } = await titleWithModes(() => new Promise(() => {}));
    const before = drawn.length;
    await keys('j', 'k', 'j');
    const entrances = drawn.filter((html) => html.includes('class="logo enter"'));
    expect(entrances).toHaveLength(1);
    expect(drawn[0]).toContain('class="logo enter"');
    // (the fake page can't find the menu it drew, so it draws the lockup again each time: never with its entrance)
    expect(drawn.length).toBeGreaterThan(before);
    for (const html of drawn.slice(1)) expect(html).not.toContain('logo enter');
  });
});

describe('a tab whose adventure went on in another tab', () => {
  it('stops with a card that says so, refuses to save over the newer adventure, and Enter returns to the title', async () => {
    const { App, STALE_TEXT } = await import('../src/app');
    const save = await import('../src/core/save');
    const app = new App();
    await vi.advanceTimersByTimeAsync(100);
    save.writeSave(save.newSave('medium'));
    // this tab is playing the adventure (as after Continue)
    const mine = save.loadSave()!;
    (app as unknown as { live: unknown }).live = mine;
    await vi.advanceTimersByTimeAsync(1000);
    // the other tab saves its progress; the browser tells this one
    const theirs = save.loadSave()!;
    theirs.runes.push('w');
    save.writeSave(theirs);
    (window as unknown as { dispatch(t: string, e: object): void }).dispatch('storage', { key: save.SAVE_KEY });
    const card = () => (document.getElementById('ui') as unknown as { querySelector(s: string): { innerHTML: string } | null }).querySelector('.g-halt');
    expect(card()?.innerHTML).toContain(STALE_TEXT.slice(0, 40));
    // whatever this tab still tries to write is refused
    expect(save.writeSave(mine)).toBe(false);
    expect(save.loadSave()!.runes).toEqual(['w']);
    press('Enter');
    await vi.advanceTimersByTimeAsync(1500);
    expect(card()).toBeNull();
    expect(app.game.scene).toBeInstanceOf(mods.TitleScene);
  });
});

describe('Options: Save data and Credits', () => {
  /** What Options shows under the logo now (the fake page keeps no drawn menu to look in). */
  const body = (title: unknown) => (title as { optionsBody(): string }).optionsBody();

  it('are rows of their own at the foot of Options, opened with Enter and left with q', async () => {
    const { title } = await titleWithModes(async () => new Rec());
    await keys('k', 'Enter'); // Options, the menu's last row
    expect(body(title)).toContain('Save data');
    expect(body(title)).toContain('Credits');
    const rows = (title as unknown as { optRows: { label: string }[] }).optRows.map((r) => r.label);
    expect(rows.slice(-2)).toEqual(['Save data', 'Credits']);
    // k wraps from Difficulty to Credits, then up to Save data
    await keys('k', 'k');
    expect(body(title)).toMatch(/<kbd>⏎<\/kbd> open/);
    await keys('Enter');
    expect(body(title)).toContain('Export save');
    expect(body(title)).toContain('Import save');
    expect(body(title)).toContain('Erase all data');
    await keys('q');
    expect(body(title)).toContain('Difficulty');
    // h and l slide values; on these rows they change nothing, and a held l opens nothing
    await keys('h');
    expect(body(title)).toContain('Difficulty');
    title.key('l', true);
    expect(body(title)).toContain('Difficulty');
  });

  it('the Credits name the fonts with their licence, the game\'s MIT licence and its source, and o opens the source', async () => {
    const { title } = await titleWithModes(async () => new Rec());
    const open = vi.fn();
    (window as unknown as { open: typeof open }).open = open;
    await keys('k', 'Enter', 'k', 'Enter');
    const html = body(title);
    for (const font of ['Press Start 2P', 'Pixelify Sans', 'JetBrains Mono']) expect(html).toContain(font);
    expect(html).toContain('SIL Open Font License 1.1');
    expect(html).toContain('MIT licence');
    expect(html).toContain('github.com/tonidezman/glyphwalker');
    await keys('o');
    expect(open).toHaveBeenCalledWith('https://github.com/tonidezman/glyphwalker', '_blank', 'noopener');
    await keys('Escape');
    expect(body(title)).toContain('Difficulty');
  });
});
