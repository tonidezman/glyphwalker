/** Puts the accessibility settings on the page, where every stylesheet can see them. */
import { getSettings, setSettings, type Settings } from './index';

export const TEXT_SCALES: readonly Settings['textScale'][] = [100, 125, 150];

/**
 * `--text-scale` multiplies the interface unit `--u` (see ui/styles/shell.css), `data-text-scale` lets a
 * stylesheet re-flow at large sizes, the `calm` class lets one drop shake, flashes and blinking, and
 * `data-palette` switches the colours (ui/styles/palette.css).
 */
export function applySettings(root: HTMLElement | null = typeof document !== 'undefined' ? document.documentElement : null) {
  if (!root) return;
  const s = getSettings();
  root.style.setProperty('--text-scale', String(s.textScale / 100));
  root.dataset.textScale = String(s.textScale);
  root.dataset.palette = s.palette;
  root.classList.toggle('calm', s.calm);
}

export function changeSettings(patch: Partial<Settings>) {
  setSettings(patch);
  applySettings();
}
