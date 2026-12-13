import type { App } from '../app';
import { audio } from '../audio';
import type { Scene } from '../core/game';
import type { SaveData } from '../core/save';
import { el, esc, perfects } from '../core/util';
import { P } from '../gfx/spriteData';
import { sprite } from '../gfx/sprites';
import { HOLES } from '../golf/holes';
import { holesPlayed } from '../golf/progress';
import { DIFFICULTY_INFO, getSettings, setDifficulty } from '../rules';
import { SCROLLS } from '../world/content';
import { WorldScene } from '../world/scene';
import { secretTally } from '../world/survey';

/** Which ending plays: the king's fall opens Act II, the Archivist's closes it and the Overwriter's is the true one. */
export type EndingAct = 1 | 2 | 3;

export const endingAct = (save: Pick<SaveData, 'flags'>): EndingAct => (save.flags.includes('act3:done') ? 3 : save.flags.includes('act2:done') ? 2 : 1);

/**
 * The adventure's time played (the world keeps it in the save's tallies as `playMs`), as the Profile writes time
 * played: '7m', '1h 5m', and past twenty hours just the hours. An h:mm '0:07' would read as seven seconds, as the
 * Daily, the Gauntlet and golf write their times.
 */
export function playTime(save: Pick<SaveData, 'stats'>): string {
  // a save from an older build has none, and a damaged one may hold anything
  const ms: unknown = save.stats.playMs;
  const mins = Math.floor((typeof ms === 'number' && Number.isFinite(ms) && ms > 0 ? ms : 0) / 60_000);
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  return h >= 20 ? `${h}h` : `${h}h ${mins % 60}m`;
}

interface Spark {
  x: number;
  y: number;
  v: number;
  c: string;
  /** Act II's sparks are loose pages, drifting as they rise. */
  page: boolean;
  /** Act III's are letters going home to their lines. */
  glyph?: string;
}

/** The letters that rise at the true ending: every one the Overwriter deleted. */
const LETTERS = 'abcdefghijklmnopqrstuvwxyz.,;:()';

/** Shown when King Klik falls (Act I), when the Archivist does (Act II), and the Overwriter (Act III). Enter goes back to the world. */
export class EndingScene implements Scene {
  private root = el('div', 'ending');
  private time = 0;
  private sparks: Spark[] = [];
  /** Calm mode: fewer sparks, and they glow steadily instead of twinkling. */
  private calm = getSettings().calm;
  private act: EndingAct;

  constructor(private app: App, private save: SaveData) {
    this.act = endingAct(save);
    const n = this.calm ? 24 : 80;
    const colors = this.act === 3 ? [P.cyan, P.white, P.yellow, '#9ad0ff'] : this.act === 2 ? [P.white, P.cyan, P.yellow, '#d8d0ff'] : [P.yellow, P.cyan, P.white, P.pink];
    for (let i = 0; i < n; i++) {
      this.sparks.push({
        x: Math.random(),
        y: Math.random(),
        v: 0.02 + Math.random() * 0.05,
        c: colors[i % 4],
        page: this.act === 2 && i % 3 === 0,
        glyph: this.act === 3 && i % 2 === 0 ? LETTERS[i % LETTERS.length] : undefined,
      });
    }
  }

  enter() {
    this.app.game.ui.appendChild(this.root);
    audio.music('ending');
    audio.sfx('finale');
    this.root.classList.toggle('act2', this.act === 2);
    this.root.classList.toggle('act3', this.act === 3);
    this.root.innerHTML = this.act === 3 ? this.actThree() : this.act === 2 ? this.actTwo() : this.actOne();
    this.fit();
  }

  resize() {
    this.fit();
  }

  /**
   * Big text in a short window: a card too tall for the sky above the hero's hill gives up as much of the hill's
   * room as it needs (and stands in front of him), and one taller than the window is drawn smaller, footer and all
   * (nothing on it is typed into). Measured again once its fonts have surely arrived (see update).
   */
  private fit() {
    const card = this.root.querySelector<HTMLElement>('.e-inner');
    if (!card || typeof innerHeight !== 'number') return;
    card.style.marginBottom = '';
    card.style.zoom = '';
    const h = card.offsetHeight;
    const room = innerHeight - 16;
    // the card keeps 24vh below it for the hill (style.css)
    if (!h || h + innerHeight * 0.24 <= room) return;
    card.style.marginBottom = `${Math.max(0, Math.floor(room - h))}px`;
    if (h > room) card.style.zoom = String(Math.floor((room / h) * 1000) / 1000);
  }

  private stats(): string {
    const s = this.save.stats;
    // holes with a best on the adventure mode's tee (Club Rules rows not counted)
    const golf = holesPlayed();
    const pages = SCROLLS.filter((p) => p.keys.length > 0);
    const known = pages.filter((p) => this.save.scrolls.includes(p.id)).length;
    return `
        <div class="r-stats">
          <div><b>${s.keys}</b><span>keys pressed</span></div>
          <div><b>${s.battles}</b><span>${s.battles === 1 ? 'battle' : 'battles'}</span></div>
          <div><b>${s.crits}</b><span>${perfects(s.crits)}</span></div>
          <div><b>${playTime(this.save)}</b><span>play time</span></div>
          <div><b>${golf}/${HOLES.length}</b><span>golf holes</span></div>
          ${this.act >= 2 ? `<div><b>${known}/${pages.length}</b><span>grimoire pages</span></div>` : ''}
          ${this.act === 3 ? this.secrets() : ''}
        </div>`;
  }

  private secrets(): string {
    const t = secretTally(this.save);
    return `<div><b>${t.found}/${t.total}</b><span>secrets</span></div>`;
  }

  private mode(): string {
    const mode = DIFFICULTY_INFO[this.save.difficulty] ?? DIFFICULTY_INFO.medium;
    return `<div class="e-mode d-${this.save.difficulty}">Cleared on <b>${esc(mode.name)}</b></div>`;
  }

  private actOne(): string {
    return `
      <div class="e-inner">
        <div class="e-label">The Buffer is saved</div>
        <h1>:wq</h1>
        ${this.mode()}
        <p>King Klik's crown rolls across the courtyard and his mouse cord goes slack. All over the land, corrupted lines mend themselves.</p>
        <p>You never left the home row.</p>
        ${this.stats()}
        <p class="e-next">But behind the throne a seal has cracked, and stairs climb toward the scratch of a thousand quills. Klik only ever clicked. Somebody <em>wrote</em> those bugs.</p>
        <div class="card-foot"><kbd>⏎</kbd> climb the stairs <span class="gap"></span> <kbd>Esc</kbd> title</div>
      </div>`;
  }

  private actTwo(): string {
    return `
      <div class="e-inner">
        <div class="e-label">Every register is empty</div>
        <h1>:wqa</h1>
        ${this.mode()}
        <p>The Archivist lets go of the last yank it ever held. Marks, macros and registers flutter out of the Archive like loose pages and drift home to the scribes who wrote them.</p>
        <p>In the Scriptorium the quills start scratching again, and this time every copy comes out right.</p>
        ${this.stats()}
        <p class="e-next">But the Archivist only kept the copies. Under the deepest shelf of the stacks a seal has cracked, and stairs go down to the raw text beneath the world, where something is <em>deleting</em> it.</p>
        <div class="card-foot"><kbd>⏎</kbd> go down <span class="gap"></span> <kbd>Esc</kbd> title</div>
      </div>`;
  }

  private actThree(): string {
    return `
      <div class="e-inner">
        <div class="e-label">Every line is written</div>
        <h1>ZZ</h1>
        ${this.mode()}
        <p>The Overwriter's cursor blinks once, and goes out. The <code>:%d</code> it kept for the whole world is never typed.</p>
        <p>Up in the Buffer the lines it deleted come back one by one, the way the bridge came back for you: not rewritten, only undone.</p>
        <p>You were never faster than the Overwriter. You only remembered <kbd>u</kbd>.</p>
        ${this.stats()}
        <p class="dim">The Undertext stays open under the land, and every lectern remembers its room. Every secret still waits for the right rune, and the Arena, the Golf Dojo and the rest are on the title screen.</p>
        <div class="card-foot"><kbd>⏎</kbd> keep exploring <span class="gap"></span> <kbd>Esc</kbd> title</div>
      </div>`;
  }

  exit() {
    this.root.remove();
  }

  key(tok: string, repeat = false) {
    // a key still held from the last battle card must not skip the ending
    if (repeat || this.time <= 1.5) return;
    if (tok === '<CR>' || tok === ' ') {
      audio.sfx('menuSelect');
      // the adventure in hand goes on: storage may be blocked or full, and must never be read back as a new game
      setDifficulty(this.save.difficulty);
      this.app.game.go(new WorldScene(this.app, this.save), 'iris');
    } else if (tok === '<Esc>' || tok === 'q') {
      audio.sfx('menuBack');
      this.app.title();
    }
  }

  update(dt: number) {
    // the card's fonts load with it: measure it again once they have
    if (this.time < 1 && this.time + dt >= 1) this.fit();
    this.time += dt;
    for (const s of this.sparks) {
      s.y -= s.v * dt;
      if (s.y < -0.02) {
        s.y = 1.02;
        s.x = Math.random();
      }
    }
  }

  render(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    if (this.act === 3) {
      g.addColorStop(0, '#05060f');
      g.addColorStop(0.55, '#1a2448');
      g.addColorStop(1, '#3a6aa8');
    } else if (this.act === 2) {
      g.addColorStop(0, '#0e0e22');
      g.addColorStop(0.6, '#3a2a5a');
      g.addColorStop(1, '#8a6a9a');
    } else {
      g.addColorStop(0, '#1b1f4a');
      g.addColorStop(0.55, '#b1506a');
      g.addColorStop(1, '#ffcd75');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const px = Math.max(2, Math.round(h / 260));
    if (this.act === 3) this.ruled(ctx, w, h, px);
    ctx.globalCompositeOperation = 'lighter';
    ctx.font = `${px * 6}px "Press Start 2P", monospace`;
    ctx.textAlign = 'center';
    for (const s of this.sparks) {
      ctx.globalAlpha = this.calm ? 0.7 : 0.4 + 0.6 * Math.abs(Math.sin(this.time * 2 + s.x * 40));
      ctx.fillStyle = s.c;
      const sx = Math.round((s.x + (s.page && !this.calm ? Math.sin(this.time + s.y * 9) * 0.01 : 0)) * w);
      if (s.glyph) ctx.fillText(s.glyph, sx, Math.round(s.y * h));
      else if (s.page) ctx.fillRect(sx, Math.round(s.y * h), px * 2, px * 3);
      else ctx.fillRect(sx, Math.round(s.y * h), px, px);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    // the hero on a hill (and in Act II, the Scriptorium's tower behind)
    const step = px * 4;
    if (this.act === 2) this.tower(ctx, w, h, px);
    ctx.fillStyle = '#1a1c2c';
    for (let x = 0; x < w + step; x += step) {
      const y = h * 0.9 - Math.sin((x / w) * Math.PI) * h * 0.07;
      ctx.fillRect(x, Math.round(y / px) * px, step + 1, h);
    }
    ctx.imageSmoothingEnabled = false;
    const sp = sprite('heroUpA');
    const sc = Math.max(3, Math.round(h / 130));
    ctx.drawImage(sp, Math.round(w / 2 - (sp.width * sc) / 2), Math.round(h * 0.83 - sp.height * sc + Math.round(Math.sin(this.time * 2)) * sc), sp.width * sc, sp.height * sc);
  }

  /** The true ending's sky is a page: faint rules, and a cursor resting at the end of the last line. */
  private ruled(ctx: CanvasRenderingContext2D, w: number, h: number, px: number) {
    const gap = px * 14;
    ctx.fillStyle = 'rgba(115,239,247,0.08)';
    for (let y = gap; y < h * 0.86; y += gap) ctx.fillRect(0, Math.round(y), w, Math.max(1, px >> 1));
    const on = this.calm || Math.floor(this.time * 1.6) % 2 === 0;
    if (!on) return;
    ctx.fillStyle = 'rgba(244,244,244,0.7)';
    ctx.fillRect(Math.round(w * 0.72), Math.round(h * 0.86 - gap - px * 9), px * 5, px * 9);
  }

  /** A silhouette of the Scriptorium on the horizon, its windows lit again. */
  private tower(ctx: CanvasRenderingContext2D, w: number, h: number, px: number) {
    const base = Math.round(h * 0.86);
    const u = px * 6;
    const left = Math.round(w * 0.72);
    ctx.fillStyle = '#241c34';
    ctx.fillRect(left, base - u * 10, u * 4, u * 10);
    ctx.fillRect(left - u * 3, base - u * 5, u * 10, u * 5);
    ctx.fillRect(left + u, base - u * 12, u * 2, u * 2);
    ctx.fillStyle = P.yellow;
    for (let i = 0; i < 4; i++) {
      const lit = this.calm || Math.sin(this.time * 1.5 + i * 2) > -0.6;
      if (!lit) continue;
      ctx.fillRect(left + u + (i % 2) * u * 1.5, base - u * 9 + Math.floor(i / 2) * u * 3, px * 2, px * 3);
    }
  }
}
