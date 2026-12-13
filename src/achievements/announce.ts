/**
 * Banners for newly earned achievements: the badge and its name, a few seconds at the top right, one after
 * another. The box lives on the UI layer itself, not in a scene, so a banner raised as a scene ends (a battle
 * won) stays up over the next one.
 */
import { audio } from '../audio';
import { el, esc } from '../core/util';
import { getSettings } from '../rules';
import { badgeHtml } from './badge';
import type { Achievement } from './index';

const SHOW_MS = 4200;
const STAGGER_MS = 600;

export function announceAchievements(host: HTMLElement, list: readonly Achievement[], max = 3): void {
  if (!list.length) return;
  let box = host.querySelector<HTMLElement>(':scope > .ach-toasts');
  if (!box) {
    box = el('div', 'ach-toasts');
    host.appendChild(box);
  }
  const shown = list.slice(0, max);
  const more = list.length - shown.length;
  const into = box;
  shown.forEach((a, i) => {
    setTimeout(() => {
      const extra = i === shown.length - 1 && more > 0 ? `<em>and ${more} more in your Profile</em>` : '';
      const t = el('div', `ach-toast t${a.tier}${getSettings().calm ? ' calm' : ''}`, `${badgeHtml(a, true)}<span class="tx"><small>Achievement earned</small><b>${esc(a.name)}</b>${extra}</span>`);
      into.appendChild(t);
      if (i === 0) audio.sfx('achievement');
      setTimeout(() => t.classList.add('out'), SHOW_MS);
      setTimeout(() => t.remove(), SHOW_MS + 500);
    }, i * STAGGER_MS);
  });
}
