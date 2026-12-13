/** The skill tree: belts down the left, the chosen belt's skills on the right, the chosen skill below. */
import { esc } from '../../core/util';
import { coverOf, type CoverSource } from '../../learn/coverage';
import { KATA_STAGE, secondsText, type KataBook } from '../../learn/kata';
import { minuteOf, type Entry, type Ledger } from '../../learn/ledger';
import { BELTS, skillById, SKILLS, STAGES, type Skill } from '../../learn/skills';
import { undertextRegionOf } from '../../learn/undertext';
import { keyLabel, parseKeys } from '../../vim';

export interface TreeState {
  /** Index into SKILLS. */
  sel: number;
  ledger: Ledger;
  now: number;
  due: ReadonlySet<string>;
  /** Skills with drills. */
  drillable: (id: string) => boolean;
  note: string;
  /** Speed kata bests, for skills that can run one. */
  katas?: KataBook;
}

const COVER_NAMES: Record<CoverSource, string> = { battle: 'battles', golf: 'golf holes', forge: 'Forge faults', drill: 'drill recipes' };

/** Where a skill comes up: "battles 12 · golf holes 3 · drill recipes 5". */
export function coverHtml(id: string): string {
  const c = coverOf(id);
  const parts = (Object.keys(COVER_NAMES) as CoverSource[]).filter((s) => c[s] > 0).map((s) => `${COVER_NAMES[s]} <b>${c[s]}</b>`);
  return parts.length ? `<span class="dim">found in</span> ${parts.join(' · ')}` : '<span class="dim">not in any puzzle yet</span>';
}

const GAP = '<span class="gap"></span>';

/** One example in Vim notation as a keycap; named keys (Esc, Ctrl-R) are set smaller. */
export function keysHtml(k: string): string {
  const parts = parseKeys(k).map((t) => (t === ' ' ? '<span class="sp">␣</span>' : t.length > 1 && t.startsWith('<') ? `<span class="sp">${esc(keyLabel(t))}</span>` : esc(t)));
  return `<kbd>${parts.join('')}</kbd>`;
}

/** A skill's example keys for a row: all of them when there are four or fewer (`h j k l`), else three and an ellipsis. */
export function shortKeysHtml(keys: readonly string[], sep = ''): string {
  const shown = keys.length <= 4 ? keys : keys.slice(0, 3);
  return shown.map(keysHtml).join(sep) + (shown.length < keys.length ? `${sep}<span class="more">…</span>` : '');
}

export const pipsHtml = (stage: number) =>
  `<span class="pr-pips s${stage}">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= stage ? 'on' : ''}"></i>`).join('')}</span>`;

export const stageTag = (stage: number) => `<span class="pr-stage s${stage}">${STAGES[stage]}</span>`;

/** "now", "in 25 min", "in 3 h", "in 2 days". */
export function whenText(due: number, now: number): string {
  const m = due - minuteOf(now);
  if (m <= 0) return 'now';
  if (m < 60) return `in ${m} min`;
  if (m < 48 * 60) return `in ${Math.round(m / 60)} h`;
  return `in ${Math.round(m / 1440)} days`;
}

function beltRow(n: number, s: TreeState, current: number): string {
  const b = BELTS[n - 1];
  const skills = SKILLS.filter((k) => k.belt === n);
  const met = skills.filter((k) => (s.ledger.skills[k.id]?.stage ?? 0) >= 1).length;
  const due = skills.filter((k) => s.due.has(k.id)).length;
  return `<li class="pr-belt${n === current ? ' sel' : ''}" style="--belt:${b.color}">
    <span class="sw"></span>
    <span class="tx"><b>${b.name}</b><small>${esc(b.theme)}</small></span>
    <span class="ct">${due ? `<em>${due}</em>` : ''}${met}/${skills.length}</span>
  </li>`;
}

function skillRow(k: Skill, s: TreeState, selected: boolean): string {
  const e = s.ledger.skills[k.id];
  const stage = e?.stage ?? 0;
  const cls = ['pr-skill', selected ? 'sel' : '', s.due.has(k.id) ? 'due' : '', stage ? '' : 'new'].filter(Boolean).join(' ');
  return `<li class="${cls}">
    <span class="nm">${esc(k.name)}</span>
    <span class="ks">${shortKeysHtml(k.keys)}</span>
    ${pipsHtml(stage)}
    <span class="mk">${s.due.has(k.id) ? 'due' : ''}</span>
  </li>`;
}

function facts(e: Entry | undefined, now: number): string {
  if (!e || e.stage === 0) return e?.seen ? `Seen ${e.seen} times, not used yet.` : 'Not met yet.';
  return [`seen ${e.seen}`, `used ${e.used}`, `clean ${e.clean}`, `review ${whenText(e.due, now)}`].join(' · ');
}

function card(k: Skill, s: TreeState): string {
  const e = s.ledger.skills[k.id];
  const stage = e?.stage ?? 0;
  const needs = k.prereqs
    .map((p) => {
      const q = skillById(p)!;
      const ok = (s.ledger.skills[p]?.stage ?? 0) >= 1;
      return `<span class="need${ok ? ' ok' : ''}">${esc(q.name)}</span>`;
    })
    .join('');
  const best = s.katas?.best[k.id];
  const kata = stage >= KATA_STAGE && s.drillable(k.id) ? ` <kbd>s</kbd> speed kata${best ? ` <span class="dim">(best ${secondsText(best)})</span>` : ''}` : '';
  const drill = s.drillable(k.id) ? `<kbd>⏎</kbd> drill it${kata}` : '<span class="dim">no drills yet: it comes up in battles and golf</span>';
  const ut = undertextRegionOf(k.id);
  const where = ut ? `<span class="pr-ut">Undertext · ${esc(ut.foes)}</span>` : '';
  return `<div class="pr-card">
    <div class="pr-card-head"><h3>${esc(k.name)}</h3>${stageTag(stage)}${where}</div>
    <div class="pr-keys">${k.keys.map(keysHtml).join('')}</div>
    <p>${esc(k.about)}</p>
    ${needs ? `<div class="pr-needs"><span class="dim">needs</span>${needs}</div>` : ''}
    <div class="pr-facts"><span>${facts(e, s.now)}</span><span>${drill}</span></div>
    <div class="pr-cover">${coverHtml(k.id)}</div>
  </div>`;
}

export function treeHtml(s: TreeState): string {
  const k = SKILLS[s.sel];
  const belt = BELTS[k.belt - 1];
  const stages = Object.values(s.ledger.skills).map((e) => e.stage);
  const met = stages.filter((x) => x >= 1).length;
  const fluent = stages.filter((x) => x >= 3).length;
  const inBelt = SKILLS.filter((x) => x.belt === k.belt);
  const rows = inBelt.map((x) => skillRow(x, s, x === k)).join('');
  // the skills fill two columns top to bottom, so j and k move down and up
  const colRows = Math.ceil(inBelt.length / 2);
  return `
    <div class="pr-tree">
      <div class="pr-top">
        <div><h1>Practice</h1><p>Every Vim skill, belt by belt. Review what is due, or drill anything you like.</p></div>
        <div class="pr-tally">
          <div class="stat${s.due.size ? ' hot' : ''}"><b>${s.due.size}</b><span>due</span></div>
          <div class="stat"><b>${met}</b><span>met of ${SKILLS.length}</span></div>
          <div class="stat"><b>${fluent}</b><span>fluent</span></div>
        </div>
      </div>
      <div class="pr-body">
        <ol class="pr-belts">${BELTS.map((b) => beltRow(b.n, s, k.belt)).join('')}</ol>
        <div class="pr-pane" style="--belt:${belt.color}">
          <div class="pr-pane-head"><span class="pr-belt-tag">${belt.name} belt</span><h2>${esc(belt.theme)}</h2></div>
          <ul class="pr-skills" style="grid-template-rows:repeat(${colRows},auto)">${rows}</ul>
          ${card(k, s)}
        </div>
      </div>
      <div class="pr-note${s.note ? ' show' : ''}">${s.note}</div>
      <div class="pr-foot"><kbd>j</kbd><kbd>k</kbd> skill ${GAP} <kbd>h</kbd><kbd>l</kbd> belt ${GAP} <kbd>⏎</kbd> drill ${GAP} <kbd>r</kbd> review${s.due.size ? ` (${s.due.size} due)` : ''} ${GAP} <kbd>p</kbd> placement ${GAP} <kbd>q</kbd> back</div>
    </div>`;
}
