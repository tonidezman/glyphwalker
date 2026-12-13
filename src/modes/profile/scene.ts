/** The Profile: lifetime record, the adventure, belts and achievements, one tab at a time. */
import { checkAchievements, loadEarned, markSeen, toAchievement } from '../../achievements';
import { factsOf } from '../../achievements/facts';
import { ACHIEVEMENTS, progressOf } from '../../achievements/list';
import { readStores } from '../../achievements/stores';
import type { App } from '../../app';
import { audio } from '../../audio';
import type { Scene } from '../../core/game';
import { el } from '../../core/util';
import { getSettings } from '../../rules';
import { moveSel, profileHtml, TABS, type Badge, type ProfileView, type Tab } from './view';

const GLYPHS = ['*', '%', '"', '@', ':', '.', '~', '#', '?', '^', '$'];

/** Everything the Profile shows, read fresh (anything newly earned is stored first). */
export function snapshot(): Pick<ProfileView, 'facts' | 'badges'> {
  checkAchievements();
  const facts = factsOf(readStores());
  const book = loadEarned();
  const badges: Badge[] = ACHIEVEMENTS.map((a) => {
    const p = progressOf(a, facts);
    const earned = book.earned[a.id] ?? null;
    return { ...toAchievement(a, earned), have: p.have, need: p.need, fresh: earned !== null && earned > book.seen };
  });
  return { facts, badges };
}

export class ProfileScene implements Scene {
  private root = el('div', 'profile');
  private view: ProfileView;
  private pendingG = false;
  private opened = Date.now();
  private time = 0;
  private sparks: { x: number; y: number; s: number; ch: string }[] = [];

  constructor(private app: App) {
    const snap = snapshot();
    // open on the newest badge when something was earned since the last visit
    const fresh = snap.badges.findIndex((b) => b.fresh);
    this.view = { ...snap, tab: fresh >= 0 ? 'achievements' : 'record', sel: Math.max(0, fresh) };
    for (let i = 0; i < 40; i++) this.sparks.push({ x: Math.random(), y: Math.random(), s: Math.random(), ch: GLYPHS[i % GLYPHS.length] });
  }

  enter() {
    this.app.game.ui.appendChild(this.root);
    audio.music('title');
    this.draw();
  }

  exit() {
    this.root.remove();
    markSeen(this.opened);
  }

  private draw() {
    this.root.innerHTML = profileHtml(this.view);
    this.root.querySelector('.pf-cell.sel')?.scrollIntoView({ block: 'nearest' });
  }

  private setTab(tab: Tab) {
    if (tab === this.view.tab) return;
    audio.sfx('pageTurn');
    this.view = { ...this.view, tab };
    this.draw();
  }

  private stepTab(dir: 1 | -1) {
    const i = TABS.findIndex((t) => t.id === this.view.tab);
    this.setTab(TABS[(i + dir + TABS.length) % TABS.length].id);
  }

  key(tok: string, repeat = false) {
    const g = this.pendingG;
    this.pendingG = false;
    if (g && (tok === 't' || tok === 'T')) return this.stepTab(tok === 't' ? 1 : -1);
    if (tok === 'g') {
      this.pendingG = true;
      return;
    }
    if (repeat && !['h', 'j', 'k', 'l', '<Left>', '<Down>', '<Up>', '<Right>'].includes(tok)) return;
    if (tok === '<Tab>') return this.stepTab(1);
    if (/^[1-4]$/.test(tok)) return this.setTab(TABS[Number(tok) - 1].id);
    if (tok === 'q' || tok === '<Esc>') {
      audio.sfx('menuBack');
      if (!this.app.game.busy) this.app.title();
      return;
    }
    if (this.view.tab !== 'achievements') {
      // the other tabs are pages: j k scroll a long one on a small window
      const body = this.root.querySelector('.pf-body');
      if (body && (tok === 'j' || tok === 'k')) body.scrollBy({ top: (tok === 'j' ? 1 : -1) * 60 });
      return;
    }
    const sel = moveSel(this.view.badges, this.view.sel, tok);
    if (sel === this.view.sel) return;
    audio.sfx('menuMove');
    this.view = { ...this.view, sel };
    this.draw();
  }

  update(dt: number) {
    this.time += dt;
  }

  render(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#120f2a');
    grad.addColorStop(1, '#25193f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // faint glyphs twinkling in place (still when calm)
    const calm = getSettings().calm;
    ctx.font = `${Math.round(h / 30)}px "JetBrains Mono", monospace`;
    ctx.fillStyle = '#ffcd75';
    for (const s of this.sparks) {
      ctx.globalAlpha = 0.04 + s.s * 0.06 * (calm ? 1 : 0.6 + 0.4 * Math.sin(this.time * (0.6 + s.s) + s.x * 9));
      ctx.fillText(s.ch, s.x * w, s.y * h);
    }
    ctx.globalAlpha = 1;
  }
}
