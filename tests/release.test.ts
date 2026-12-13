/**
 * What a first visit from GitHub depends on: the page's own metadata (a link preview, a theme colour, a message
 * when JavaScript is off), the version the Credits name, and the Credits themselves.
 */
import { describe, expect, it } from 'vitest';
import html from '../index.html?raw';
import pkgText from '../package.json?raw';
import main from '../src/main.ts?raw';
import { VERSION } from '../src/core/version';
import { creditsHtml, FONTS } from '../src/ui/credits';

const pkg = JSON.parse(pkgText) as { version: string };
const meta = (attr: 'name' | 'property', key: string) => new RegExp(`<meta\\s+${attr}="${key.replace(/[.:]/g, '\\$&')}"\\s+content="([^"]+)"`).exec(html.replace(/\n\s+/g, ' '))?.[1];

describe('the page', () => {
  it('has a title, a description and a canonical address', () => {
    expect(/<title>([^<]+)<\/title>/.exec(html)?.[1]).toMatch(/^Glyphwalker/);
    expect(meta('name', 'description')).toMatch(/Vim/);
    expect(html).toContain('<link rel="canonical" href="https://tonidezman.github.io/glyphwalker/" />');
    expect(meta('name', 'theme-color')).toBe('#0d0e1a');
  });

  it('previews as a large card with the social image, on any site that reads Open Graph or Twitter tags', () => {
    const image = 'https://tonidezman.github.io/glyphwalker/og-image.png';
    expect(meta('property', 'og:image')).toBe(image);
    expect(meta('property', 'og:image:width')).toBe('1280');
    expect(meta('property', 'og:image:height')).toBe('640');
    expect(meta('property', 'og:url')).toBe('https://tonidezman.github.io/glyphwalker/');
    for (const k of ['og:title', 'og:description', 'og:image:alt', 'og:site_name', 'og:type']) expect(meta('property', k), k).toBeTruthy();
    expect(meta('name', 'twitter:card')).toBe('summary_large_image');
    expect(meta('name', 'twitter:image')).toBe(image);
    for (const k of ['twitter:title', 'twitter:description', 'twitter:image:alt']) expect(meta('name', k), k).toBeTruthy();
  });

  it('says what to do when JavaScript is off, on the game\'s dark ground', () => {
    expect(html).toMatch(/<noscript>[\s\S]*needs JavaScript[\s\S]*<\/noscript>/);
    expect(html).toMatch(/html,\s*body\s*{\s*background: #0d0e1a;/);
  });

  it('keeps the three layers the game draws into, and its entry script', () => {
    for (const id of ['<canvas id="game">', '<div id="ui">', '<canvas id="fx">', 'src="/src/main.ts"']) expect(html).toContain(id);
  });
});

describe('the Credits', () => {
  it('name the version being played, read from package.json', () => {
    expect(VERSION).toBe(pkg.version);
    expect(creditsHtml()).toContain(`<span class="dim">${pkg.version}</span>`);
  });

  it('list every font the game loads, each in its own face', () => {
    for (const f of FONTS) {
      expect(main).toContain(`@fontsource/${f.name.toLowerCase().replace(/ /g, '-')}`);
      expect(creditsHtml()).toContain(`style="font-family: ${f.face}">${f.name}</b>`);
    }
  });
});
