/** Canvas backdrops behind the mode screens: dawn for the Daily Kata, ink and candlelight for the Gauntlet. */
import { hash2 } from '../../core/util';

export type BackdropKind = 'dawn' | 'ink';

const GLYPHS = 'hjklwbe0$fFtT;.ciwdap';

export class Backdrop {
  private t = 0;

  constructor(readonly kind: BackdropKind) {}

  update(dt: number) {
    this.t += dt;
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, calm: boolean) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (this.kind === 'dawn') this.dawn(ctx, w, h, calm);
    else this.ink(ctx, w, h, calm);
  }

  private dawn(ctx: CanvasRenderingContext2D, w: number, h: number, calm: boolean) {
    const px = Math.max(2, Math.round(h / 300));
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.72);
    sky.addColorStop(0, '#171433');
    sky.addColorStop(0.55, '#4a2d5e');
    sky.addColorStop(0.85, '#c25b5b');
    sky.addColorStop(1, '#f0a35e');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    // the last stars of the night
    for (let i = 0; i < 70; i++) {
      const x = hash2(i, 1, 7) * w;
      const y = hash2(i, 2, 7) * h * 0.4;
      const tw = calm ? 0.5 : 0.35 + 0.65 * Math.abs(Math.sin(this.t * (0.3 + hash2(i, 3, 7)) + i));
      ctx.globalAlpha = tw * (1 - y / (h * 0.45));
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(x), Math.round(y), px, px);
    }
    ctx.globalAlpha = 1;
    // a striped morning sun, high in a corner the panels leave free
    const cx = w * 0.09;
    const cy = h * 0.095;
    const r = h * 0.05;
    ctx.fillStyle = '#ffcd75';
    for (let y = -r; y < r; y += px) {
      const band = Math.floor(((y + r) / (2 * r)) * 12);
      if (band >= 7 && band % 2 === 0) continue;
      const half = Math.sqrt(Math.max(0, r * r - y * y));
      ctx.fillRect(Math.round(cx - half), Math.round(cy + y), Math.round(half * 2), px);
    }
    // folded hills, far to near
    const hills = ['#5b3456', '#3e2547', '#281a36'];
    hills.forEach((col, i) => {
      ctx.fillStyle = col;
      const step = px * 4;
      for (let x = 0; x < w + step; x += step) {
        const wx = x / h + i * 2.3;
        const y = h * (0.66 + i * 0.08) - (Math.sin(wx * 1.7) + 0.6 * Math.sin(wx * 4.3 + i)) * h * 0.035;
        ctx.fillRect(x, Math.round(y / px) * px, step + 1, h);
      }
    });
    // glyphs drift up like embers
    if (calm) return;
    ctx.font = `${px * 7}px monospace`;
    for (let i = 0; i < 18; i++) {
      const speed = 0.012 + hash2(i, 4, 9) * 0.02;
      const y = (1 - ((hash2(i, 5, 9) + this.t * speed) % 1)) * h;
      const x = hash2(i, 6, 9) * w + Math.sin(this.t * 0.5 + i) * px * 6;
      ctx.globalAlpha = 0.12 + 0.18 * (y / h);
      ctx.fillStyle = '#ffe0b0';
      ctx.fillText(GLYPHS[i % GLYPHS.length], x, y);
    }
    ctx.globalAlpha = 1;
  }

  private ink(ctx: CanvasRenderingContext2D, w: number, h: number, calm: boolean) {
    const px = Math.max(2, Math.round(h / 300));
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#120f1c');
    g.addColorStop(1, '#1d1626');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // ruled lines and a margin, like a manuscript leaf seen in the dark
    ctx.fillStyle = 'rgba(115, 239, 247, 0.04)';
    for (let y = px * 18; y < h; y += px * 18) ctx.fillRect(0, y, w, px);
    ctx.fillStyle = 'rgba(224, 82, 108, 0.08)';
    ctx.fillRect(Math.round(w * 0.08), 0, px, h);
    ctx.fillRect(Math.round(w * 0.92), 0, px, h);
    // old blots
    for (let i = 0; i < 9; i++) {
      const x = hash2(i, 1, 3) * w;
      const y = hash2(i, 2, 3) * h;
      const r = (0.012 + hash2(i, 3, 3) * 0.03) * h;
      ctx.fillStyle = 'rgba(6, 5, 12, 0.55)';
      for (let k = 0; k < 5; k++) {
        const a = hash2(i, k, 4) * Math.PI * 2;
        const d = hash2(k, i, 5) * r;
        const s = Math.round((r * (0.5 + hash2(i, k, 6) * 0.6)) / px) * px;
        ctx.fillRect(Math.round((x + Math.cos(a) * d - s / 2) / px) * px, Math.round((y + Math.sin(a) * d - s / 2) / px) * px, s, s);
      }
    }
    // candlelight from below
    const flicker = calm ? 0 : Math.sin(this.t * 7.3) * 0.02 + Math.sin(this.t * 13.1) * 0.015;
    const glow = ctx.createRadialGradient(w * 0.5, h * 1.05, 0, w * 0.5, h * 1.05, h * (0.75 + flicker));
    glow.addColorStop(0, 'rgba(255, 190, 110, 0.22)');
    glow.addColorStop(1, 'rgba(255, 190, 110, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  }
}
