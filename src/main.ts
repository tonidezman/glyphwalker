import '@fontsource/press-start-2p/400.css';
import '@fontsource/pixelify-sans/400.css';
import '@fontsource/pixelify-sans/600.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/700.css';
import './style.css';
import './ui/styles/shell.css';
import './ui/styles/battle.css';
import './ui/styles/world.css';
import './ui/styles/golf.css';
import './ui/styles/learn.css';
import './ui/styles/modes.css';
// the colour-blind palette overrides every sheet above, so it loads last
import './ui/styles/palette.css';
import { App } from './app';
import { applySettings } from './rules/display';
import { whenPlayable } from './ui/fit';
import { preloadTitle } from './ui/title';

/**
 * The longest the first frame waits, once the fonts are in, for the rest of what the title shows (the hamlet
 * behind it, the modes' rows): on a slow connection the title comes up without them and they join it later.
 */
const TITLE_WAIT_MS = 300;

// before the fonts load, so the first frame already has the player's text size, motion and colours
applySettings();

async function boot() {
  // only the title is in this first download: the rest of what it draws is fetched alongside the fonts
  const extras = preloadTitle();
  // Canvas text needs the pixel font ready before the first frame draws glyph stones.
  try {
    await Promise.all([
      document.fonts.load('8px "Press Start 2P"'),
      document.fonts.load('16px "Pixelify Sans"'),
      document.fonts.load('16px "JetBrains Mono"'),
    ]);
  } catch {
    /* fall back to system fonts */
  }
  // a phone, a tablet without a keyboard or a very small window first hears how the game is played (src/ui/fit.ts)
  await whenPlayable();
  await Promise.race([extras, new Promise((ok) => setTimeout(ok, TITLE_WAIT_MS))]);
  const app = new App();
  app.title();
  // handy for debugging from the console
  (window as unknown as { app: App }).app = app;
}

void boot();
