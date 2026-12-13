#!/usr/bin/env node
/**
 * Make the README's media from a running build of the game, so it can be made again whenever the game changes:
 * the gameplay GIFs, the screenshots, the banner and the social preview.
 *
 *   npm run build && npx vite preview --port 4174 --strictPort      (in one terminal)
 *   node tools/record-demo.mjs                                       (in another: everything)
 *
 *   node tools/record-demo.mjs [url] [target ...] [--out=<dir>] [--keep]
 *
 *   url          where the game is served (default http://localhost:4174/; `make preview` serves http://localhost:8080/)
 *   target       hero, undertext, golf (the GIFs), shots (all nine screenshots) or one of them by name (title, world,
 *                battle, boss, dojo, practice, lectern, profile, difficulty), og (the social preview and the banner).
 *                Default: all of them.
 *   --out=<dir>  where the media goes (default docs/media; the social preview goes to public/og-image.png unless
 *                --out is given, then next to the rest)
 *   --keep       also keep each raw recording (.webm) and its cut marks (.marks.json) next to its GIF
 *
 * The GIFs (1280x720 recordings, made 800 px wide):
 *   hero.gif       the title, Continue, a counted `2w` that leaps the Wordwood's river on its rune-stones, a staircase
 *                  of stones (`e` `j`), a counted `4k`, a held `l` into the beetles' wood, and a Typo Beetle beaten
 *                  in two rounds of clean edits, each a Perfect!
 *   undertext.gif  Act III: the Bolted Door's lectern, `:%s/SHUT/OPEN/`, and a walk through the door it opens
 *   golf.gif       the title, the Golf Dojo, and a hole solved at par, up to the gold medal card
 * The screenshots are 1280x800 (see SHOTS), and og writes public/og-image.png (1280x640, GitHub's social preview size)
 * and docs/media/banner.png (the README's header) from one picture.
 *
 * Every picture starts from a profile seeded into localStorage in a throwaway browser context (an adventure save, golf
 * bests, Practice's ledger, the lesson cards already met), where the game banks the achievements that profile has
 * already earned, so no old banners pop up. A fresh context then plays: for a GIF it records video (Playwright's
 * recordVideo) while the script plays at a human pace with real key presses (held keys for walking; a battle's rounds
 * answered with the par solution the round itself carries, so the run gets its Perfect! whatever the bank deals), and
 * ffmpeg cuts the clip at marks taken during the run and makes the GIF in two passes (palettegen, then paletteuse; see
 * GIF below and each demo's `gif`). Screenshots are saved as 8-bit PNGs, which this flat pixel art loses nothing to.
 *
 * Needs Google Chrome (playwright-core drives the installed one, channel 'chrome'), ffmpeg on the PATH, and
 * Playwright's own ffmpeg build for the recording (`npx playwright-core install ffmpeg` if it is missing).
 * Exit code 1 when anything fails or the page logged an error.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const VIEWPORT = { width: 1280, height: 720 };
/**
 * How a GIF is made, unless a demo says otherwise: smooth enough for walking, small enough for a README. The game's
 * art is flat pixel colour, so no dithering (it only adds noise that a GIF pays for in every frame). The recording
 * comes through JPEG screencast frames and a VP9 encode, whose faint noise would flip the close shades of the dark
 * grounds between palette entries in every frame: a temporal-only denoise (`hqdn3d`, no spatial blur) holds still
 * pixels still, which takes about a quarter off the GIF without softening the pixel art.
 */
const GIF = { fps: 14, width: 800, colors: 128, dither: 'none', scaler: 'lanczos', denoise: 'hqdn3d=0:0:6:6' };

/* ---------- small helpers ---------- */

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** A seeded random stream (mulberry32), so every run keeps the same human rhythm. */
function stream(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rand = stream(1);
/** About `ms`, give or take a fifth: people do not type like metronomes. */
const human = (ms) => Math.round(ms * (0.8 + 0.4 * rand()));

/** The `<Name>` keys of Vim notation, as the game writes solutions (src/vim/keys.ts), and what Playwright calls them. */
const NAMED = {
  esc: 'Escape', cr: 'Enter', enter: 'Enter', return: 'Enter', bs: 'Backspace', del: 'Delete', tab: 'Tab',
  left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', home: 'Home', end: 'End',
  space: 'Space', lt: '<', bar: '|', bslash: '\\',
};

/** Vim notation (`ci"done<Esc>`, `<C-v>`) to Playwright key names, read the way parseKeys reads it. */
function keysOf(notation) {
  const out = [];
  for (let i = 0; i < notation.length; ) {
    if (notation[i] === '<') {
      const close = notation.indexOf('>', i + 1);
      const name = close > i + 1 ? notation.slice(i + 1, close) : '';
      const ctrl = /^c-(.)$/i.exec(name);
      if (NAMED[name.toLowerCase()] || ctrl) {
        out.push(ctrl ? `Control+${ctrl[1].toLowerCase()}` : NAMED[name.toLowerCase()]);
        i = close + 1;
        continue;
      }
    }
    const ch = String.fromCodePoint(notation.codePointAt(i));
    out.push(ch === ' ' ? 'Space' : ch);
    i += ch.length;
  }
  return out;
}

/** Type Vim notation with real key presses, about `gap` ms apart. */
async function typeKeys(page, notation, gap = 170) {
  for (const key of keysOf(notation)) {
    await page.keyboard.press(key);
    await sleep(human(gap));
  }
}

/** Wait until `fn` (run in the page) returns something truthy, and return it. */
async function until(page, fn, arg, what, timeout = 15000) {
  const end = Date.now() + timeout;
  for (;;) {
    const v = await page.evaluate(fn, arg).catch(() => null);
    if (v) return v;
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await sleep(40);
  }
}

/**
 * Hold a key down (the game repeats held keys itself) until `stop(hero)` says the hero has gone far enough, or the
 * world gives way to another scene (a bug bumped into him, or he walked out of the land).
 */
async function hold(page, key, stop, timeout = 6000) {
  await page.keyboard.down(key);
  const end = Date.now() + timeout;
  try {
    for (;;) {
      const at = await page.evaluate(() => {
        const s = window.app.game.scene;
        return typeof s?.hx === 'number' ? { x: s.hx, y: s.hy, tx: s.anim?.tx ?? s.hx, ty: s.anim?.ty ?? s.hy, map: s.map?.id } : null;
      }).catch(() => null);
      if (!at || stop(at)) break;
      if (Date.now() > end) throw new Error(`held ${key} without getting there`);
      await sleep(12);
    }
  } finally {
    await page.keyboard.up(key);
  }
}

/** Wait for the hero to come to rest. */
const settle = (page) => until(page, () => { const g = window.app?.game; const s = g?.scene; return !!s && typeof s.hx === 'number' && !s.anim && !g.busy; }, null, 'the hero to stop');

/** The title menu is drawn and the hamlet behind it has faded in. */
async function titleReady(page) {
  await until(page, () => !!document.querySelector('.menu li.sel') && !!window.app, null, 'the title');
  await sleep(1300);
}

/* ---------- profiles ---------- */

const NO_STATS = { keys: 0, battles: 0, crits: 0, steps: 0, startedAt: 0 };
/** Every lesson card of the bugs the demos meet, already read: fights open straight on their first round. */
const MET = ['slime', 'beetle', 'wraith', 'golem', 'klik'].map((k) => `enemy:${k}`).concat(['enc:hydra', 'enc:ghost', 'enc:boss', 'enc:seal']);

/**
 * Golf bests for the first `courses` courses (plus `extra` holes of the next), read from the course files: mostly
 * par (gold), every fourth hole on its silver line, and now and then the ace a hole stores. The medal maths copies
 * src/golf/medals.ts (silver = max(floor((naive + par) / 2), min(naive - 1, par + 2))).
 */
function golfBests(courses, extra) {
  const SPECIAL = new Set(Object.keys(NAMED));
  const strokes = (s) => {
    let n = 0;
    for (let i = 0; i < s.length; n++) {
      const close = s[i] === '<' ? s.indexOf('>', i + 1) : -1;
      const name = close > i + 1 ? s.slice(i + 1, close) : '';
      i = SPECIAL.has(name.toLowerCase()) || /^c-.$/i.test(name) ? close + 1 : i + String.fromCodePoint(s.codePointAt(i)).length;
    }
    return n;
  };
  const unquote = (raw, s) => (raw ? s : s.replace(/\\(.)/g, (_, c) => ({ n: '\n', t: '\t' })[c] ?? c));
  const field = (src, name) => {
    const m = new RegExp(`\\b${name}:\\s*(String\\.raw)?\\s*(['"\`])((?:\\\\.|(?!\\2)[^\\\\])*)\\2`).exec(src);
    return m ? unquote(!!m[1], m[3]) : undefined;
  };
  const index = readFileSync(join(ROOT, 'src/golf/holes.ts'), 'utf8');
  const files = Object.fromEntries([...index.matchAll(/import \{ (\w+) \} from '\.\/courses\/([\w-]+)'/g)].map((m) => [m[1], m[2]]));
  const order = /export const COURSES[^=]*=\s*\[([^\]]*)\]/.exec(index)[1].split(',').map((s) => s.trim()).filter(Boolean);
  const club = {};
  let n = 0;
  for (const [ci, name] of order.slice(0, courses + 1).entries()) {
    const src = readFileSync(join(ROOT, 'src/golf/courses', `${files[name]}.ts`), 'utf8');
    const holes = src.slice(src.indexOf('holes:')).split(/\n\s*\{\s*\n\s*id:/).slice(1).map((c) => `id:${c}`);
    for (const [hi, chunk] of holes.entries()) {
      if (ci === courses && hi >= extra) break;
      const id = field(chunk, 'id');
      const par = strokes(field(chunk, 'solution'));
      const naive = strokes(field(chunk, 'naive'));
      const best = field(chunk, 'best');
      n++;
      club[id] = best && n % 5 === 0 ? strokes(best) : n % 4 === 0 ? Math.max(Math.floor((naive + par) / 2), Math.min(naive - 1, par + 2)) : par;
    }
  }
  return club;
}

/** Act I's runes past the Hamlet (the "I know the basics" kit) and Act II's, then Act III's as the halls give them. */
const ACT1 = ['w', 'b', 'e', 'x', '0', '$', 'gg', 'G', 'f', 't', '%'];
const ACT2 = ['}', 'm', '/', 'q'];

/**
 * Act III under way: the plaza of the Undertext with three halls behind him (the Lattice, the Burrows, the Hall of
 * Masks, where the `:s` rune was found), so their rooms lie open and their wardens' seals have cracked.
 */
const undertextSave = (at) => ({
  version: 2, difficulty: 'medium', map: 'undertext', facing: 'right', hp: 20, maxHp: 22,
  runes: [...ACT1, ...ACT2, 'v', ':m', ':s'], scrolls: ['basics'],
  chests: ['masks.c'], bugs: ['peaks.K', 'archive.Z', 'lattice.Z', 'burrows.Z', 'masks.Z'],
  flags: [
    'intro', 'act2', 'act2:told', 'act2:done', 'act3:told', 'talk:tilde', 'talk:esse',
    'been:undertext', 'been:lattice', 'been:burrows', 'been:masks',
    'script:undertext.E', 'script:undertext.B', 'script:undertext.M',
  ],
  scripts: {
    'undertext.E': ['mend ', 'every', 'line ', 'with ', 'care.'],
    'undertext.B': ['silken', 'silken', 'silken'],
    'undertext.M': ['', '', '', 'bridge', '', '', ''],
  },
  stats: NO_STATS,
  ...at,
});

/**
 * Practice's ledger for a player some weeks in (src/learn/ledger.ts): the first three belts fluent to automatic,
 * the fourth practised, the fifth begun, a little of the command line met, and a few skills due for review.
 * The skills and their belts are read from src/learn/skills.ts.
 */
function ledger() {
  // stages dealt in turn to each belt's skills (0: not met yet); a belt not listed is not met at all
  const STAGES = { 1: [5, 5, 4, 4, 3], 2: [5, 4, 4, 3, 5], 3: [4, 3, 3, 4, 2], 4: [3, 2, 2, 1, 3], 5: [2, 1, 0], 7: [1, 0, 0, 0] };
  const src = readFileSync(join(ROOT, 'src/learn/skills.ts'), 'utf8');
  const now = Math.floor(Date.now() / 60000);
  const s = {};
  const count = {};
  for (const m of src.matchAll(/sk\(\s*(\d+),\s*'([^']+)'/g)) {
    const pattern = STAGES[m[1]] ?? [0];
    const i = (count[m[1]] = (count[m[1]] ?? -1) + 1);
    const st = pattern[i % pattern.length];
    if (!st) continue;
    const clean = st * 3 + 2;
    // [stage, seen, used, clean, last, box, due, hist, histN, fails, sources, recall, first, free]
    s[m[2]] = [st, clean + 2, clean + 1, clean, now - 60 * (i % 9 + 1), Math.min(7, st + 1), i % 4 ? now + 600 * (i % 7 + 1) : now - 30, 31, 5, 0, st >= 4 ? 7 : 3, st >= 5 ? 3 : 0, now - 20000, st >= 4 ? 3 : 0];
  }
  return { v: 1, s };
}

/**
 * A player some way into everything, for the title, the Profile and Practice: Act III under way, four golf courses
 * and a few holes of the fifth, a nine-day Daily Kata streak, an Arena best, belts in progress, 18 hours played.
 */
function showcase({ adventure = true } = {}) {
  const today = Math.floor(Date.now() / 86400000);
  const days = {};
  for (let d = 1; d <= 9; d++) days[today - d] = '3.3.100|4.4.200|7.5.300';
  return {
    ...(adventure ? { 'glyphwalker.save.v2': undertextSave({ x: 33, y: 11 }) } : {}),
    'glyphwalker.golf.tees.v1': { Club: golfBests(4, 4) },
    'glyphwalker.ledger.v1': ledger(),
    'glyphwalker.kata.v1': { v: 1, best: 9, days },
    'glyphwalker.arena.v2': { medium: 2350 },
    'glyphwalker.playtime.v1': { v: 1, minutes: 1092, days: 14, keys: 31840, lastMin: 0, lastDay: 0 },
    'glyphwalker.met': MET,
  };
}

/* ---------- the demos ---------- */

/**
 * The hero GIF. The Wordwood on Medium, early in Act I: Blink holds the basics kit, has beaten the Hamlet's warden
 * and been let past Quill. He stands on the west bank, level with the river's `we   go` stones.
 */
const hero = {
  file: 'hero.gif',
  // the world scrolls in nearly every frame, and its grass and water are fine-grained: fewer frames and colours there
  // keep the GIF small, and the battle gets its full rate back
  gif: { fps: [['start', 10], ['battle', 14]], colors: 64, scaler: 'bilinear' },
  seed: () => ({
    'glyphwalker.save.v2': {
      version: 2, difficulty: 'medium', map: 'wordwood', x: 9, y: 12, facing: 'right', hp: 6, maxHp: 6,
      runes: ACT1.slice(0, 6), scrolls: ['basics', 'edits', 'words', 'fixes', 'blade', 'dash'],
      chests: ['hamlet.c', 'wordwood.c', 'wordwood.d'], bugs: ['hamlet.g', 'hamlet.G'],
      flags: ['intro', 'kit:basics', 'talk:elder', 'talk:inserta', 'talk:quill', 'been:hamlet', 'been:wordwood'],
      stats: NO_STATS,
    },
    'glyphwalker.met': MET,
    'glyphwalker.golf.tees.v1': { Club: golfBests(3, 8) },
  }),
  async play(page, mark) {
    await titleReady(page);
    mark('start');
    await sleep(700);
    await page.keyboard.press('Enter'); // Continue
    await until(page, () => { const g = window.app.game; return typeof g.scene?.hx === 'number' && !g.busy; }, null, 'the Wordwood');
    await sleep(350);
    // w leaps to the start of the next word, and a count leaps twice: onto `we`, then over the water onto `go`
    await typeKeys(page, '2w', 140);
    await settle(page);
    await sleep(human(250));
    // down the staircase of words to the far bank: e to a word's end, j down a row
    for (const k of ['e', 'j', 'e', 'j', 'e', 'l']) {
      await page.keyboard.press(k);
      await sleep(human(185));
    }
    await settle(page);
    await sleep(human(150));
    // a count: four rows up the bank in one move
    await typeKeys(page, '4k', 140);
    await settle(page);
    await sleep(human(120));
    // a held l walks him through the gap Quill guarded, into the beetles' wood
    await hold(page, 'l', (at) => at.tx >= 23);
    await settle(page);
    await fightNearest(page, 'beetle');
    mark('battle');
    await duel(page, 2);
    mark('end', 1900);
  },
};

/**
 * Walk to the nearest roaming bug of `kind` with single steps at a walking pace (bugs wander, so the way is found as
 * it goes), and step into it once it is next to him: that starts the fight.
 */
async function fightNearest(page, kind, timeout = 20000) {
  const end = Date.now() + timeout;
  // where he stands once his step (or strike) is over; null once the fight has taken over the screen
  const rest = async () => {
    for (;;) {
      const at = await page.evaluate(() => {
        const g = window.app.game;
        const s = g.scene;
        return typeof s?.hx !== 'number' || g.busy ? null : { x: s.hx, y: s.hy, moving: !!s.anim };
      });
      if (!at || !at.moving) return at;
      await sleep(15);
    }
  };
  while (Date.now() < end) {
    const s = await rest();
    if (!s) return;
    const bug = await page.evaluate(([kind, x, y]) => {
      const bugs = window.app.game.scene.map.ents.filter((e) => e.def.t === 'bug' && e.def.kind === kind && !e.def.warden && !e.gone);
      bugs.sort((a, b) => Math.abs(a.x - x) + Math.abs(a.y - y) - (Math.abs(b.x - x) + Math.abs(b.y - y)));
      return bugs[0] ? { x: bugs[0].x, y: bugs[0].y } : null;
    }, [kind, s.x, s.y]);
    if (!bug) throw new Error(`no ${kind} to fight`);
    const dx = bug.x - s.x;
    const dy = bug.y - s.y;
    const across = dx ? (dx < 0 ? 'h' : 'l') : null;
    const down = dy ? (dy < 0 ? 'k' : 'j') : null;
    // along the longer way first; when that is blocked (a tree, a fence, a sage), the other way, and when the bug is
    // straight ahead behind something, a step aside. Next to the bug, the step is a strike, and the fight begins.
    const aside = !dx ? ['l', 'h'] : !dy ? ['j', 'k'] : [];
    for (const k of [...(Math.abs(dx) >= Math.abs(dy) ? [across, down] : [down, across]).filter(Boolean), ...aside]) {
      await page.keyboard.press(k);
      await sleep(human(120));
      const now = await rest();
      if (!now) return;
      if (now.x !== s.x || now.y !== s.y) break;
    }
  }
  throw new Error(`could not reach a ${kind}`);
}

/** Play a battle's next `rounds` rounds with their par solutions (a Perfect! each), then wait for the result card. */
async function duel(page, rounds) {
  let last = null;
  for (let r = 0; r < rounds; r++) {
    const ch = await until(
      page,
      (last) => {
        const s = window.app.game.scene;
        const c = s?.round?.plan?.ch;
        return s?.state === 'active' && c && c.id + c.text !== last ? { id: c.id + c.text, solution: c.solution } : null;
      },
      last,
      `round ${r + 1}`,
    );
    last = ch.id;
    // a moment to read the prompt and the goal, as a player would
    await sleep(human(r === 0 ? 700 : 550));
    await typeKeys(page, ch.solution, 165);
  }
  await until(page, () => window.app.game.scene?.state === 'result', null, 'the result card');
}

/**
 * Act III. The Wide Marsh's Bolted Door, east on the plaza of the Undertext, is still shut; Blink stands on the road
 * west of it.
 */
const undertext = {
  file: 'undertext.gif',
  // the walks scroll the plaza's bricks; at the lectern the camera holds still while the command is typed
  gif: { fps: [['start', 10], ['lectern', 12], ['walk', 10]], colors: 64, scaler: 'bilinear' },
  seed: () => ({ 'glyphwalker.save.v2': undertextSave({ x: 33, y: 11 }), 'glyphwalker.met': MET }),
  async play(page, mark) {
    await titleReady(page);
    await page.keyboard.press('Enter'); // Continue
    // the clip opens where the iris does: on black, as the world takes over from the title
    await until(page, () => typeof window.app.game.scene?.hx === 'number', null, 'the Undertext');
    mark('start');
    await until(page, () => !window.app.game.busy, null, 'the iris');
    await sleep(600);
    // along the road to the Bolted Door's lectern, and up to it
    await hold(page, 'l', (at) => at.tx >= 37);
    await settle(page);
    await sleep(human(200));
    await page.keyboard.press('k');
    await settle(page);
    await sleep(human(250));
    await page.keyboard.press('k'); // steps up to the lectern: the room is a buffer now
    await until(page, () => document.querySelector('.statusline')?.classList.contains('lectern'), null, 'the lectern');
    mark('lectern');
    await sleep(1500); // its inscription: a door that reads SHUT is shut
    await typeKeys(page, ':%s/SHUT/OPEN/', 125);
    await sleep(450);
    await page.keyboard.press('Enter');
    await sleep(1700); // the door reads OPEN, and the room lies open
    await page.keyboard.press('Escape'); // steps back
    mark('walk');
    await sleep(human(300));
    await page.keyboard.press('j');
    await settle(page);
    await sleep(human(200));
    // through the open door, to the far side of it
    await hold(page, 'l', (at) => at.tx >= 46);
    await settle(page);
    mark('end', 1300);
  },
};

/**
 * Golf. Three courses cleared and eight holes of Text Objects: the Dojo opens on its last hole, Tag Team, which a
 * change inside the tag and two dots solve at par (`citdone<Esc>j.j.`).
 */
const golf = {
  file: 'golf.gif',
  seed: () => ({
    'glyphwalker.golf.tees.v1': { Club: golfBests(3, 8) },
  }),
  async play(page, mark) {
    await titleReady(page);
    mark('start');
    await sleep(900);
    // New Adventure, Battle Arena, Golf Dojo
    for (const k of ['j', 'j']) {
      await page.keyboard.press(k);
      await sleep(human(260));
    }
    await sleep(250);
    await page.keyboard.press('Enter');
    await until(page, () => !!document.querySelector('.dojo .gl-card.sel') && !window.app.game.busy, null, 'the Golf Dojo');
    await sleep(1000);
    for (const k of ['h', 'l']) {
      await page.keyboard.press(k);
      await sleep(human(380));
    }
    await sleep(250);
    await page.keyboard.press('Enter');
    const hole = await until(page, () => { const s = window.app.game.scene; return document.querySelector('.golf-play') && !window.app.game.busy && s.hole ? { name: s.hole.name, solution: s.hole.solution } : null; }, null, 'the hole');
    if (hole.name !== 'Tag Team') throw new Error(`the Dojo opened ${hole.name}, not Tag Team: check the seeded bests`);
    await sleep(1300); // the start and the target, side by side
    await typeKeys(page, hole.solution, 195);
    await until(page, () => !!document.querySelector('.golf-done'), null, 'the medal card');
    mark('end', 2600);
  },
};

const DEMOS = { hero, undertext, golf };

/* ---------- the screenshots ---------- */

/** Open a row of the title menu by its label, with j as a player would. */
async function fromTitle(page, label) {
  await titleReady(page);
  const { at, sel } = await page.evaluate((label) => {
    const rows = [...document.querySelectorAll('.menu li')];
    return { at: rows.findIndex((li) => li.querySelector('.lbl')?.textContent === label), sel: rows.findIndex((li) => li.classList.contains('sel')) };
  }, label);
  if (at < 0) throw new Error(`no ${label} row on the title`);
  for (let i = sel; i < at; i++) await page.keyboard.press('j');
  await page.keyboard.press('Enter');
  await until(page, () => !window.app.game.busy && !document.querySelector('.menu li.loading'), null, label);
  await sleep(900);
}

/** Into the saved adventure, once the iris has opened and the region's name has faded. */
async function continueAdventure(page) {
  await titleReady(page);
  await page.keyboard.press('Enter');
  await until(page, () => { const g = window.app.game; return typeof g.scene?.hx === 'number' && !g.busy; }, null, 'the world');
  await sleep(3400);
}

/** A fight dealt with a fixed seed (the same rounds every time), waiting for its first round. */
async function battle(page, cfg) {
  await titleReady(page);
  await page.evaluate((cfg) => window.app.battle({ ...cfg, onEnd: () => {} }), cfg);
  return until(page, () => { const s = window.app.game.scene; return s?.state === 'active' && !window.app.game.busy && s.round.plan.ch.solution; }, null, 'the first round');
}

/** The keys of a solution up to its `n`-th dot (all of them when it has fewer): a repair caught halfway. */
const toDot = (solution, n) => {
  const keys = keysOf(solution);
  let dots = 0;
  const cut = keys.findIndex((k) => k === '.' && ++dots === n);
  return cut < 0 ? keys : keys.slice(0, cut + 1);
};

/** Act I on Medium: the Hamlet, Blink on the road by the river, its rune-stones spelling `so we go far`. */
const hamletSave = (at) => ({
  version: 2, difficulty: 'medium', map: 'hamlet', facing: 'right', hp: 6, maxHp: 6,
  runes: ['w', 'b', 'e'], scrolls: ['basics', 'words'], chests: ['hamlet.c'], bugs: [],
  flags: ['intro', 'talk:elder', 'talk:inserta', 'been:hamlet'], stats: NO_STATS, ...at,
});

/** The README's screenshots, 1280x800. Each `seed` is a profile; `take` brings the screen up, ready for its picture. */
const SHOTS = {
  title: { file: 'title.png', seed: () => showcase(), take: titleReady },
  world: {
    // on the road down to the Glyph River: the garden maze and its slime, the river's stones, cool and burning
    file: 'world.png',
    seed: () => ({ 'glyphwalker.save.v2': hamletSave({ x: 21, y: 10, facing: 'down' }) }),
    take: continueAdventure,
  },
  battle: {
    // a hydra: one fault on six lines, three of them already mended with the dot
    file: 'battle.png',
    seed: () => ({ 'glyphwalker.met': MET }),
    async take(page) {
      const first = await battle(page, { kind: 'wraith', warden: false, theme: 'swamp', hp: 6, maxHp: 6, seed: 2 });
      await typeKeys(page, first, 120);
      const hydra = await until(page, (first) => { const s = window.app.game.scene; const c = s?.round?.plan?.ch; return s?.state === 'active' && c.solution !== first && c.solution; }, first, 'the second round');
      await sleep(500);
      for (const k of toDot(hydra, 2)) await page.keyboard.press(k);
      await sleep(600);
    },
  },
  boss: {
    // King Klik's boss file, its first wound closed
    file: 'boss.png',
    seed: () => ({ 'glyphwalker.met': MET }),
    async take(page) {
      const solution = await battle(page, { kind: 'klik', warden: true, theme: 'peaks', hp: 10, maxHp: 12, seed: 3 });
      await sleep(600);
      for (const k of keysOf(solution).slice(0, 6)) await page.keyboard.press(k);
      await sleep(1600); // the hit's number fades
    },
  },
  dojo: {
    // without the adventure, so the Undertext's courses stay shut: the Dojo opens on Repeat Yourself, and k climbs
    // to Text Objects, all nine holes medalled
    file: 'golf-dojo.png',
    seed: () => showcase({ adventure: false }),
    async take(page) {
      await fromTitle(page, 'Golf Dojo');
      await page.keyboard.press('k');
      await sleep(500);
    },
  },
  practice: { file: 'practice.png', seed: () => showcase(), take: (page) => fromTitle(page, 'Practice') },
  lectern: {
    // the Foundry's door: the Burning Rows, with `:g/ember/d` typed and not yet run
    file: 'lectern.png',
    seed: () => {
      const save = undertextSave({ x: 33, y: 13 });
      save.runes.push(':g');
      save.bugs.push('marsh.Z');
      save.flags.push('been:marsh', 'script:undertext.d');
      save.scripts['undertext.d'] = ['BOLTED', ' OPEN ', 'BOLTED'];
      return { 'glyphwalker.save.v2': save, 'glyphwalker.met': MET };
    },
    async take(page) {
      await continueAdventure(page);
      await page.keyboard.press('l'); // up to the lectern
      await until(page, () => document.querySelector('.statusline')?.classList.contains('lectern'), null, 'the lectern');
      await sleep(900);
      await typeKeys(page, ':g/ember/d', 90);
      await sleep(400);
    },
  },
  profile: {
    file: 'profile.png',
    seed: () => showcase(),
    async take(page) {
      await fromTitle(page, 'Profile');
      await page.keyboard.press('4'); // the Achievements tab
      await sleep(400);
      // l steps through the badges in order: on to the first gold one earned, for the card beside the grid
      const steps = await page.evaluate(() => [...document.querySelectorAll('.pf-cell')].findIndex((c) => c.querySelector('.ach-badge.t3.on')));
      for (let i = 0; i < steps; i++) await page.keyboard.press('l');
      await sleep(500);
    },
  },
  difficulty: {
    file: 'difficulty.png',
    seed: () => showcase({ adventure: false }),
    async take(page) {
      await titleReady(page);
      await page.keyboard.press('Enter'); // New Adventure
      await until(page, () => !!document.querySelector('.d-cards'), null, 'the difficulty cards');
      await sleep(700);
    },
  },
};

/* ---------- the social preview ---------- */

/**
 * public/og-image.png, 1280x640 (GitHub's social preview size): the logo lockup over the Hamlet, where Blink stands
 * by the river and its rune-stones. It is the game's own picture: the world as it draws itself, with the title's
 * lockup (its markup and styles) laid over it, and the status line cropped away by ffmpeg.
 */
const og = {
  seed: () => ({ 'glyphwalker.save.v2': hamletSave({ x: 21, y: 9, facing: 'down' }), 'glyphwalker.settings': { calm: true } }),
  async take(page) {
    await continueAdventure(page);
    await page.evaluate(() => {
      const card = document.createElement('div');
      card.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;align-content:start;padding-top:118px;text-align:center;'
        + 'background:radial-gradient(ellipse 60% 48% at 50% 26%,rgba(13,14,26,.7),rgba(13,14,26,.2) 70%,rgba(13,14,26,0));pointer-events:none';
      card.innerHTML = '<div class="logo"><span class="l1">GLYPH</span><span class="l2">WALKER</span><span class="cursor"></span></div><div class="tag">a Vim adventure</div>';
      document.getElementById('ui').appendChild(card);
    });
    await sleep(500);
  },
};

/* ---------- recording ---------- */

function ffmpeg(args) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
  if (r.error) throw new Error(`ffmpeg could not run (${r.error.message}); install it, e.g. brew install ffmpeg`);
  if (r.status !== 0) throw new Error(`ffmpeg failed (${r.status})`);
}

/**
 * Cut the recording at the marks and make the GIF: one palette made for the whole clip, then the frames mapped onto
 * it. `opts.fps` is a rate for the whole clip, or [mark, rate] pairs that change it from that mark on: the world
 * scrolls in nearly every frame, which is what a GIF pays most for, while a battle's panes barely move.
 */
function encode(video, marks, opts, gif, palette) {
  const parts = Array.isArray(opts.fps) ? opts.fps : [['start', opts.fps]];
  const at = (m) => (marks[m] - marks.start).toFixed(3);
  const n = parts.length;
  let graph = `[0:v]trim=start=${marks.start}:end=${marks.end},setpts=PTS-STARTPTS${opts.denoise ? `,${opts.denoise}` : ''}`;
  if (n === 1) graph += `,fps=${parts[0][1]}`;
  else {
    const piece = ([from, rate], i) => `[s${i}]trim=start=${at(from)}${i + 1 < n ? `:end=${at(parts[i + 1][0])}` : ''},setpts=PTS-STARTPTS,fps=${rate}[p${i}]`;
    graph += `,split=${n}${parts.map((_, i) => `[s${i}]`).join('')};${parts.map(piece).join(';')};`;
    graph += `${parts.map((_, i) => `[p${i}]`).join('')}concat=n=${n}:v=1:a=0`;
  }
  graph += `,scale=${opts.width}:-2:flags=${opts.scaler}`;
  ffmpeg(['-i', video, '-filter_complex', `${graph},palettegen=max_colors=${opts.colors}:stats_mode=diff`, palette]);
  ffmpeg(['-i', video, '-i', palette, '-filter_complex', `${graph}[v];[v][1:v]paletteuse=dither=${opts.dither}:diff_mode=rectangle`, '-loop', '0', gif]);
}

/**
 * Seed a profile in a throwaway context and let the game bank the achievements it has already earned (marked as
 * seen, so no old banner pops up and the Profile marks none as new). Returns the storage, for a fresh context.
 */
async function profileState(browser, url, data) {
  const setup = await browser.newContext({ viewport: VIEWPORT });
  try {
    const prep = await setup.newPage();
    await prep.goto(url, { waitUntil: 'load' });
    await prep.evaluate((data) => {
      localStorage.clear();
      for (const [k, v] of Object.entries(data)) localStorage.setItem(k, JSON.stringify(v));
    }, data);
    await prep.reload({ waitUntil: 'load' });
    await until(prep, () => !!window.app, null, 'the game');
    await prep.evaluate(async () => {
      await window.app.noteAchievements();
      const book = JSON.parse(localStorage.getItem('glyphwalker.achievements.v1') ?? 'null');
      if (book) localStorage.setItem('glyphwalker.achievements.v1', JSON.stringify({ ...book, seen: Date.now() }));
    });
    return await setup.storageState();
  } finally {
    await setup.close();
  }
}

/** Page errors and console errors fail the run: a demo of a broken page is no demo. */
function watch(page, name, errors) {
  page.on('pageerror', (e) => errors.push(`${name}: ${e}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`${name}: ${m.text()}`);
  });
}

/** A screenshot as an 8-bit PNG: the art is a few dozen flat colours, so 256 lose nothing you can see, at a fraction of the size. */
function squeeze(raw, png, crop) {
  mkdirSync(dirname(png), { recursive: true });
  const pre = crop ? `crop=${crop},` : '';
  ffmpeg(['-i', raw, '-filter_complex', `${pre}split[a][b];[a]palettegen=max_colors=256:stats_mode=full[p];[b][p]paletteuse=dither=none`, '-frames:v', '1', '-update', '1', '-compression_level', '9', png]);
}

/**
 * Bring a screen up in a fresh context with its profile, and save its picture: each output is a PNG path and an
 * optional ffmpeg crop (w:h:x:y) of the one screenshot.
 */
async function snap(browser, url, name, shot, viewport, outputs, errors) {
  const state = await profileState(browser, url, shot.seed());
  const dir = mkdtempSync(join(tmpdir(), `glyphwalker-${name}-`));
  try {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, storageState: state });
    try {
      const page = await ctx.newPage();
      watch(page, name, errors);
      await page.goto(url, { waitUntil: 'load' });
      await shot.take(page);
      await page.screenshot({ path: join(dir, 'raw.png') });
    } finally {
      await ctx.close();
    }
    for (const { png, crop } of outputs) {
      squeeze(join(dir, 'raw.png'), png, crop);
      console.log(`saved ${relative(process.cwd(), png)}  ${Math.round(statSync(png).size / 1024)} KB`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function record(browser, url, name, demo, outDir, keep, errors) {
  rand = stream([...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7));
  // 1. a throwaway context seeds the profile and banks what it has already earned
  const state = await profileState(browser, url, demo.seed());

  // 2. a fresh context with that profile records the run; the marks are seconds into the video, which starts with
  // the page (Playwright stamps every frame with the wall clock from the moment the recorder starts)
  const dir = mkdtempSync(join(tmpdir(), `glyphwalker-${name}-`));
  try {
    const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1, storageState: state, recordVideo: { dir, size: VIEWPORT } });
    const page = await ctx.newPage();
    const t0 = Date.now();
    watch(page, name, errors);
    const marks = {};
    const mark = (what, shiftMs = 0) => {
      marks[what] = (Date.now() - t0 + shiftMs) / 1000;
    };
    try {
      await page.goto(url, { waitUntil: 'load' });
      await demo.play(page, mark);
      // the last frame is held until the end mark: wait it out before the recording stops
      await sleep(Math.max(0, marks.end * 1000 - (Date.now() - t0)) + 300);
    } finally {
      await ctx.close();
    }
    const video = await page.video().path();

    // 3. ffmpeg: cut at the marks, then a palette made for this clip, then the GIF
    mkdirSync(outDir, { recursive: true });
    const gif = join(outDir, demo.file);
    encode(video, marks, { ...GIF, ...demo.gif }, gif, join(dir, 'palette.png'));
    if (keep) {
      copyFileSync(video, gif.replace(/\.gif$/, '.webm'));
      writeFileSync(gif.replace(/\.gif$/, '.marks.json'), `${JSON.stringify(marks)}\n`);
    }
    const mb = (statSync(gif).size / 1048576).toFixed(2);
    console.log(`saved ${relative(process.cwd(), gif)}  ${(marks.end - marks.start).toFixed(1)} s  ${mb} MB`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const TARGETS = [...Object.keys(DEMOS), 'shots', ...Object.keys(SHOTS), 'og'];
const args = process.argv.slice(2);
const url = args.find((a) => /^https?:\/\//.test(a)) ?? 'http://localhost:4174/';
const out = args.find((a) => a.startsWith('--out='))?.slice(6);
const outDir = resolve(ROOT, out ?? 'docs/media');
const keep = args.includes('--keep');
const unknown = args.filter((a) => !/^https?:\/\//.test(a) && !a.startsWith('--out=') && a !== '--keep' && !TARGETS.includes(a));
if (unknown.length) {
  console.error(`unknown argument ${unknown.join(' ')}: see the header of tools/record-demo.mjs`);
  process.exit(2);
}
const picked = args.filter((a) => TARGETS.includes(a));

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const errors = [];
const attempt = async (name, run) => {
  try {
    await run();
  } catch (e) {
    errors.push(`${name}: ${e instanceof Error ? e.message : String(e)}`);
  }
};
try {
  for (const target of picked.length ? picked : [...Object.keys(DEMOS), 'shots', 'og']) {
    if (DEMOS[target]) await attempt(target, () => record(browser, url, target, DEMOS[target], outDir, keep, errors));
    else if (target === 'shots' || SHOTS[target]) {
      for (const [name, shot] of Object.entries(SHOTS).filter(([name]) => target === 'shots' || name === target)) {
        await attempt(name, () => snap(browser, url, name, shot, { width: 1280, height: 800 }, [{ png: join(outDir, shot.file) }], errors));
      }
    } else {
      // the status line is the last 40 px of the window: a 1280x720 world cropped to its top 640 rows leaves it out.
      // The README's banner is the band around the lockup, above the river's first stones.
      const png = out ? join(outDir, 'og-image.png') : join(ROOT, 'public/og-image.png');
      const outputs = [{ png, crop: '1280:640:0:0' }, { png: join(outDir, 'banner.png'), crop: '1280:240:0:20' }];
      await attempt('og', () => snap(browser, url, 'og', og, VIEWPORT, outputs, errors));
    }
  }
} finally {
  await browser.close();
}
if (errors.length) {
  console.log('ERRORS:');
  for (const e of errors) console.log(`  ${e}`);
}
process.exit(errors.length ? 1 : 0);
