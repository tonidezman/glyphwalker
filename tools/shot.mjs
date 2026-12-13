#!/usr/bin/env node
/**
 * Drive the game in headless Chrome and take screenshots, so UI work can be checked without a human.
 *
 *   node tools/shot.mjs <url> <step> [<step> ...]
 *
 * Steps (each is one shell argument):
 *   wait:<ms>          pause
 *   key:<Name>         press one key (Playwright names: Enter, Escape, Backspace, Tab, Control+r, ...)
 *   down:<Name>        hold a key down (no system auto-repeat: the game repeats held keys itself)
 *   up:<Name>          let go of a held key
 *   type:<text>        type characters one by one (see delay)
 *   delay:<ms>         milliseconds between typed characters (default 110; the hero takes ~105ms per step)
 *   shot:<file.png>    save a screenshot
 *   text               print the visible text of the UI layer (#ui)
 *   eval:<js>          evaluate an expression in the page and print its JSON result (window.app is the App)
 *   size:<w>x<h>       resize the viewport (default 1280x800)
 *   clear              clear localStorage and reload
 *   reload             reload the page
 *
 * Every run starts with an empty profile (no saved game). Exit code is 1 if the page logged an error.
 *
 * Example (with `make dev` running): the title, then New Adventure's first step with Hard chosen, and its text:
 *   node tools/shot.mjs http://localhost:5173/ wait:800 shot:.shots/title.png key:Enter wait:600 type:l wait:300 shot:.shots/hard.png text
 */
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { chromium } from 'playwright-core';

const [url, ...steps] = process.argv.slice(2);
if (!url || !steps.length) {
  console.error('usage: node tools/shot.mjs <url> <step> [<step> ...]   (see the header of this file)');
  process.exit(2);
}

let delay = 110;
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});

try {
  await page.goto(url, { waitUntil: 'load' });
  for (const step of steps) {
    const i = step.indexOf(':');
    const op = i < 0 ? step : step.slice(0, i);
    const arg = i < 0 ? '' : step.slice(i + 1);
    switch (op) {
      case 'wait':
        await page.waitForTimeout(Number(arg));
        break;
      case 'key':
        await page.keyboard.press(arg);
        break;
      case 'down':
        await page.keyboard.down(arg);
        break;
      case 'up':
        await page.keyboard.up(arg);
        break;
      case 'type':
        await page.keyboard.type(arg, { delay });
        break;
      case 'delay':
        delay = Number(arg);
        break;
      case 'shot':
        mkdirSync(dirname(arg), { recursive: true });
        await page.screenshot({ path: arg });
        console.log(`saved ${arg}`);
        break;
      case 'text':
        console.log(await page.evaluate(() => document.getElementById('ui')?.innerText ?? ''));
        break;
      case 'eval':
        console.log('eval =>', JSON.stringify(await page.evaluate(arg)));
        break;
      case 'size': {
        const [w, h] = arg.split('x').map(Number);
        await page.setViewportSize({ width: w, height: h });
        break;
      }
      case 'clear':
        await page.evaluate(() => localStorage.clear());
        await page.reload({ waitUntil: 'load' });
        break;
      case 'reload':
        await page.reload({ waitUntil: 'load' });
        break;
      default:
        throw new Error(`unknown step "${step}"`);
    }
  }
} catch (e) {
  errors.push(`driver: ${e instanceof Error ? e.message : String(e)}`);
} finally {
  await browser.close();
}

if (errors.length) {
  console.log('PAGE ERRORS:');
  for (const e of errors) console.log('  ' + e);
}
process.exit(errors.length ? 1 : 0);
