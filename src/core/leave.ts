/**
 * On Windows, Linux and ChromeOS the browser closes the tab on Ctrl-W before the page ever sees the key, and Vim
 * hands reach for Ctrl-W all the time (Insert mode's erase-a-word, which Practice drills; Ctrl-W Ctrl-W out of habit).
 * So while the game is being played, closing the tab asks first ("Leave site?"), and a Vim reflex does not end the
 * session. A Mac closes tabs with Cmd-W, which the game leaves to the browser: there nothing is asked. Progress is
 * saved either way; this only spares the player a lost tab and a lost fight.
 */

/** Does this platform's browser close a tab on Ctrl-W? (Apple's close tabs on Cmd-W.) */
export function closesTabOnCtrlW(platform: string): boolean {
  return !/mac|iphone|ipad|ipod/i.test(platform);
}

function platformName(): string {
  if (typeof navigator === 'undefined') return '';
  const n = navigator as Navigator & { userAgentData?: { platform?: string } };
  return n.userAgentData?.platform || n.platform || n.userAgent || '';
}

/**
 * While `playing()` holds, closing or reloading the tab asks first. Returns a function that stops guarding.
 * Nothing is installed where Ctrl-W does not close tabs.
 */
export function guardTabClose(playing: () => boolean, win: Pick<Window, 'addEventListener' | 'removeEventListener'> = window, platform = platformName()): () => void {
  if (!closesTabOnCtrlW(platform)) return () => {};
  const ask = (e: BeforeUnloadEvent) => {
    if (!playing()) return;
    e.preventDefault();
    // the older way, which some browsers still need before they ask
    e.returnValue = '';
  };
  win.addEventListener('beforeunload', ask);
  return () => win.removeEventListener('beforeunload', ask);
}
