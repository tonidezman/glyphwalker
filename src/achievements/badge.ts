/** Badges drawn with CSS (src/ui/styles/learn.css): a faceted medal in its tier's metal, the glyph on a keycap. */
import { esc } from '../core/util';
import type { Achievement } from './index';

export const TIER_NAMES = ['', 'Bronze', 'Silver', 'Gold', 'Rune'] as const;

export function badgeHtml(a: Pick<Achievement, 'glyph' | 'tier' | 'color'>, earned: boolean, big = false): string {
  const cls = ['ach-badge', `t${a.tier}`, earned ? 'on' : 'off', a.color ? 'own' : '', big ? 'big' : ''].filter(Boolean).join(' ');
  const style = a.color ? ` style="--own:${esc(a.color)}"` : '';
  const len = [...a.glyph].length;
  return `<span class="${cls}"${style}><kbd class="g${Math.min(len, 4)}">${esc(a.glyph)}</kbd></span>`;
}
