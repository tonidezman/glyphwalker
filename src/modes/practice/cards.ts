/** Practice's cards around a run: the placement's briefing and the summary every run ends with. */
import { esc } from '../../core/util';
import { PLACEMENT_SECONDS } from '../../learn/placement';
import { skillById } from '../../learn/skills';
import type { Summary } from './runs';
import { stageTag } from './tree';

const GAP = '<span class="gap"></span>';

export function placementIntroHtml(): string {
  return `
    <div class="card pr-summary pr-intro">
      <div class="card-label">Placement</div>
      <h2>Expert placement</h2>
      <p>Already know Vim? About ${Math.round(PLACEMENT_SECONDS / 60)} minutes of challenges climb the belts from White to Black.
        Each belt gets up to three, from different families: pass two and the belt is placed. Two belts missed in a row end the trial.</p>
      <p>A challenge passes when you solve it without help, within par, inside the time shown above it. <kbd>:skip</kbd> gives one up.</p>
      <p class="dim">Placed skills count as practised, so reviews start from there. Nothing is ever lowered.</p>
      <div class="card-foot"><kbd>⏎</kbd> begin ${GAP} <kbd>q</kbd> back</div>
    </div>`;
}

/** Net stage changes over a run, first stage to last, for each skill that moved. */
export function netChanges(changes: readonly { id: string; from: number; to: number }[]): [string, { from: number; to: number }][] {
  const net = new Map<string, { from: number; to: number }>();
  for (const ch of changes) net.set(ch.id, { from: net.get(ch.id)?.from ?? ch.from, to: ch.to });
  return [...net].filter(([, v]) => v.from !== v.to);
}

export function summaryHtml(s: Summary, changes: readonly { id: string; from: number; to: number }[]): string {
  const moved = netChanges(changes);
  const shown = moved.slice(0, 8);
  const more = moved.length - shown.length;
  const list = moved.length
    ? `<ul class="pr-moved">${shown.map(([id, v]) => `<li><span class="nm">${esc(skillById(id)!.name)}</span>${stageTag(v.from)} → ${stageTag(v.to)}</li>`).join('')}${more > 0 ? `<li class="dim">and ${more} more</li>` : ''}</ul>`
    : '<p class="dim">No stage changed this time. Stages rise with clean solves spread over time.</p>';
  return `
    <div class="card pr-summary">
      <div class="card-label">${esc(s.label)}</div>
      <h2>${s.title}</h2>
      <div class="r-stats">${s.stats.map(([v, l]) => `<div><b>${v}</b><span>${esc(l)}</span></div>`).join('')}</div>
      ${s.body}
      ${list}
      <div class="card-foot"><kbd>⏎</kbd> skills ${GAP} <kbd>r</kbd> ${esc(s.again)} ${GAP} <kbd>q</kbd> back</div>
    </div>`;
}
