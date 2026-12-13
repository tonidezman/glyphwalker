#!/usr/bin/env node
/**
 * Layout checks in headless Chrome: the screens that big text or a small window can break, at 1280x720 and
 * 1920x1080, each at 100%, 125% and 150% text. Run it against a dev server:
 *
 *   node tools/ui-check.mjs [url]            (default http://localhost:5173/)
 *
 * It checks that the title menu (with a saved game, so the Continue row is there) keeps the logo, the chosen row
 * and its footer on screen with either end of the list chosen, that the credit line never runs over the footer,
 * that in a battle the prompt's panel never climbs over the HP plates and the panel stays on screen (and at bigger text
 * the code, a boss file's too, is never smaller than a normal file's at 100%), that in the
 * world (Act II, every rune, recording a dance) the status line fits with its position readout, and the grimoire
 * and a rune card keep their footers on screen, that in the Undertext (every rune of all three acts) the status line
 * fits, at a lectern too (where a raised stone's capital keeps its top stroke), and the :ls list of every region keeps
 * its head and footer on screen, that each act's ending
 * (with an end-game's numbers) keeps its stats and its footer on screen, and that the mode screens (Practice, the Daily hub and its month,
 * the Golf Dojo, a long golf medal card, the Gauntlet's stationer) keep their heads and key legends on screen.
 * Screenshots land in .shots/ui-*.png. Exit code 1 when a check fails or the page logged an error.
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const url = process.argv[2] ?? 'http://localhost:5173/';
const SIZES = [
  [1280, 720],
  [1920, 1080],
];
const SCALES = [100, 125, 150];
/** Every lesson card already met, so a battle opens straight on its first round. */
const MET = ['slime', 'beetle', 'wraith', 'golem', 'klik', 'crab', 'cricket', 'eel', 'wasp', 'owl']
  .map((k) => `enemy:${k}`)
  .concat(['hydra', 'ghost', 'boss', 'seal', 'echo', 'trawl', 'trial', 'heist', 'ghost-phase'].map((t) => `enc:${t}`));
const SAVE = { version: 2, difficulty: 'easy', map: 'hamlet', x: -1, y: -1, facing: 'down', hp: 8, maxHp: 8, runes: [], scrolls: ['basics'], chests: [], bugs: [], flags: [], stats: { keys: 0, battles: 0, crits: 0, steps: 0, startedAt: 0 } };
const FIGHTS = [
  { kind: 'beetle', warden: false, theme: 'forest' },
  { kind: 'cricket', warden: false, theme: 'vale' },
  { kind: 'eel', warden: false, theme: 'lake' },
  { kind: 'crab', warden: true, theme: 'shore' },
  { kind: 'klik', warden: true, theme: 'peaks' },
];
/** Act II with every rune and almost every heart: the widest status line the world draws. */
const ACT2 = {
  ...SAVE,
  difficulty: 'medium',
  map: 'grep',
  x: 22,
  y: 22,
  hp: 21,
  maxHp: 22,
  runes: ['w', 'b', 'e', 'x', '0', '$', 'gg', 'G', 'f', 't', '%', '}', 'm', '/', 'q'],
  flags: ['intro', 'act2', 'act2:told', 'been:grep'],
};
/** Act III with every rune of all three acts, below the Bolted Door's lectern: the widest rune bar of all. */
const ACT3 = {
  ...ACT2,
  map: 'undertext',
  x: 37,
  y: 10,
  facing: 'up',
  runes: [...ACT2.runes, 'v', ':m', ':s', ':g', ':norm'],
  bugs: ['archive.Z'],
  flags: ['intro', 'act2', 'act2:told', 'act2:done', 'act3:told', 'been:undertext'],
};

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const failures = [];
const errors = [];
mkdirSync('.shots', { recursive: true });

const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failures.push(what);
};

/** The box of the first element each selector finds (null when none does), with the window's size. */
const boxes = (page, sels) =>
  page.evaluate((sels) => {
    const out = { w: innerWidth, h: innerHeight };
    for (const s of sels) {
      const r = document.querySelector(s)?.getBoundingClientRect();
      out[s] = r ? { top: r.top, bottom: r.bottom, left: r.left, right: r.right } : null;
    }
    return out;
  }, sels);
/** The box is there and inside the window from top to bottom. */
const onScreen = (b, r) => !!r && r.top >= -1 && r.bottom <= b.h + 1;

for (const [w, h] of SIZES) {
  for (const scale of SCALES) {
    const tag = `${w}x${h}@${scale}`;
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => errors.push(`${tag}: ${e}`));
    await page.goto(url, { waitUntil: 'load' });
    await page.evaluate(
      ([scale, met, save]) => {
        localStorage.setItem('glyphwalker.settings', JSON.stringify({ textScale: scale, calm: true }));
        localStorage.setItem('glyphwalker.met', JSON.stringify(met));
        localStorage.setItem('glyphwalker.save.v2', JSON.stringify(save));
      },
      [scale, MET, SAVE],
    );
    await page.reload({ waitUntil: 'load' });
    await page.waitForTimeout(1200);

    // the title, with the first row chosen and then the last (k wraps up to it): the logo, the chosen row and the
    // footer stay on screen, and the credit line keeps clear of the footer
    const titleBoxes = () =>
      page.evaluate(() => {
        const box = (s) => {
          const r = document.querySelector(s)?.getBoundingClientRect();
          return r && { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
        };
        return { logo: box('.t-main .logo'), sel: box('.menu li.sel'), foot: box('.t-main .t-foot'), credit: box('.t-credit'), h: innerHeight };
      });
    const overlaps = (a, b) => !!a && !!b && a.bottom > b.top && a.top < b.bottom && a.right > b.left && a.left < b.right;
    for (const end of ['first', 'last']) {
      if (end === 'last') {
        await page.keyboard.press('k');
        await page.waitForTimeout(300);
      }
      const t = await titleBoxes();
      check(!!t.logo && t.logo.top >= 0, `${tag} title, ${end} row chosen: the logo is on screen`);
      check(!!t.sel && t.sel.top >= 0 && t.sel.bottom <= t.h, `${tag} title, ${end} row chosen: the chosen row is on screen`);
      check(!!t.foot && t.foot.bottom <= t.h + 1, `${tag} title, ${end} row chosen: the footer is on screen`);
      check(!overlaps(t.credit, t.foot), `${tag} title, ${end} row chosen: the credit line keeps clear of the footer`);
    }
    await page.screenshot({ path: `.shots/ui-title-${tag}.png` });

    for (const f of FIGHTS) {
      await page.evaluate((f) => window.app.battle({ ...f, hp: 6, maxHp: 6, onEnd: () => window.app.title() }), f);
      await page.waitForTimeout(2600);
      const b = await page.evaluate(() => {
        const box = (e) => e?.getBoundingClientRect();
        const plates = [...document.querySelectorAll('.b-plate')].map(box);
        const prompt = box(document.querySelector('.b-prompt'));
        const panel = box(document.querySelector('.b-panel'));
        const code = document.querySelector('.battle .editor:not(.goal) .ed-body');
        return {
          plates: plates.map((p) => [p.left, p.right, p.bottom]),
          prompt: prompt && [prompt.left, prompt.right, prompt.top],
          panelBottom: panel?.bottom,
          h: innerHeight,
          code: code ? parseFloat(getComputedStyle(code).fontSize) : 0,
          // a normal file's code at 100% is 2.55 of the unit (style.css .editor), the unit min(1vh, 0.62vw)
          normal: 2.55 * Math.min(innerHeight / 100, innerWidth * 0.0062),
        };
      });
      const name = `${f.warden ? 'warden ' : ''}${f.kind}`;
      const over = b.prompt ? b.plates.filter(([l, r, bottom]) => r > b.prompt[0] && l < b.prompt[1] && bottom > b.prompt[2] + 1) : [];
      check(!!b.prompt && over.length === 0, `${tag} ${name}: the prompt's panel stays clear of the HP plates`);
      check((b.panelBottom ?? Infinity) <= b.h + 1, `${tag} ${name}: the battle panel is on screen`);
      // bigger text never makes the code smaller: a tall file keeps a normal file's 100% size and shows fewer rows
      if (scale > 100) check(b.code >= b.normal - 0.5, `${tag} ${name}: the code is at least a normal file's size at 100% (${b.code.toFixed(1)}px)`);
      await page.screenshot({ path: `.shots/ui-battle-${f.kind}${f.warden ? '-warden' : ''}-${tag}.png` });
    }

    // the world in Act II, recording a dance: the status line fits (compact where it must) with its position
    // readout, and the grimoire and a rune card keep their label and footer inside the window
    await page.evaluate((save) => {
      localStorage.setItem('glyphwalker.save.v2', JSON.stringify(save));
      window.app.adventure(false);
    }, ACT2);
    await page.waitForTimeout(2500);
    await page.keyboard.type('qa', { delay: 120 });
    await page.waitForTimeout(400);
    const st = await page.evaluate(() => {
      const s = document.querySelector('.statusline');
      const pos = document.querySelector('.statusline .pos')?.getBoundingClientRect();
      return { fits: !!s && s.scrollWidth <= s.clientWidth + 1, rec: /recording @a/.test(s?.textContent ?? ''), pos: pos?.right, w: innerWidth };
    });
    check(st.rec, `${tag} world: the status line says a dance is recording`);
    check(st.fits, `${tag} world: the status line fits the window`);
    check(st.pos !== undefined && st.pos <= st.w + 1, `${tag} world: the position readout is on screen`);
    await page.screenshot({ path: `.shots/ui-world-${tag}.png` });
    await page.keyboard.press('q'); // the dance stops recording
    await page.keyboard.type(':help', { delay: 60 });
    await page.keyboard.press('Enter');
    await page.waitForTimeout(700);
    const gr = await boxes(page, ['.grimoire', '.g-foot']);
    check(onScreen(gr, gr['.grimoire']), `${tag} world: the grimoire fits the window`);
    check(onScreen(gr, gr['.g-foot']), `${tag} world: the grimoire's key legend is on screen`);
    await page.screenshot({ path: `.shots/ui-grimoire-${tag}.png` });
    await page.keyboard.press('q');
    await page.waitForTimeout(400);
    await page.evaluate(() => window.app.game.scene.learn('searchlight'));
    await page.waitForTimeout(900);
    const cd = await boxes(page, ['.card-wrap > .card', '.card-foot', '.card-label']);
    const card = cd['.card-wrap > .card'];
    check(onScreen(cd, card), `${tag} world: a rune card fits the window`);
    check(onScreen(cd, cd['.card-foot']), `${tag} world: the card's footer is on screen`);
    check(!!card && !!cd['.card-label'] && cd['.card-label'].top >= card.top - 1, `${tag} world: the card's label is inside it`);
    await page.screenshot({ path: `.shots/ui-card-${tag}.png` });
    // the Undertext with every rune: the status line fits, and at a lectern its room's status line fits too (by way
    // of the title, so the Act II world is put away before its save is replaced)
    await page.evaluate(() => window.app.title());
    await page.waitForTimeout(1000);
    await page.evaluate((save) => {
      localStorage.setItem('glyphwalker.save.v2', JSON.stringify(save));
      window.app.adventure(false);
    }, ACT3);
    await page.waitForTimeout(2500);
    const statusFits = () =>
      page.evaluate(() => {
        const s = document.querySelector('.statusline');
        const pos = document.querySelector('.statusline .pos')?.getBoundingClientRect();
        return { fits: !!s && s.scrollWidth <= s.clientWidth + 1, pos: pos?.right, w: innerWidth, lectern: !!s?.classList.contains('lectern') };
      });
    const u3 = await statusFits();
    check(u3.fits, `${tag} Undertext: the status line with every rune fits the window`);
    check(u3.pos !== undefined && u3.pos <= u3.w + 1, `${tag} Undertext: the position readout is on screen`);
    await page.screenshot({ path: `.shots/ui-undertext-${tag}.png` });
    await page.keyboard.press('k'); // step up to the lectern
    await page.waitForTimeout(900);
    const lec = await statusFits();
    check(lec.lectern, `${tag} Undertext: the lectern takes the status line`);
    // a raised stone's capital keeps its top stroke under the stone's lit top edge: on the Bolted Door (BOLTED from
    // tile 40,10) the O is no U and the T no I. Art pixel (7, 0) of each stone is its edge, (7, 1) the stroke.
    const carved = await page.evaluate(() => {
      const v = window.app.game.scene.view;
      const S = v.scale;
      const ctx = document.getElementById('game').getContext('2d');
      const lum = (tx, ty, ax, ay) => {
        const d = ctx.getImageData(Math.round((tx * 16 - v.camX) * S) + ax * S + (S >> 1), Math.round((ty * 16 - v.camY) * S) + ay * S + (S >> 1), 1, 1).data;
        return (d[0] + d[1] + d[2]) / 3;
      };
      return [41, 43].map((tx) => lum(tx, 10, 7, 0) > 150 && lum(tx, 10, 7, 1) < 90);
    });
    check(carved.every(Boolean), `${tag} Undertext: raised capitals keep their top strokes (BOLTED reads BOLTED)`);
    // the room's hint (shown as the hero steps up) keeps off the room it is about: the camera frames the room below it
    const framed = await page.evaluate(() => {
      const sc = window.app.game.scene;
      const v = sc.view;
      const room = sc.inscribe?.room;
      if (!room) return null;
      const at = (x, y) => [(x * 16 - v.camX) * v.scale, (y * 16 - v.camY) * v.scale];
      const [left, top] = at(room.x, room.y);
      const [right, bottom] = at(room.x + room.def.w, room.y + room.def.h);
      const toasts = [...document.querySelectorAll('.world-ui .toast')].map((t) => t.getBoundingClientRect());
      return { shown: toasts.length, over: toasts.some((b) => b.left < right && left < b.right && b.top < bottom && top < b.bottom) };
    });
    check(!!framed && framed.shown > 0 && !framed.over, `${tag} Undertext: the lectern's hint keeps off the room it is about`);
    check(lec.fits && lec.pos !== undefined && lec.pos <= lec.w + 1, `${tag} Undertext: the lectern's status line fits, its position on screen`);
    await page.screenshot({ path: `.shots/ui-lectern-${tag}.png` });
    await page.keyboard.press('Escape'); // step back
    await page.waitForTimeout(300);
    await page.keyboard.type(':ls', { delay: 60 });
    await page.keyboard.press('Enter');
    await page.waitForTimeout(700);
    const ls = await boxes(page, ['.worldmap .g-head', '.worldmap .g-foot']);
    check(onScreen(ls, ls['.worldmap .g-head']) && onScreen(ls, ls['.worldmap .g-foot']), `${tag} Undertext: the :ls list of every region keeps its head and footer on screen`);
    await page.screenshot({ path: `.shots/ui-ls-${tag}.png` });
    await page.keyboard.press('q');

    // each act's ending, with an end-game's numbers: the stats stay inside the window and the footer on screen
    for (const [act, flags] of [[1, ['intro', 'act2']], [2, ['intro', 'act2', 'act2:done']], [3, ['intro', 'act2', 'act2:done', 'act3:done']]]) {
      await page.evaluate((save) => window.app.ending(save), { ...ACT3, flags, stats: { keys: 8421, battles: 187, crits: 96, steps: 9999, startedAt: 0, playMs: 24120000 } });
      await page.waitForTimeout(1700);
      const en = await page.evaluate(() => {
        const box = (s) => document.querySelector(s)?.getBoundingClientRect();
        const st = box('.ending .r-stats');
        return { w: innerWidth, h: innerHeight, stats: st && [st.left, st.right], foot: box('.ending .card-foot')?.bottom, top: box('.ending .e-inner')?.top };
      });
      check(!!en.stats && en.stats[0] >= -1 && en.stats[1] <= en.w + 1, `${tag} ending ${act}: its stats stay inside the window`);
      check(en.foot !== undefined && en.foot <= en.h + 1 && (en.top ?? -1) >= -1, `${tag} ending ${act}: the card and its footer are on screen`);
      await page.screenshot({ path: `.shots/ui-ending${act}-${tag}.png` });
    }

    // the mode screens: their heads and key legends stay on screen. Practice and the Daily open from the title
    // menu, as a player opens them.
    const fromTitle = async (label) => {
      await page.evaluate(() => window.app.title());
      await page.waitForTimeout(1000);
      const { at, sel } = await page.evaluate((label) => {
        const rows = [...document.querySelectorAll('.menu li')];
        return { at: rows.findIndex((li) => li.querySelector('.lbl')?.textContent === label), sel: rows.findIndex((li) => li.classList.contains('sel')) };
      }, label);
      check(at >= 0, `${tag} title: the ${label} row is there`);
      for (let i = sel; i < at; i++) await page.keyboard.press('j');
      for (let i = sel; i > at; i--) await page.keyboard.press('k');
      await page.keyboard.press('Enter');
      await page.waitForTimeout(1500);
    };
    const today = Math.floor(Date.now() / 86_400_000);
    // the Daily with today's three katas played, so the hub shows its share line too
    await page.evaluate((today) => localStorage.setItem('glyphwalker.kata.v1', JSON.stringify({ v: 1, best: 3, days: { [today]: '3.3.100|4.4.200|7.5.300' } })), today);
    await fromTitle('Practice');
    const pr = await boxes(page, ['.pr-top', '.pr-foot']);
    check(onScreen(pr, pr['.pr-top']) && onScreen(pr, pr['.pr-foot']), `${tag} Practice: the title and key legend are on screen`);
    await page.screenshot({ path: `.shots/ui-practice-${tag}.png` });

    await fromTitle('Daily Kata');
    for (const view of ['hub', 'month']) {
      if (view === 'month') {
        await page.keyboard.press('m');
        await page.waitForTimeout(500);
      }
      const d = await boxes(page, ['.kh-head', '.kata-hub .gl-foot']);
      check(onScreen(d, d['.kh-head']) && onScreen(d, d['.kata-hub .gl-foot']), `${tag} Daily ${view}: the head and key legend are on screen`);
      await page.screenshot({ path: `.shots/ui-daily-${view}-${tag}.png` });
    }

    await page.evaluate(() => window.app.golf({ onExit: () => window.app.title() }));
    await page.waitForTimeout(1500);
    await page.keyboard.press('G'); // the last course: the list scrolls, the head and legend must not
    await page.waitForTimeout(400);
    const dj = await boxes(page, ['.dojo .gl-head', '.dojo .gl-foot']);
    check(onScreen(dj, dj['.dojo .gl-head']) && onScreen(dj, dj['.dojo .gl-foot']), `${tag} Golf Dojo: the head and key legend are on screen`);
    await page.screenshot({ path: `.shots/ui-dojo-${tag}.png` });

    await page.evaluate(() => window.app.golf({ holeId: 'h1', onExit: () => window.app.title() }));
    await page.waitForTimeout(1500);
    await page.keyboard.type(`${'lh'.repeat(60)}Wx`, { delay: 4 });
    await page.waitForTimeout(800);
    const md = await boxes(page, ['.golf-done', '.golf-done .card-foot']);
    check(onScreen(md, md['.golf-done']) && onScreen(md, md['.golf-done .card-foot']), `${tag} golf: a long attempt's medal card fits, footer and all`);
    await page.screenshot({ path: `.shots/ui-medal-${tag}.png` });

    // the stationer with a full margin of glosses held and a full shelf
    await page.evaluate(async () => {
      const [{ shopHtml }, { newRun }, { GLOSS_IDS }, { rules }] = await Promise.all([
        import('/src/modes/gauntlet/view.ts'),
        import('/src/modes/gauntlet/run.ts'),
        import('/src/modes/gauntlet/boons.ts'),
        import('/src/rules/index.ts'),
      ]);
      const run = { ...newRun(1, rules(), 1), boons: GLOSS_IDS.slice(0, 8), wares: GLOSS_IDS.slice(8, 12).map((id, i) => ({ id, price: 120 + 40 * i, sold: false })) };
      // an empty scene, so only the shop is in the interface layer
      window.app.game.go({ update() {}, render() {}, key() {} }, 'none');
      const shop = document.createElement('div');
      shop.className = 'gauntlet';
      shop.innerHTML = shopHtml(run, 0, '');
      document.getElementById('ui').appendChild(shop);
    });
    await page.waitForTimeout(400);
    const sh = await boxes(page, ['.gx .gx-top', '.gx .gl-foot']);
    check(onScreen(sh, sh['.gx .gx-top']) && onScreen(sh, sh['.gx .gl-foot']), `${tag} Gauntlet stationer: the top bar and key legend are on screen`);
    await page.screenshot({ path: `.shots/ui-stationer-${tag}.png` });
    await page.close();
  }
}

await browser.close();
for (const e of errors) console.log(`PAGE ERROR ${e}`);
console.log(failures.length || errors.length ? `\n${failures.length} check(s) failed, ${errors.length} page error(s)` : '\nall layout checks passed');
process.exit(failures.length || errors.length ? 1 : 0);
