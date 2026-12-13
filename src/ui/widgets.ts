import { audio } from '../audio';
import { el, esc, rich } from '../core/util';
import { spriteUrl, type SpriteOpts } from '../gfx/sprites';
import { keyLabel } from '../vim/keys';
import { whereFound } from '../world/atlas';
import { SCROLLS, type Scroll } from '../world/content';
import { pageOf, type Region, type Tally } from '../world/survey';

/** Anything that temporarily takes over the keyboard. */
export interface Modal {
  el: HTMLElement;
  /** returns true when the modal has closed itself */
  key(tok: string): void;
  update?(dt: number): void;
  closed: boolean;
}

export function keycaps(tokens: string[], cls = ''): string {
  return tokens.map((t) => `<kbd class="${cls}">${esc(keyLabel(t))}</kbd>`).join('');
}

/** A coach tip with its keys as keycaps: `jjjj: try 4j` shows both runs of keys as keys. */
export function tipHtml(tip: string): string {
  const m = /^(.+?): try (.+)$/.exec(tip);
  if (!m) return esc(tip);
  const keys = (s: string) => `<kbd>${esc(s)}</kbd>`;
  const what = /^\d+ keys, par \d+$/.test(m[1]) ? esc(m[1]) : m[1].endsWith(' twice') ? `${keys(m[1].slice(0, -6))} twice` : keys(m[1]);
  // a note after the keys ("try s (substitute a character)") is prose, not part of the keycap
  const note = /^(.*?)( \([^()]*\))$/.exec(m[2]);
  return `${what}: try ${keys(note ? note[1] : m[2])}${note ? esc(note[2]) : ''}`;
}

/* ---------- toasts ---------- */

export class Toasts {
  readonly el = el('div', 'toasts');
  private last = '';
  private lastAt = 0;

  /** Game text: it is escaped, and `backticks` become keycaps, *stars* emphasis. */
  show(text: string, ms = 2600) {
    this.html(rich(text), ms);
  }

  /** Markup built by the caller, who has escaped whatever came from the player (a recorded dance, say). */
  html(html: string, ms = 2600) {
    const now = performance.now();
    if (html === this.last && now - this.lastAt < 1500) return;
    this.last = html;
    this.lastAt = now;
    const t = el('div', 'toast', html);
    this.el.appendChild(t);
    while (this.el.children.length > 3) this.el.firstElementChild!.remove();
    setTimeout(() => t.classList.add('out'), ms);
    setTimeout(() => t.remove(), ms + 400);
  }
}

/* ---------- dialogue ---------- */

export class DialogBox implements Modal {
  readonly el = el('div', 'dialog');
  closed = false;
  private textEl: HTMLElement;
  private nextEl: HTMLElement;
  private chars: HTMLElement[] = [];
  private shown = 0;
  private acc = 0;
  private page = 0;
  private age = 0;
  private repeat: string[] | null;
  private againEl: HTMLElement | null = null;

  /** `opts.repeat`: lines that `.` swaps in (an NPC's full lesson behind a short reminder). */
  constructor(
    speaker: string,
    private lines: string[],
    portrait: { sprite: string; opts?: SpriteOpts } | null,
    private onDone: () => void,
    opts: { repeat?: string[] } = {},
  ) {
    this.repeat = opts.repeat ?? null;
    if (portrait) {
      const p = el('div', 'portrait');
      const img = el('img');
      img.src = spriteUrl(portrait.sprite, 6, portrait.opts);
      p.appendChild(img);
      this.el.appendChild(p);
    }
    const body = el('div', 'body');
    if (speaker) body.appendChild(el('div', 'speaker', esc(speaker)));
    this.textEl = el('div', 'text');
    body.appendChild(this.textEl);
    this.el.appendChild(body);
    if (this.repeat) {
      this.againEl = el('div', 'again', '<kbd>.</kbd> the whole lesson again');
      this.el.appendChild(this.againEl);
    }
    this.nextEl = el('div', 'next', '<kbd>⏎</kbd>');
    this.el.appendChild(this.nextEl);
    this.setPage(0);
  }

  private setPage(i: number) {
    this.page = i;
    this.textEl.innerHTML = rich(this.lines[i]);
    // wrap every character so text can be revealed without reflowing
    this.chars = [];
    const walk = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const frag = document.createDocumentFragment();
        for (const ch of node.textContent ?? '') {
          const s = el('span', 'ch');
          s.textContent = ch;
          frag.appendChild(s);
          this.chars.push(s);
        }
        node.parentNode!.replaceChild(frag, node);
      } else {
        Array.from(node.childNodes).forEach(walk);
      }
    };
    walk(this.textEl);
    this.textEl.querySelectorAll('kbd').forEach((k) => k.classList.add('pending'));
    this.shown = 0;
    this.acc = 0;
    this.nextEl.classList.remove('ready');
  }

  private reveal(n: number) {
    while (this.shown < n && this.shown < this.chars.length) {
      const c = this.chars[this.shown++];
      c.classList.add('on');
      const kbd = c.closest('kbd');
      if (kbd) kbd.classList.remove('pending');
    }
    if (this.shown >= this.chars.length) this.nextEl.classList.add('ready');
  }

  update(dt: number) {
    this.age += dt;
    if (this.shown >= this.chars.length) return;
    this.acc += dt * 58;
    const n = Math.floor(this.acc);
    if (n > 0) {
      this.acc -= n;
      this.reveal(this.shown + n);
      audio.sfx('dialogBlip');
    }
  }

  key(tok: string) {
    if (this.age < 0.35) return;
    // `.` repeats, as in Normal mode: here it replays the full lesson
    if (tok === '.' && this.repeat) {
      this.lines = this.repeat;
      this.repeat = null;
      this.againEl?.remove();
      audio.sfx('dialogNext');
      this.setPage(0);
      return;
    }
    // Only Return and Space advance: the walking keys (and a reflexive Esc) must not skip a lesson unread.
    if (tok !== '<CR>' && tok !== ' ') return;
    if (this.shown < this.chars.length) {
      this.reveal(this.chars.length);
      return;
    }
    if (this.page + 1 < this.lines.length) {
      audio.sfx('dialogNext');
      this.setPage(this.page + 1);
    } else {
      audio.sfx('dialogNext');
      this.closed = true;
      this.el.remove();
      this.onDone();
    }
  }
}

/* ---------- "you found a thing" card ---------- */

export class Card implements Modal {
  readonly el = el('div', 'card-wrap');
  closed = false;
  private age = 0;
  /** The card has been laid out and looked at: does its key table need scrolling? */
  private measured = false;

  constructor(scroll: Scroll, private onDone: () => void) {
    const label = scroll.id === 'heart' ? 'A secret!' : scroll.kind === 'rune' ? 'New rune found' : 'New scroll learned';
    const big =
      scroll.id === 'heart'
        ? `<img class="card-heart" src="${spriteUrl('heartFull', 10)}">`
        : scroll.keys
            .slice(0, scroll.kind === 'rune' ? 3 : 0)
            .filter(([k]) => k.length <= 2)
            .map(([k]) => `<kbd class="huge">${esc(k)}</kbd>`)
            .join('');
    this.el.innerHTML = `
      <div class="card ${scroll.kind}">
        <div class="card-rays"></div>
        <div class="card-label">${label}</div>
        ${big ? `<div class="card-big">${big}</div>` : ''}
        <h2>${esc(scroll.title)}</h2>
        <p>${rich(scroll.blurb)}</p>
        ${scroll.keys.length ? `<div class="card-keys">${keyTable(scroll)}</div>` : ''}
        <div class="card-foot"><kbd>⏎</kbd> continue<span class="more"><span class="gap"></span><kbd>j</kbd><kbd>k</kbd> more keys</span></div>
      </div>`;
  }

  update(dt: number) {
    this.age += dt;
    if (this.measured) return;
    // big text in a short window caps the card (world.css): then its key table scrolls, and the footer says how
    this.measured = true;
    const keys = this.el.querySelector('.card-keys');
    if (keys && keys.scrollHeight > keys.clientHeight + 1) this.el.classList.add('scrolls');
  }

  key(tok: string) {
    if (this.age < 0.5) return; // don't let a queued keystroke skip the card
    const dir = tok === 'j' || tok === '<Down>' ? 1 : tok === 'k' || tok === '<Up>' ? -1 : 0;
    if (dir) {
      const keys = this.el.querySelector('.card-keys');
      keys?.scrollBy({ top: (dir * keys.clientHeight) / 3 });
      return;
    }
    if (tok !== '<CR>' && tok !== ' ') return;
    audio.sfx('menuSelect');
    this.closed = true;
    this.el.remove();
    this.onDone();
  }
}

function keyTable(s: Scroll): string {
  if (!s.keys.length) return '';
  return `<table class="keys">${s.keys
    .map(
      ([k, d]) =>
        `<tr><td>${k
          .split(/\s+/)
          .map((p) => `<kbd>${esc(p)}</kbd>`)
          .join(' ')}</td><td>${esc(d)}</td></tr>`,
    )
    .join('')}</table>`;
}

/* ---------- the grimoire (:help) ---------- */

/** Vim's scroll keys move the grimoire's open page: half a screen (Ctrl-d, Ctrl-u) or about a line (Ctrl-e, Ctrl-y). */
const PAGE_SCROLL: Record<string, number> = { '<C-d>': 0.5, '<C-u>': -0.5, '<C-e>': 0.1, '<C-y>': -0.1 };

export class Grimoire implements Modal {
  readonly el = el('div', 'grimoire-wrap');
  closed = false;
  private idx = 0;
  /** The open page has been looked at since it was drawn: does it need scrolling? */
  private measured = false;
  private known: Scroll[];
  private missing: Scroll[];

  /** `secrets`: how many of the land's secrets have been found, for the running line under the title. */
  constructor(
    scrolls: string[],
    private onDone: () => void,
    private secrets?: Tally,
  ) {
    const pages = SCROLLS.filter((s) => s.id !== 'heart');
    this.known = pages.filter((s) => scrolls.includes(s.id));
    this.missing = pages.filter((s) => !scrolls.includes(s.id));
    this.render();
  }

  private render() {
    const s = this.known[this.idx];
    const total = this.known.length + this.missing.length;
    // a missing page shows only its kind and the region to search: no title, no keys
    const missing = this.missing
      .map((m) => {
        const where = whereFound(m.id);
        return `<li class="locked"><span class="dot ${m.kind}"></span><span class="q">? ? ?</span>${where ? `<span class="where">${esc(where)}</span>` : ''}</li>`;
      })
      .join('');
    this.el.innerHTML = `
      <div class="grimoire">
        <div class="g-head"><span>Grimoire</span><span class="dim">${this.known.length} / ${total} pages</span></div>
        ${this.secrets ? `<div class="g-secrets">Secrets found <b>${this.secrets.found}</b> / ${this.secrets.total}<span class="dim">:map shows where</span></div>` : ''}
        <div class="g-cols">
          <ul class="g-list">
            ${this.known
              .map((k, i) => `<li class="${i === this.idx ? 'sel' : ''}"><span class="dot ${k.kind}"></span>${esc(k.title)}</li>`)
              .join('')}
            ${missing}
          </ul>
          <div class="g-page">
            <div class="g-kind">${s.kind === 'rune' ? 'Rune · works in the world' : 'Scroll · for battles and shrines'}</div>
            <h2>${esc(s.title)}</h2>
            <p>${rich(s.blurb)}</p>
            ${keyTable(s)}
          </div>
        </div>
        <div class="g-foot"><kbd>j</kbd><kbd>k</kbd> turn pages <span class="gap"></span><span class="more">${keycaps(['<C-d>', '<C-u>'])} scroll the page <span class="gap"></span></span><kbd>q</kbd> close</div>
      </div>`;
    // with both acts' pages the list scrolls: keep the open page in view
    this.el.querySelector('.g-list li.sel')?.scrollIntoView({ block: 'nearest' });
    this.measured = false;
  }

  update() {
    if (this.measured) return;
    // big text in a short window caps the grimoire (world.css): a page taller than its room scrolls, as Vim's do,
    // and the footer says how (measured once the page is on screen)
    this.measured = true;
    const page = this.el.querySelector('.g-page');
    this.el.classList.toggle('scrolls', !!page && page.scrollHeight > page.clientHeight + 1);
  }

  key(tok: string) {
    const was = this.idx;
    const scroll = PAGE_SCROLL[tok];
    if (scroll) {
      const page = this.el.querySelector('.g-page');
      page?.scrollBy({ top: scroll * page.clientHeight });
      return;
    }
    if (tok === 'j' || tok === '<Down>') {
      this.idx = Math.min(this.known.length - 1, this.idx + 1);
    } else if (tok === 'k' || tok === '<Up>') {
      this.idx = Math.max(0, this.idx - 1);
    } else if (tok === 'G') {
      this.idx = this.known.length - 1;
    } else if (tok === 'g') {
      this.idx = 0;
    } else if (tok === 'q' || tok === '<Esc>' || tok === '<CR>') {
      audio.sfx('menuBack');
      this.closed = true;
      this.el.remove();
      this.onDone();
      return;
    }
    if (this.idx !== was) {
      audio.sfx('pageTurn');
      this.render();
    }
  }
}

/* ---------- the world map (:map) and the region list (:ls) ---------- */

/**
 * Every region on one page, laid out the way the roads run: what is done in each (chests, secrets,
 * wardens, shrines) and where the hero stands. A region not yet visited is only a `?`. `:ls` opens the
 * same page as a list, the way Vim lists its buffers; Tab switches between the two.
 */
export class WorldMap implements Modal {
  readonly el = el('div', 'worldmap-wrap');
  closed = false;
  private age = 0;
  /** The list's scroll has been set for the page on screen (see update). */
  private placed = false;

  constructor(
    private regions: Region[],
    private view: 'map' | 'list',
    private onDone: () => void,
  ) {
    this.render();
  }

  private render() {
    const secrets = this.regions.reduce((n, r) => n + r.secrets.found, 0);
    const total = this.regions.reduce((n, r) => n + r.secrets.total, 0);
    const title = this.page() === 'undertext' ? 'The Undertext' : 'The Buffer';
    this.el.innerHTML = `
      <div class="worldmap ${this.view}">
        <div class="g-head"><span>${this.view === 'map' ? title : ':ls'}</span><span class="dim">secrets found ${secrets} / ${total}</span></div>
        ${this.view === 'map' ? this.field() : this.list()}
        <div class="g-foot"><kbd>Tab</kbd> ${this.view === 'map' ? 'list' : 'map'} <span class="gap"></span><span class="more"><kbd>j</kbd><kbd>k</kbd> scroll <span class="gap"></span></span><kbd>q</kbd> close</div>
      </div>`;
    this.placed = false;
  }

  /** The page the hero is on: the Buffer above, or the Undertext beneath it. */
  private page(): 'buffer' | 'undertext' {
    const here = this.regions.find((r) => r.here);
    return here ? pageOf(here.id) : 'buffer';
  }

  private field(): string {
    const page = this.page();
    const shown = this.regions.filter((r) => pageOf(r.id) === page);
    const left = Math.min(...shown.map((r) => r.at[0]));
    const top = Math.min(...shown.map((r) => r.at[1]));
    const at = (r: Region): [number, number] => [r.at[0] - left, r.at[1] - top];
    const cols = Math.max(...shown.map((r) => at(r)[0])) + 1;
    const rows = Math.max(...shown.map((r) => at(r)[1])) + 1;
    const byId = new Map(shown.map((r) => [r.id, r]));
    const lines: string[] = [];
    const drawn = new Set<string>();
    for (const r of shown) {
      for (const id of r.links) {
        const o = byId.get(id);
        const road = [r.id, id].sort().join('|');
        // each road once, and only roads with a known end (the stairs to the other page are not drawn)
        if (!o || drawn.has(road) || (!r.visited && !o.visited)) continue;
        drawn.add(road);
        const [x1, y1] = at(r);
        const [x2, y2] = at(o);
        lines.push(`<line x1="${x1 + 0.5}" y1="${y1 + 0.5}" x2="${x2 + 0.5}" y2="${y2 + 0.5}" />`);
      }
    }
    const boxes = shown.map((r) => {
      const [cx, cy] = at(r);
      const pos = `left:${(cx / cols) * 100}%;top:${(cy / rows) * 100}%;width:${100 / cols}%;height:${100 / rows}%`;
      if (!r.visited) return `<div class="wm-region unseen" style="${pos}"><div class="wm-box"><span class="q">?</span></div></div>`;
      return `<div class="wm-region act${r.act}${r.here ? ' here' : ''}" style="${pos}"><div class="wm-box">
          <div class="wm-name">${r.here ? `<img class="wm-you" src="${spriteUrl('heroDownA', 2)}" alt="">` : ''}${esc(r.name)}</div>
          <div class="wm-stats">${this.chips(r)}</div>
        </div></div>`;
    });
    return `<div class="wm-field" style="aspect-ratio:${cols * 2.2} / ${rows}">
        <svg class="wm-roads" viewBox="0 0 ${cols} ${rows}" preserveAspectRatio="none">${lines.join('')}</svg>
        ${boxes.join('')}
      </div>`;
  }

  /** Done out of total, with an icon; a region with none of a thing shows no chip for it. */
  private chips(r: Region): string {
    const chip = (icon: string, t: Tally, what: string) =>
      t.total ? `<span class="chip${t.found === t.total ? ' done' : ''}" title="${what}">${icon}${t.found}/${t.total}</span>` : '';
    const img = (name: string) => `<img src="${spriteUrl(name, 1)}" alt="">`;
    return chip(img('chest'), r.chests, 'chests') + chip('<b class="sq">?</b>', r.secrets, 'secrets') + chip(img('seal'), r.wardens, 'wardens') + chip(img('shrine'), r.shrines, 'shrines');
  }

  private list(): string {
    const cell = (t: Tally) => (t.total ? `${t.found}/${t.total}` : '-');
    const rows = this.regions.map((r, i) => {
      const n = `<td class="n">${i + 1}</td><td class="f">${r.here ? '%a' : ''}</td>`;
      if (!r.visited) return `<tr class="unseen">${n}<td class="name">?</td><td colspan="4"></td></tr>`;
      return `<tr class="${r.here ? 'here' : ''}">${n}<td class="name">"${esc(r.name)}"</td><td>${cell(r.chests)}</td><td>${cell(r.secrets)}</td><td>${cell(r.wardens)}</td><td>${cell(r.shrines)}</td></tr>`;
    });
    return `<div class="wm-ls-wrap"><table class="wm-ls"><tr class="h"><td></td><td></td><td></td><td>chests</td><td>secrets</td><td>wardens</td><td>shrines</td></tr>${rows.join('')}</table></div>`;
  }

  /** The list, when it is on screen: every region of three acts outgrows big text in a short window, so it scrolls. */
  private scroller(): HTMLElement | null {
    return this.view === 'list' ? this.el.querySelector<HTMLElement>('.wm-ls-wrap') : null;
  }

  update(dt: number) {
    this.age += dt;
    if (this.placed) return;
    // once the page is on screen: keep the hero's region in view, and name the scroll keys only when they scroll
    this.placed = true;
    const box = this.scroller();
    box?.querySelector('tr.here')?.scrollIntoView({ block: 'nearest' });
    this.el.classList.toggle('scrolls', !!box && box.scrollHeight > box.clientHeight + 1);
  }

  key(tok: string) {
    if (this.age < 0.2) return;
    const box = this.scroller();
    if (tok === '<Tab>') {
      this.view = this.view === 'map' ? 'list' : 'map';
      audio.sfx('menuMove');
      this.render();
    } else if (box && (tok === 'j' || tok === 'k' || tok === '<C-d>' || tok === '<C-u>')) {
      const row = box.querySelector('tr')?.getBoundingClientRect().height ?? 24;
      const step = tok === 'j' || tok === 'k' ? row : box.clientHeight / 2;
      box.scrollTop += tok === 'j' || tok === '<C-d>' ? step : -step;
    } else if (tok === 'q' || tok === '<Esc>' || tok === '<CR>') {
      audio.sfx('menuBack');
      this.closed = true;
      this.el.remove();
      this.onDone();
    }
  }
}
