/** HTML for the Gauntlet's screens. Pure string building: the scene owns the state and the keys. */
import { ENEMIES } from '../../battle/challenges';
import { esc } from '../../core/util';
import { keycaps } from '../../ui/widgets';
import { spriteUrl } from '../../gfx/sprites';
import { DIFFICULTY_INFO, type Difficulty, type Rules } from '../../rules';
import { shortDate } from '../shared/day';
import { baseId, BOONS, isTempered, MAX_GLOSSES, scoreMultiplier, TEMPER, type Boon } from './boons';
import { runCode } from './code';
import { eliteRounds } from './content';
import type { RunRecord } from './history';
import { QUIRES, ROWS, type RunMap, type RunNode } from './map';
import { cannotBuy, heals, MEND, MEND_HALVES, PASS, provisional, reached, rewardOptions, ROMAN, type RunState, type ScoreLine, type Ware } from './run';

const GAP = '<span class="gap"></span>';

export const modeName = (d: Difficulty) => DIFFICULTY_INFO[d].name;

export const codeOf = (run: Pick<RunState, 'seed' | 'pool'>) => runCode(run.seed, run.pool);

export function heartsHtml(hp: number, max: number): string {
  let html = '';
  for (let i = 0; i < max / 2; i++) {
    const v = hp - i * 2;
    html += `<img src="${spriteUrl(v >= 2 ? 'heartFull' : v === 1 ? 'heartHalf' : 'heartEmpty', 4)}" alt="">`;
  }
  return `<div class="gx-hearts">${html}</div>`;
}

export function enemyName(n: RunNode): string {
  const e = n.enemy ? ENEMIES[n.enemy] : undefined;
  return e ? (n.warden ? e.wardenName : e.name) : '';
}

export const KIND_LABEL: Record<RunNode['kind'], string> = { fight: 'Fight', elite: 'Elite', puzzle: 'Puzzles', rest: 'Rest', boss: 'Boss', shop: 'Stationer', anvil: 'Anvil', trial: 'Trial' };

const ICON: Partial<Record<RunNode['kind'], [string, number]>> = { puzzle: ['shrine', 3], rest: ['heartFull', 5], shop: ['chestOpen', 3], anvil: ['boulder', 3], trial: ['seal', 3] };

function nodeIcon(n: RunNode): string {
  const [name, scale] = ICON[n.kind] ?? [n.enemy ?? 'slime', n.kind === 'boss' ? 4 : 3];
  return `<img src="${spriteUrl(name, scale)}" alt="">`;
}

/** Centre of a node in the map's 600 × 200 drawing space. */
function at(n: RunNode): { x: number; y: number } {
  return { x: (n.row + 0.5) * (600 / ROWS), y: n.row === ROWS - 1 ? 100 : n.lane === 0 ? 52 : 148 };
}

export interface MapView {
  run: RunState;
  map: RunMap;
  /** Nodes the player may enter, and which one is selected. */
  choices: RunNode[];
  sel: number;
  rules: Rules;
  /** A notice to show once (e.g. a kata counted as given up after a reload). */
  notice: string | null;
}

export function boonChips(ids: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  const chips = [...counts].map(([id, n]) => {
    const b = BOONS.get(id);
    if (!b) return '';
    return `<span class="gchip ${b.kind}${isTempered(id) ? ' tempered' : ''}" title="${esc(plainKeys(b.text))}">${esc(b.name)}${n > 1 ? ` ×${n}` : ''}</span>`;
  });
  return chips.join('') || '<span class="gchip none">no glosses yet</span>';
}

function topBar(run: RunState, title: string, kicker: string): string {
  const mult = scoreMultiplier(run.boons);
  return `<div class="gx-top">
      <div class="gx-title"><div class="kicker">${kicker}</div><h1>${esc(title)}</h1></div>
      ${heartsHtml(run.hp, run.maxHp)}
      <div class="gx-score"><b>${provisional(run)}</b><span>score${mult > 1 ? ` · ×${mult}` : ''}</span></div>
      <div class="gx-meta"><span class="tee-badge">${esc(modeName(run.difficulty))}</span>${run.week !== null ? '<span class="tee-badge week">weekly</span>' : ''}<span class="gx-code">#${codeOf(run)}</span></div>
    </div>`;
}

function quirePips(act: number): string {
  return `<div class="gx-quires">${QUIRES.map((_, i) => `<span class="${i < act ? 'done' : i === act ? 'now' : ''}">${ROMAN[i]}</span>`).join('<i></i>')}</div>`;
}

const noticeHtml = (n: string | null) => (n ? `<div class="gx-notice"><span class="lbl err">left</span>${esc(n)}</div>` : '');

export function mapHtml(v: MapView): string {
  const { run, map, choices } = v;
  const act = map.acts[run.act];
  const visited = new Set(run.path);
  const here = [...run.path].reverse().find((id) => id.startsWith(`${run.act}.`)) ?? null;
  const hereRow = here ? Number(here.split('.')[1]) : -1;
  const chosen = choices[v.sel]?.id ?? null;
  const open = new Set(choices.map((n) => n.id));
  const nodes = act.rows.flat();
  const edges = nodes.flatMap((n) =>
    n.next.map((id) => {
      const m = nodes.find((x) => x.id === id)!;
      const a = at(n);
      const b = at(m);
      const cls = visited.has(n.id) && visited.has(m.id) ? 'walked' : n.id === here && open.has(m.id) ? (m.id === chosen ? 'next sel' : 'next') : n.row < hereRow ? 'past' : '';
      return `<line class="${cls}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" vector-effect="non-scaling-stroke"/>`;
    }),
  );
  const tiles = nodes.map((n) => {
    const p = at(n);
    const state = [
      visited.has(n.id) ? 'done' : '',
      n.id === here ? 'here' : '',
      open.has(n.id) ? 'open' : '',
      n.id === chosen ? 'sel' : '',
      !visited.has(n.id) && n.row <= hereRow ? 'gone' : '',
      run.open === n.id ? 'unfinished' : '',
    ].join(' ');
    const hero = n.id === here ? `<img class="gx-hero" src="${spriteUrl('heroDownA', 3)}" alt="">` : '';
    return `<div class="gx-node ${n.kind} ${state}" style="left:${(p.x / 6).toFixed(2)}%;top:${(p.y / 2).toFixed(2)}%">
        <div class="gx-tile">${nodeIcon(n)}${hero}</div>
        <div class="gx-lbl">${KIND_LABEL[n.kind]}</div>
      </div>`;
  });
  const sel = choices[v.sel];
  const info = run.open ? unfinishedInfo(run, map) : sel ? nodeInfo(sel, run, v.rules) : '';
  const foot = run.open
    ? `<kbd>⏎</kbd> face it ${GAP} <kbd>q</kbd> leave (the run is kept)`
    : `<kbd>j</kbd><kbd>k</kbd> choose ${GAP} <kbd>⏎</kbd> go ${GAP} <kbd>q</kbd> leave (the run is kept)`;
  return `<div class="gx gx-mapview">
      ${topBar(run, QUIRES[run.act].name, `Gauntlet · Quire ${ROMAN[run.act]} of ${ROMAN[QUIRES.length - 1]}`)}
      ${quirePips(run.act)}
      <div class="gx-boons">${boonChips(run.boons)}</div>
      ${noticeHtml(v.notice)}
      <div class="gx-map"><svg class="gx-edges" viewBox="0 0 600 200" preserveAspectRatio="none">${edges.join('')}</svg>${tiles.join('')}</div>
      <div class="gx-info">${info}</div>
      <div class="gl-foot">${foot}</div>
    </div>`;
}

function nodeInfo(n: RunNode, run: RunState, r: Rules): string {
  const h = heals(r);
  switch (n.kind) {
    case 'fight':
      return `<b>Fight: ${esc(enemyName(n))}</b><span>Win to choose a gloss, or a blot for score. Your glosses and blots come along.</span>`;
    case 'elite':
      return `<b>Elite: ${esc(enemyName(n))}</b><span>Win ${eliteRounds(n.act, r.battle)} rounds; criticals do not shorten it. A bigger score, and its spoils come tempered.</span>`;
    case 'boss':
      return `<b>Boss: ${esc(enemyName(n))}</b><span>${n.act === QUIRES.length - 1 ? 'Beat it to clear the Gauntlet.' : `Beat it to open the next quire${h.boss ? ` and recover ${halfHearts(h.boss)}` : ''}.`}</span>`;
    case 'puzzle':
      return '<b>Puzzles: two katas</b><span>One attempt each, scored by keys against par. Solve both at par for a gloss.</span>';
    case 'rest':
      return `<b>Rest</b><span>${h.rest ? `Recover ${halfHearts(h.rest)}` : `No healing on ${esc(modeName(run.difficulty))}`}, or study a gloss instead.</span>`;
    case 'shop':
      return '<b>Stationer</b><span>Glosses for sale, paid for with score. Buy as many as you can afford, or none.</span>';
    case 'anvil':
      return '<b>Anvil</b><span>Temper a gloss you hold into its stronger form.</span>';
    case 'trial':
      return '<b>Trial: one kata under a key rule</b><span>A proctor sets the rule. A solve scores double; at par or under it earns a gloss.</span>';
  }
}

function unfinishedInfo(run: RunState, map: RunMap): string {
  const n = map.acts[run.act].rows.flat().find((x) => x.id === run.open);
  if (!n) return '';
  if (n.kind === 'puzzle' || n.kind === 'trial') {
    const left = (n.kind === 'trial' ? 1 : 2) - run.done.length;
    return `<b>Unfinished: ${n.kind === 'trial' ? 'the trial' : 'puzzles'}</b><span>${run.done.length ? `${left} kata${left === 1 ? '' : 's'} still to play; the ones you played keep their results.` : 'You left before the first kata began.'}</span>`;
  }
  if (n.kind === 'shop' || n.kind === 'anvil' || n.kind === 'rest') return `<b>${KIND_LABEL[n.kind]}</b><span>You are still here.</span>`;
  return `<b>Unfinished: ${esc(enemyName(n))}</b><span>You stepped away before the fight began.</span>`;
}

export const halfHearts = (half: number) => {
  const whole = Math.floor(half / 2);
  return `${whole || ''}${half % 2 ? '½' : ''} heart${half > 2 ? 's' : ''}`;
};

/* ---------- rewards, rests, the stationer and the anvil ---------- */

/** Cards one row holds; more (an anvil before a full margin of glosses) wrap into rows. */
const ONE_ROW = 5;

/** Text for a plain-text spot (a tooltip): `<C-o>` notation reads Ctrl-O, as the hints write it. */
const plainKeys = (text: string) => text.replace(/<C-(.)>/g, (_, k: string) => `Ctrl-${k.toUpperCase()}`);

/** A key list in parentheses: every token a key (one or two characters, or `<C-o>` notation). */
const KEY_LIST = /^\(\s*((?:\S{1,2}|<[^>\s]+>)(?:\s+(?:\S{1,2}|<[^>\s]+>))*)\s*\)$/;

/**
 * A gloss's or blot's text with its key lists, "(; , n N)", drawn as keycaps: in the pixel font a bare `;` reads
 * as `:` and `,` as `.`, and they are keys to press, not punctuation.
 */
export function boonText(text: string): string {
  return text
    .split(/(\([^()]*\))/)
    .map((part) => {
      const m = KEY_LIST.exec(part);
      return m ? `(${keycaps(m[1].split(/\s+/))})` : esc(part);
    })
    .join('');
}

function boonCard(b: Boon, sel: boolean, key: number, held: readonly string[], extra = '', cls = ''): string {
  const count = held.filter((id) => baseId(id) === baseId(b.id)).length;
  const stack = b.stack ?? 1;
  const kind = b.kind === 'blot' ? `blot · multiplier +${(b.mods.scoreScale ?? 2) - 1 === 0.5 ? '½' : (b.mods.scoreScale ?? 2) - 1}` : isTempered(b.id) ? 'gloss · tempered' : 'gloss';
  return `<div class="gx-card ${b.kind}${isTempered(b.id) ? ' tempered' : ''}${cls}${sel ? ' sel' : ''}">
      <div class="gc-key">${key}</div>
      <div class="gc-kind">${kind}</div>
      <h3>${esc(b.name)}</h3>
      <p>${boonText(b.text)}</p>
      ${stack > 1 ? `<div class="gc-held">${count}/${stack} held</div>` : ''}
      ${extra}
    </div>`;
}

const plainCard = (cls: string, sel: boolean, key: number, kind: string, title: string, text: string, extra = '') =>
  `<div class="gx-card ${cls}${sel ? ' sel' : ''}"><div class="gc-key">${key}</div><div class="gc-kind">${kind}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${extra}</div>`;

export function rewardHtml(run: RunState, sel: number): string {
  const w = run.reward!;
  const ids = rewardOptions(w);
  const passText = w.swap ? 'Keep the glosses you hold. Take nothing.' : 'Every gloss is already yours. Take nothing.';
  const cards = ids.map((id, i) => (id === PASS ? plainCard('pass', i === sel, i + 1, 'pass', 'Pass', passText) : boonCard(BOONS.get(id)!, i === sel, i + 1, run.boons))).join('');
  const now = scoreMultiplier(run.boons);
  const blot = w.blot ? `<p class="gx-sub">Or take the blot: a handicap for the rest of the run, and score ×${now} becomes ×${scoreMultiplier([...run.boons, w.blot])}.</p>` : '';
  const full = w.swap && w.glosses.length ? `<p class="gx-sub">Your margins are full (${MAX_GLOSSES} glosses): a gloss taken now replaces one you hold.</p>` : '';
  return `<div class="gx gx-choose">
      ${topBar(run, 'Spoils', `Gauntlet · Quire ${ROMAN[run.act]}`)}
      <h2 class="gx-ask">${w.glosses.length ? (w.swap ? 'Swap a gloss, or pass' : w.glosses.some(isTempered) ? 'Choose a gloss: these come tempered' : 'Choose a gloss') : 'Spoils'}</h2>
      ${full}
      ${blot}
      <div class="gx-cards">${cards}</div>
      <div class="gx-boons"><span class="lbl">held</span>${boonChips(run.boons)}</div>
      <div class="gl-foot"><kbd>h</kbd><kbd>l</kbd> choose ${GAP} <kbd>1</kbd>-<kbd>${ids.length}</kbd> pick ${GAP} <kbd>⏎</kbd> take</div>
    </div>`;
}

/** A full margin's swap: the held glosses that could give way to `incoming`. */
export function swapHtml(run: RunState, incoming: string, held: readonly string[], sel: number): string {
  const b = BOONS.get(incoming)!;
  const cards = held.map((id, i) => boonCard(BOONS.get(id)!, i === sel, i + 1, run.boons, '<div class="gc-from">give this up</div>')).join('');
  return `<div class="gx gx-choose">
      ${topBar(run, 'Spoils', `Gauntlet · Quire ${ROMAN[run.act]}`)}
      <h2 class="gx-ask">Make room for ${esc(b.name)}</h2>
      <p class="gx-sub">${boonText(b.text)} Choose the gloss it replaces.</p>
      <div class="gx-cards">${cards}</div>
      <div class="gl-foot"><kbd>h</kbd><kbd>l</kbd> choose ${GAP} <kbd>1</kbd>-<kbd>${held.length}</kbd> pick ${GAP} <kbd>⏎</kbd> swap ${GAP} <kbd>Esc</kbd> back</div>
    </div>`;
}

export function restHtml(run: RunState, sel: number, r: Rules): string {
  const heal = heals(r).rest;
  const full = run.hp >= run.maxHp;
  const restText = heal ? (full ? 'You are already whole.' : `Recover ${halfHearts(Math.min(heal, run.maxHp - run.hp))}.`) : `${modeName(run.difficulty)} grants no healing: your wounds stay.`;
  return `<div class="gx gx-choose">
      ${topBar(run, 'A quiet carrel', `Gauntlet · Quire ${ROMAN[run.act]}`)}
      <h2 class="gx-ask">Rest, or study?</h2>
      <div class="gx-cards two">
        ${plainCard(`rest${heal && !full ? '' : ' weak'}`, sel === 0, 1, 'rest', 'Rest', restText)}
        ${plainCard('study', sel === 1, 2, 'study', 'Study', 'Choose a gloss instead.')}
      </div>
      <div class="gl-foot"><kbd>h</kbd><kbd>l</kbd> choose ${GAP} <kbd>⏎</kbd> take</div>
    </div>`;
}

function wareCard(run: RunState, w: Ware, sel: boolean, key: number): string {
  const why = cannotBuy(run, w);
  const price = `<div class="gc-price${why ? ' no' : ''}">${w.sold ? 'sold' : `${w.price} score`}</div>`;
  const cls = `${w.sold ? ' sold' : ''}${why && !w.sold ? ' dear' : ''}`;
  if (w.id === MEND) return plainCard(`mend${cls}`, sel, key, 'mend', 'Mend', `Recover ${halfHearts(MEND_HALVES)}.`, price);
  const b = BOONS.get(w.id)!;
  return boonCard(b, sel, key, run.boons, price, ` ware${cls}`);
}

/** The stationer's shelf: wares, then the door. `note` explains a refused purchase. */
export function shopHtml(run: RunState, sel: number, note: string): string {
  const wares = run.wares ?? [];
  const cards = [...wares.map((w, i) => wareCard(run, w, i === sel, i + 1)), plainCard('leave', sel === wares.length, wares.length + 1, 'door', 'Leave', 'Walk on with what you have.')].join('');
  return `<div class="gx gx-choose">
      ${topBar(run, 'The Stationer', `Gauntlet · Quire ${ROMAN[run.act]}`)}
      <h2 class="gx-ask">Glosses for score</h2>
      <p class="gx-sub">Every purchase comes off your score. You have <b>${provisional(run)}</b> to spend.</p>
      <div class="gx-cards">${cards}</div>
      <div class="gl-note${note ? ' show' : ''}">${note}</div>
      <div class="gx-boons"><span class="lbl">held</span>${boonChips(run.boons)}</div>
      <div class="gl-foot"><kbd>h</kbd><kbd>l</kbd> choose ${GAP} <kbd>⏎</kbd> buy ${GAP} <kbd>q</kbd> leave</div>
    </div>`;
}

/** The anvil: each gloss that can be tempered, shown as it would become; or a study when none can. */
export function anvilHtml(run: RunState, options: readonly string[], sel: number): string {
  const cards = options.length
    ? options.map((id, i) => boonCard(BOONS.get(id + TEMPER)!, i === sel, i + 1, run.boons, `<div class="gc-from">from ${boonText(BOONS.get(id)!.text)}</div>`))
    : [plainCard('study', sel === 0, 1, 'study', 'Study', 'The anvil has nothing to work on. Choose a gloss instead.')];
  const n = cards.length;
  cards.push(plainCard('leave', sel === n, n + 1, 'door', 'Leave', 'Walk on.'));
  return `<div class="gx gx-choose">
      ${topBar(run, 'The Anvil', `Gauntlet · Quire ${ROMAN[run.act]}`)}
      <h2 class="gx-ask">${options.length ? 'Temper a gloss' : 'A cold anvil'}</h2>
      <p class="gx-sub">${options.length ? 'One gloss is beaten into its stronger form. The anvil works once.' : 'Hold a gloss first; the anvil can only strengthen what you carry.'}</p>
      <div class="gx-cards${n + 1 <= 2 ? ' two' : n + 1 > ONE_ROW ? ' many' : ''}">${cards.join('')}</div>
      <div class="gx-boons"><span class="lbl">held</span>${boonChips(run.boons)}</div>
      <div class="gl-foot"><kbd>h</kbd><kbd>l</kbd> choose ${GAP} <kbd>⏎</kbd> take ${GAP} <kbd>q</kbd> leave</div>
    </div>`;
}

/* ---------- the end of a run ---------- */

export interface OverView {
  run: RunState;
  lines: ScoreLine[];
  total: number;
  best: number;
  isBest: boolean;
  /** The week's best for a Gauntlet of the week. */
  weekly: { best: number; isBest: boolean } | null;
  /** Why the run ended, when it was not a fight's outcome (a reload mid-fight). */
  notice: string | null;
}

export function overHtml(o: OverView): string {
  const { run } = o;
  const title = run.outcome === 'won' ? 'Gauntlet cleared!' : run.outcome === 'fled' ? 'You left the Gauntlet' : `Fallen in Quire ${ROMAN[run.act]}`;
  const rows = o.lines.map((l) => `<tr><td>${esc(l.label)}</td><td class="d">${esc(l.detail)}</td><td class="n">${l.points}</td></tr>`).join('');
  const mode = modeName(run.difficulty);
  const weekly = o.weekly ? `<p class="gx-weekly">${o.weekly.isBest ? "A new best for this week's Gauntlet!" : `This week's best: ${o.weekly.best}`}</p>` : '';
  return `<div class="gx-over-wrap"><div class="r-card gx-over ${run.outcome === 'won' ? 'win' : 'lose'}">
      <div class="kicker">Gauntlet · <span class="tee-badge">${esc(mode)}</span> · #${codeOf(run)}</div>
      <h2>${title}</h2>
      ${noticeHtml(o.notice)}
      <table class="gx-break">${rows}<tr class="total"><td>Total</td><td class="d">${scoreMultiplier(run.boons) > 1 ? `blots ×${scoreMultiplier(run.boons)}` : ''}</td><td class="n">${o.total}</td></tr></table>
      <p>${o.isBest ? `A new best on ${esc(mode)}!` : `Best on ${esc(mode)}: ${o.best}`}</p>
      ${weekly}
      <div class="gx-boons">${boonChips(run.boons)}</div>
      <div class="card-foot"><kbd>⏎</kbd> back to the Gauntlet ${GAP} <kbd>r</kbd> run this code again ${GAP} <kbd>y</kbd> yank the code</div>
    </div></div>`;
}

/** What `y` yanks from a run's score card: the code, so anyone can play the same run, with how it went. */
export function overShareLine(o: Pick<OverView, 'run' | 'total'>): string {
  return `Glyphwalker Gauntlet #${codeOf(o.run)} · ${modeName(o.run.difficulty)} · ${reached(o.run)} · ${o.total}`;
}

/* ---------- the lobby ---------- */

export interface LobbyItem {
  id: 'continue' | 'new' | 'today' | 'week' | 'code' | `replay:${number}`;
  label: string;
  note: string;
}

export interface LobbyView {
  items: LobbyItem[];
  sel: number;
  /** The run code being typed, and whether the field has the keyboard. */
  code: string;
  typing: boolean;
  note: string;
  difficulty: Difficulty;
  best: number;
  history: readonly RunRecord[];
}

export function recordLine(r: RunRecord): string {
  return `#${codeOf(r)} · ${modeName(r.difficulty)}${r.week !== undefined ? ' · weekly' : ''} · ${reached(r)} · ${r.score}`;
}

export const recordNote = (r: RunRecord): string => shortDate(r.day);

export function lobbyHtml(v: LobbyView): string {
  const rows = v.items.map((it, i) => {
    const sel = i === v.sel ? ' sel' : '';
    if (it.id === 'code') {
      const field = `<span class="gx-field${v.typing ? ' typing' : ''}">#${esc(v.code)}<span class="caret"></span></span>`;
      return `<li class="gx-li${sel}"><span class="lbl-t">${it.label}</span>${field}<span class="note">${esc(v.typing ? '⏎ play · Esc stop typing' : it.note)}</span></li>`;
    }
    const cls = it.id.startsWith('replay:') ? ' hist' : it.id === 'week' ? ' week' : '';
    return `<li class="gx-li${sel}${cls}"><span class="lbl-t">${esc(it.label)}</span><span class="note">${esc(it.note)}</span></li>`;
  });
  const firstHist = v.items.findIndex((it) => it.id.startsWith('replay:'));
  if (firstHist >= 0) rows.splice(firstHist, 0, '<li class="gx-sep">last runs · ⏎ replays a code</li>');
  return `<div class="gx gx-lobby">
      <div class="gx-top">
        <div class="gx-title"><div class="kicker">Three quires · one life</div><h1>Gauntlet</h1></div>
        <div class="gx-meta"><span class="tee-badge">${esc(modeName(v.difficulty))}</span><span class="gx-best">${v.history.some((h) => h.difficulty === v.difficulty) ? `best ${v.best}` : 'no runs yet'}</span></div>
      </div>
      <p class="gx-blurb">Fight, solve and rest your way through three quires of six. After each fight take a gloss, or a blot that makes the run harder and the score bigger; spend score at the stationer's, temper glosses at the anvil, and face a proctor's trials. Hearts carry over; there is no second life, and a run that ends early banks half its score. Every run has a code: share it and anyone can play the same run.</p>
      <ul class="gx-list">${rows.join('')}</ul>
      <div class="gl-note${v.note ? ' show' : ''}">${v.note}</div>
      <div class="gl-foot"><kbd>j</kbd><kbd>k</kbd> choose ${GAP} <kbd>⏎</kbd> select ${GAP} <kbd>q</kbd> back</div>
    </div>`;
}
