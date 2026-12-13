/**
 * Before the game starts: a phone or a tablet with no keyboard, or a window too small for the game, gets a friendly
 * full-screen card instead of a title it cannot use. It explains that Glyphwalker is played with a keyboard; a key
 * plays anyway (a small desktop window, a tablet with a keyboard), and a window made big enough lets the game start
 * by itself. A laptop or desktop never sees it: it has a fine pointer, and its window is far above the limits.
 */

/** The smallest window the game is laid out for (CSS pixels). ui-check's smallest is 1280 x 720. */
export const MIN_WIDTH = 720;
export const MIN_HEIGHT = 450;
/** "Play anyway" holds for the rest of the tab's session. */
const DISMISSED_KEY = 'glyphwalker.fit.anyway';

export interface Device {
  width: number;
  height: number;
  /** Some pointer is precise (a mouse, a trackpad): a computer, or a tablet with a trackpad. */
  finePointer: boolean;
  /** Some pointer is a finger. */
  coarsePointer: boolean;
}

export type FitIssue = 'touch' | 'small';

/** Why the game would be hard to play on `d`, or null (pure). Touch only: no precise pointer, only fingers. */
export function fitIssue(d: Device): FitIssue | null {
  if (!d.finePointer && d.coarsePointer) return 'touch';
  if (d.width < MIN_WIDTH || d.height < MIN_HEIGHT) return 'small';
  return null;
}

export function readDevice(win: Window = window): Device {
  // a browser that does not know a media feature answers false: it is then judged by its size alone
  const mq = (q: string) => {
    try {
      return !!win.matchMedia?.(q).matches;
    } catch {
      return false;
    }
  };
  return { width: win.innerWidth, height: win.innerHeight, finePointer: mq('(any-pointer: fine)'), coarsePointer: mq('(any-pointer: coarse)') };
}

/** The card's words for each issue. */
export function fitHtml(issue: FitIssue): string {
  const why =
    issue === 'touch'
      ? '<p>It is a game about Vim, the keyboard-driven text editor: every move is a keystroke, and there is nothing to tap.</p><p>Come back on a computer, or connect a keyboard to this device.</p>'
      : `<p>It is a game about Vim, the keyboard-driven text editor, and this window is too small for it.</p><p>Make the window bigger, or zoom out (<kbd>Ctrl</kbd> <kbd>-</kbd>, or <kbd>⌘</kbd> <kbd>-</kbd> on a Mac). The game starts by itself once it fits.</p>`;
  return `<div class="fit-card" role="dialog" aria-labelledby="fit-title">
      <div class="fit-logo" aria-hidden="true"><span class="l1">GLYPH</span><span class="l2">WALKER</span></div>
      <h1 id="fit-title">Glyphwalker is played with a keyboard</h1>
      ${why}
      <button type="button" class="fit-go"><kbd>⏎</kbd> Play anyway</button>
      <p class="fit-small">Made for a window of at least ${MIN_WIDTH} × ${MIN_HEIGHT}, a keyboard, and no mouse.</p>
    </div>`;
}

function dismissed(): boolean {
  try {
    return sessionStorage.getItem(DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Resolves once the game may start: at once where it fits, else when the player plays anyway (Enter, Space or p,
 * or the button) or the window grows big enough (a desktop window resized, a tablet turned and given a keyboard).
 */
export function whenPlayable(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined' || dismissed()) return Promise.resolve();
  let issue = fitIssue(readDevice());
  if (!issue) return Promise.resolve();
  return new Promise((done) => {
    const card = document.createElement('div');
    card.className = 'fit';
    card.innerHTML = fitHtml(issue!);
    document.body.appendChild(card);
    const finish = (anyway: boolean) => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onResize);
      if (anyway) {
        try {
          sessionStorage.setItem(DISMISSED_KEY, '1');
        } catch {
          /* it asks again next time */
        }
      }
      card.remove();
      done();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return; // the zoom keys are the browser's
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'p' || e.key === 'P') {
        // the key only dismisses the card: the game, which starts up during this very event, never sees it
        e.preventDefault();
        e.stopPropagation();
        finish(true);
      }
    };
    const onResize = () => {
      const now = fitIssue(readDevice());
      if (!now) return finish(false);
      if (now !== issue) {
        issue = now;
        card.innerHTML = fitHtml(now);
        bindButton();
      }
    };
    const bindButton = () => card.querySelector('.fit-go')?.addEventListener('click', () => finish(true));
    bindButton();
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onResize);
  });
}
