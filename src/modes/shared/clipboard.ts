/**
 * `y` yanks a share line (the Daily's, a Gauntlet run's) to the system clipboard: the game is keyboard only, so
 * selecting the text with a mouse is never the way. Resolves false when the browser keeps the clipboard shut.
 */
export async function yankText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* refused (an insecure page, a denied permission): try the older way */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

/** What the toast says after `y`. */
export const YANKED = 'Yanked to the clipboard.';
export const NOT_YANKED = 'The browser kept the clipboard shut. The line is on screen to copy by hand.';
