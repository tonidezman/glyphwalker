/** The Profile's tabs as HTML: pure functions of the derived facts and the badges (the scene only navigates). */
import type { Achievement } from '../../achievements';
import { badgeHtml, TIER_NAMES } from '../../achievements/badge';
import { beltEarned, type Act, type BeltFacts, type Facts, type RegionFacts } from '../../achievements/facts';
import { GROUPS } from '../../achievements/list';
import { esc, perfects } from '../../core/util';
import { secondsText } from '../../learn/kata';
import { BELTS, skillById, SKILLS, STAGES } from '../../learn/skills';
import { DIFFICULTIES, DIFFICULTY_INFO } from '../../rules';

export type Tab = 'record' | 'adventure' | 'belts' | 'achievements';

export const TABS: readonly { id: Tab; name: string }[] = [
  { id: 'record', name: 'Record' },
  { id: 'adventure', name: 'Adventure' },
  { id: 'belts', name: 'Belts' },
  { id: 'achievements', name: 'Achievements' },
];

/** An achievement as the Profile shows it: with its progress, and whether it is new since the last visit. */
export interface Badge extends Achievement {
  have: number;
  need: number;
  fresh: boolean;
}

export interface ProfileView {
  facts: Facts;
  badges: readonly Badge[];
  tab: Tab;
  /** Selected badge (index into badges). */
  sel: number;
}

const GAP = '<span class="gap"></span>';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** 12345 -> "12,345". */
export const num = (n: number): string => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** Active minutes as "45m", "3h 12m", "41h". */
export function duration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h >= 20 ? `${h}h` : `${h}h ${m % 60}m`;
}

/** "12 Dec 2026", in the player's own calendar. */
export function dateText(ms: number): string {
  const d = new Date(ms);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

const stat = (value: string, label: string, cls = '') => `<div class="pf-stat${cls ? ` ${cls}` : ''}"><b>${value}</b><span>${esc(label)}</span></div>`;
const panel = (title: string, body: string, cls = '') => `<section class="pf-panel${cls ? ` ${cls}` : ''}"><h3>${esc(title)}</h3>${body}</section>`;
const dash = '<i class="dim">-</i>';

/** Belts earned in a row from White (the rank the Profile wears). */
export function rankOf(belts: readonly BeltFacts[]): number {
  const i = belts.findIndex((b) => !beltEarned(b));
  return i < 0 ? belts.length : i;
}

/* ---------- Record ---------- */

/** The unearned achievements closest to done (counted ones by how far along, then the rest in order). */
export function nextUp(badges: readonly Badge[], n = 4): Badge[] {
  const open = badges.filter((b) => b.earned === null);
  const counted = open.filter((b) => b.need > 1 && b.have > 0).sort((a, b) => b.have / b.need - a.have / a.need);
  return [...counted, ...open.filter((b) => !counted.includes(b))].slice(0, n);
}

function nextHtml(badges: readonly Badge[]): string {
  const recent = badges
    .filter((b) => b.earned !== null)
    .sort((a, b) => b.earned! - a.earned!)
    .slice(0, 1);
  const row = (b: Badge) => {
    const how = b.earned !== null ? `earned ${dateText(b.earned)}` : b.need > 1 ? `${num(b.have)} / ${num(b.need)}` : esc(b.description);
    const bar = b.earned === null && b.need > 1 ? `<span class="pf-progress"><span style="width:${Math.round((100 * b.have) / b.need)}%"></span></span>` : '';
    return `<li>${badgeHtml(b, b.earned !== null)}<span class="tx"><b>${esc(b.name)}</b><small>${how}</small>${bar}</span></li>`;
  };
  const list = [...recent.map(row), ...nextUp(badges, 3 - recent.length).map(row)].join('');
  return list ? `<ul class="pf-next">${list}</ul>` : '<p class="pf-line">Every achievement is earned.</p>';
}

function recordTab(f: Facts, badges: readonly Badge[]): string {
  const l = f.life;
  const lifetime = [
    stat(num(l.keys), 'keys pressed'),
    stat(duration(l.minutes), 'play time'),
    stat(num(l.days), 'days played'),
    stat(num(l.solved), 'rounds solved'),
    stat(num(l.clean), 'clean solves'),
    stat(num(l.battles), 'battles'),
    stat(num(l.crits), perfects(l.crits)),
    stat(l.fastest ? secondsText(l.fastest) : dash, 'fastest clean solve'),
  ].join('');
  const arena = DIFFICULTIES.map((d) => stat(f.s.arena[d] ? num(f.s.arena[d]!) : dash, DIFFICULTY_INFO[d].name, `d-${d}`)).join('');
  const g = f.gauntlet;
  const deepest = g.wins ? 'Cleared' : g.deepest ? `Quire ${g.deepest}` : dash;
  const gauntlet = [stat(deepest, 'deepest'), stat(num(g.wins), 'wins'), stat(num(g.runs), 'runs kept'), stat(g.best ? num(g.best) : dash, 'best score')].join('');
  const d = f.daily;
  const daily = [stat(num(d.streak), 'streak'), stat(num(d.best), 'longest'), stat(num(d.days), 'days done'), stat(num(d.perfect), 'perfect days')].join('');
  const rows = f.courses
    .map((c) => {
      const cell = (n: number, cls: string) => `<td class="m ${cls}">${n ? n : '<i class="dim">0</i>'}</td>`;
      return `<tr class="${c.played ? '' : 'dim'}"><td class="nm">${esc(c.name)}</td>${cell(c.medals.ace, 'ace')}${cell(c.medals.gold, 'gold')}${cell(c.medals.silver, 'silver')}${cell(c.medals.bronze, 'bronze')}<td class="pl">${c.played}/${c.holes}</td></tr>`;
    })
    .join('');
  const golf = `<table class="pf-golf"><thead><tr><th></th><th class="m ace">Ace</th><th class="m gold">Gold</th><th class="m silver">Silver</th><th class="m bronze">Bronze</th><th class="pl">Played</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="pf-line">Daily hole: streak <b>${f.s.golfDaily.streak}</b>${GAP}longest <b>${f.s.golfDaily.longest}</b></p>`;
  return `<div class="pf-record">
      <div class="pf-col">
        ${panel('Lifetime', `<div class="pf-stats four">${lifetime}</div>`)}
        ${panel('Arena bests', `<div class="pf-stats four">${arena}</div>`)}
        <div class="pf-pair">${panel('Gauntlet', `<div class="pf-stats two">${gauntlet}</div>`)}${panel('Daily Kata', `<div class="pf-stats two">${daily}</div>`)}</div>
        ${panel('Achievements', nextHtml(badges))}
      </div>
      <div class="pf-col">${panel('Golf medals', golf)}</div>
    </div>`;
}

/* ---------- Adventure ---------- */

const frac = (have: number, of: number) => (of ? `<span class="${have === of ? 'full' : ''}">${have}/${of}</span>` : dash);
const ROMAN: Record<Act, string> = { 1: 'I', 2: 'II', 3: 'III' };
const STORY = ['', 'Act I', 'Act II', 'Act III', 'Every act cleared'] as const;

/** Is an act's map open to the eye: Act II once King Klik falls, the Undertext once the Archivist does. */
const actOpen = (f: Facts, act: Act) => act === 1 || (act === 2 ? f.story >= 2 : f.story >= 3);

function regionRow(r: RegionFacts, f: Facts): string {
  const hidden = !r.reached && !actOpen(f, r.act);
  const name = hidden ? '???' : esc(r.name);
  const warden = r.wardens ? (r.wardensBeaten === r.wardens ? '<span class="full">beaten</span>' : r.wardens > 1 ? frac(r.wardensBeaten, r.wardens) : '<i class="dim">waiting</i>') : dash;
  return `<tr class="${r.reached ? '' : 'dim'}"><td class="nm">${name}</td><td>${ROMAN[r.act]}</td><td>${frac(r.beaten, r.bugs)}</td><td>${warden}</td><td>${frac(r.secretsFound, r.secrets)}</td><td>${frac(r.heartsFound, r.hearts)}</td></tr>`;
}

const REGION_HEAD = '<thead><tr><th></th><th>Act</th><th>Bugs</th><th>Warden</th><th>Secrets</th><th>Hearts</th></tr></thead>';
const regionTable = (rows: readonly RegionFacts[], f: Facts) => `<table class="pf-regions">${REGION_HEAD}<tbody>${rows.map((r) => regionRow(r, f)).join('')}</tbody></table>`;

/** The Undertext's own line, once its stairs are open: script rooms, and whether The Overwriter has fallen. */
function undertextLine(f: Facts): string {
  if (f.story < 3) return '';
  const s = f.scripts;
  const foe = f.story === 4 ? '<span class="full">fallen</span>' : '<i class="dim">waiting</i>';
  return `<p class="pf-line">Script rooms <b>${s.rooms ? `${s.solved}/${s.rooms}` : s.solved}</b>, <b>${s.par}</b> at par${GAP}The Overwriter ${foe}</p>`;
}

function adventureTab(f: Facts): string {
  const save = f.s.save;
  if (!save) return `<div class="pf-empty"><h3>No adventure in progress</h3><p>Start one from the title screen. Your record and your achievements are kept across adventures.</p></div>`;
  const head = [
    stat(esc(DIFFICULTY_INFO[save.difficulty]?.name ?? save.difficulty), 'difficulty', `d-${save.difficulty}`),
    stat(STORY[f.story], 'progress'),
    stat(String(Math.floor(save.maxHp / 2)), 'hearts'),
    stat(String(save.runes.length), 'runes'),
    stat(`${f.pages[0]}/${f.pages[1]}`, 'grimoire pages'),
    stat(num(save.stats.battles), 'battles'),
    stat(num(save.stats.crits), perfects(save.stats.crits)),
    stat(num(save.stats.steps), 'steps'),
  ].join('');
  const sum = (k: 'secretsFound' | 'secrets' | 'wardensBeaten' | 'wardens') => f.regions.reduce((n, r) => n + r[k], 0);
  // the Undertext gets a column of its own, so every region fits on the page
  const above = f.regions.filter((r) => r.act < 3);
  const below = f.regions.filter((r) => r.act === 3);
  const tables = below.length ? `<div class="pf-acts"><div>${regionTable(above, f)}</div><div>${regionTable(below, f)}${undertextLine(f)}</div></div>` : regionTable(above, f);
  return `<div class="pf-adv">
      ${panel('This adventure', `<div class="pf-stats eight">${head}</div>`)}
      ${panel(
        'Regions',
        `${tables}
        <p class="pf-line">Wardens <b>${sum('wardensBeaten')}/${sum('wardens')}</b>${GAP}hidden chests <b>${sum('secretsFound')}/${sum('secrets')}</b></p>`,
      )}
    </div>`;
}

/* ---------- Belts ---------- */

const VERDICT_TEXT = { passed: 'placed', partial: 'in part', failed: 'not yet', untested: '' } as const;

function beltRow(b: BeltFacts, f: Facts): string {
  const cells = SKILLS.filter((s) => s.belt === b.n)
    .map((s) => `<i class="s${f.s.ledger.skills[s.id]?.stage ?? 0}"></i>`)
    .join('');
  const tag = b.atLeast[3] === b.skills ? '<span class="pf-tag fluent">fluent</span>' : beltEarned(b) ? '<span class="pf-tag earned">earned</span>' : '';
  const placed = f.s.placement?.belts[b.n - 1];
  const place = placed && VERDICT_TEXT[placed] ? `<span class="pf-tag place ${placed}">${VERDICT_TEXT[placed]}</span>` : '';
  return `<li class="pf-belt" style="--belt:${b.color}">
      <span class="sw"></span>
      <span class="tx"><b>${esc(b.name)}</b><small>${esc(b.theme)}</small></span>
      <span class="cells">${cells}</span>
      <span class="ct">${b.atLeast[2]}/${b.skills} practised<small>${b.atLeast[3]} fluent · ${b.atLeast[5]} automatic</small></span>
      <span class="tags">${tag}${place}</span>
    </li>`;
}

function beltsTab(f: Facts): string {
  const legend = STAGES.slice(1)
    .map((name, i) => `<span><i class="s${i + 1}"></i>${name}</span>`)
    .join('');
  const p = f.s.placement;
  const placement = p ? `Placement <b>${dateText(p.at)}</b>: ${p.raised} raised` : 'Know Vim already? <kbd>p</kbd> in Practice places you';
  const fastest = Object.entries(f.s.katas.best).sort((a, b) => a[1] - b[1])[0];
  const passed = Object.keys(f.s.katas.passed).length;
  const katas = fastest
    ? `Speed katas passed <b>${passed}</b>, fastest ${esc(skillById(fastest[0])?.name ?? fastest[0])} <b>${secondsText(fastest[1])}</b>`
    : 'Speed katas: <kbd>s</kbd> on a transferred skill in Practice';
  return `<div class="pf-belts-tab">
      <ol class="pf-belts">${f.belts.map((b) => beltRow(b, f)).join('')}</ol>
      <div class="pf-legend">${legend}</div>
      <p class="pf-line">${placement}${GAP}${katas}</p>
    </div>`;
}

/* ---------- Achievements ---------- */

function badgeDetail(b: Badge): string {
  const state = b.earned !== null
    ? `<p class="pf-earned">Earned ${dateText(b.earned)}</p>`
    : b.need > 1
      ? `<div class="pf-progress"><span style="width:${Math.round((100 * b.have) / b.need)}%"></span></div><p class="pf-earned dim">${num(b.have)} / ${num(b.need)}</p>`
      : '<p class="pf-earned dim">Not earned yet</p>';
  return `<div class="pf-detail">
      ${badgeHtml(b, b.earned !== null, true)}
      <div class="pf-detail-tx">
        <span class="pf-tier t${b.tier}">${TIER_NAMES[b.tier]}</span>
        <h3>${esc(b.name)}${b.fresh ? ' <em class="pf-new">new</em>' : ''}</h3>
        <p>${esc(b.description)}</p>
        ${state}
      </div>
    </div>`;
}

function achievementsTab(badges: readonly Badge[], sel: number): string {
  const groups = GROUPS.map((g) => {
    const mine = badges.map((b, i) => ({ b, i })).filter((x) => x.b.group === g.id);
    if (!mine.length) return '';
    const got = mine.filter((x) => x.b.earned !== null).length;
    const cells = mine
      .map(({ b, i }) => `<span class="pf-cell${i === sel ? ' sel' : ''}${b.fresh ? ' fresh' : ''}">${badgeHtml(b, b.earned !== null)}</span>`)
      .join('');
    return `<section class="pf-group"><h4>${esc(g.name)}<small>${got}/${mine.length}</small></h4><div class="pf-badges">${cells}</div></section>`;
  }).join('');
  const cur = badges[Math.max(0, Math.min(badges.length - 1, sel))];
  return `<div class="pf-ach"><div class="pf-groups">${groups}</div>${cur ? badgeDetail(cur) : ''}</div>`;
}

/** The next selection for a key: h l step through the badges, j k jump to the next or previous group. */
export function moveSel(badges: readonly Badge[], sel: number, tok: string): number {
  const last = badges.length - 1;
  if (tok === 'l' || tok === '<Right>' || tok === 'w') return Math.min(last, sel + 1);
  if (tok === 'h' || tok === '<Left>' || tok === 'b') return Math.max(0, sel - 1);
  if (tok === '0' || tok === '^') return badges.findIndex((b) => b.group === badges[sel].group);
  if (tok === '$') return badges.length - 1 - [...badges].reverse().findIndex((b) => b.group === badges[sel].group);
  const dir = tok === 'j' || tok === '<Down>' ? 1 : tok === 'k' || tok === '<Up>' ? -1 : 0;
  if (!dir) return sel;
  const order = GROUPS.map((g) => g.id).filter((g) => badges.some((b) => b.group === g));
  const gi = order.indexOf(badges[sel].group) + dir;
  if (gi < 0 || gi >= order.length) return sel;
  const offset = sel - badges.findIndex((b) => b.group === badges[sel].group);
  const target = badges.map((b, i) => ({ b, i })).filter((x) => x.b.group === order[gi]);
  return target[Math.min(offset, target.length - 1)].i;
}

/* ---------- the page ---------- */

export function profileHtml(v: ProfileView): string {
  const f = v.facts;
  const earned = v.badges.filter((b) => b.earned !== null).length;
  const rank = rankOf(f.belts);
  const belt = rank ? BELTS[rank - 1] : null;
  const fresh = v.badges.filter((b) => b.fresh).length;
  const tabs = TABS.map((t, i) => `<li class="${t.id === v.tab ? 'on' : ''}"><kbd>${i + 1}</kbd>${esc(t.name)}${t.id === 'achievements' && fresh ? `<em>${fresh}</em>` : ''}</li>`).join('');
  const body =
    v.tab === 'record' ? recordTab(f, v.badges) : v.tab === 'adventure' ? adventureTab(f) : v.tab === 'belts' ? beltsTab(f) : achievementsTab(v.badges, v.sel);
  const choose = v.tab === 'achievements' ? `<kbd>h</kbd><kbd>j</kbd><kbd>k</kbd><kbd>l</kbd> choose ${GAP}` : '';
  return `
    <div class="pf-page">
      <div class="pf-top">
        <div><h1>Profile</h1><p>Everything you have done in the Buffer, across every adventure and mode.</p></div>
        <div class="pr-tally">
          <div class="stat"><b>${earned}</b><span>of ${v.badges.length} achievements</span></div>
          <div class="stat belt" style="--belt:${belt?.color ?? '#59628a'}"><b>${belt ? esc(belt.name) : 'None'}</b><span>belt</span></div>
          <div class="stat"><b>${duration(f.life.minutes)}</b><span>played</span></div>
        </div>
      </div>
      <ul class="pf-tabs">${tabs}</ul>
      <div class="pf-body">${body}</div>
      <div class="pr-foot"><kbd>gt</kbd><kbd>gT</kbd> tab ${GAP} ${choose}<kbd>q</kbd> back</div>
    </div>`;
}
