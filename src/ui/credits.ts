/**
 * The Credits card inside Options: who made the game and under what licence, where its source lives, and the three
 * fonts it ships with (each named in its own face) under the SIL Open Font License.
 */
import { bare, SOURCE_URL } from '../core/links';
import { esc } from '../core/util';
import { VERSION } from '../core/version';

export { SOURCE_URL };

interface Font {
  name: string;
  /** The CSS face to show the name in. */
  face: string;
  by: string;
  /** The year of the copyright line the font ships with ("Copyright 2012 The Press Start 2P Project Authors"). */
  year: number;
}

export const FONTS: readonly Font[] = [
  { name: 'Press Start 2P', face: 'var(--pixel)', by: 'CodeMan38', year: 2012 },
  { name: 'Pixelify Sans', face: 'var(--ui)', by: 'Stefie Justprince', year: 2021 },
  { name: 'JetBrains Mono', face: 'var(--mono)', by: 'JetBrains', year: 2020 },
];

const GAP = '<span class="gap"></span>';
const row = (k: string, v: string) => `<div class="c-row"><span class="c-k">${k}</span><span class="c-v">${v}</span></div>`;

/** The card. (Pixelify Sans draws no copyright sign, so the word is spelled out.) */
export function creditsHtml(): string {
  const fonts = FONTS.map(
    (f) => `<span class="cr-font" title="Copyright ${f.year} The ${esc(f.name)} Project Authors"><b style="font-family: ${f.face}">${esc(f.name)}</b> <span>by ${esc(f.by)}</span> <i class="dim">${f.year}</i></span>`,
  ).join('');
  return `<div class="sd-head">Credits</div>
    <div class="c-card cr-card">
      ${row('Game', `<b class="cr-name">Glyphwalker</b>${VERSION ? ` <span class="dim">${esc(VERSION)}</span>` : ''} by Toni Dezman<span class="cr-sub">Copyright 2026. MIT licence: play it, change it, share it.</span>`)}
      ${row('Source', `<span class="cr-url">${esc(bare(SOURCE_URL))}</span><span class="cr-sub">Bug reports, ideas and pull requests are welcome there.</span>`)}
      ${row('Fonts', `${fonts}<span class="cr-sub">Each copyright its Project Authors, under the SIL Open Font License 1.1. Served with the game by Fontsource.</span>`)}
      ${row('Sound', 'Every note and effect is synthesized live in your browser: no audio files at all.')}
    </div>
    <div class="t-foot"><kbd>o</kbd> open the source in a new tab ${GAP} <kbd>q</kbd> back</div>`;
}
