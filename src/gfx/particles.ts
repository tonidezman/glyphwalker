import { getSettings } from '../rules';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  grav: number;
  drag: number;
  glow: boolean;
  wobble: number;
}

export type Emit = Partial<Omit<Particle, 'life'>> & { x: number; y: number; color: string; max: number };

/** Tiny world-space particle system. Coordinates are in art pixels. */
export class Particles {
  list: Particle[] = [];

  emit(e: Emit) {
    if (this.list.length > 900) return;
    this.list.push({
      vx: 0,
      vy: 0,
      size: 1,
      grav: 0,
      drag: 0,
      glow: false,
      wobble: 0,
      ...e,
      life: e.max,
    });
  }

  burst(x: number, y: number, n: number, colors: string[], opts: { speed?: number; life?: number; grav?: number; size?: number; glow?: boolean; up?: number } = {}) {
    // calm mode keeps a hint of every effect but drops the heavy showers
    if (getSettings().calm) n = Math.min(n, Math.ceil(n / 4));
    const speed = opts.speed ?? 40;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.35 + Math.random() * 0.65);
      this.emit({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - (opts.up ?? 0),
        color: colors[i % colors.length],
        max: (opts.life ?? 0.5) * (0.6 + Math.random() * 0.6),
        grav: opts.grav ?? 60,
        drag: 2.5,
        size: opts.size ?? 1,
        glow: opts.glow ?? false,
      });
    }
  }

  update(dt: number) {
    const l = this.list;
    for (let i = l.length - 1; i >= 0; i--) {
      const p = l[i];
      p.life -= dt;
      if (p.life <= 0) {
        l[i] = l[l.length - 1];
        l.pop();
        continue;
      }
      p.vy += p.grav * dt;
      if (p.drag) {
        const k = Math.max(0, 1 - p.drag * dt);
        p.vx *= k;
        p.vy *= k;
      }
      p.x += (p.vx + (p.wobble ? Math.sin(p.life * 3 + p.max * 9) * p.wobble : 0)) * dt;
      p.y += p.vy * dt;
    }
  }

  /** Draw with a camera offset (art px) and scale (device px per art px). */
  draw(ctx: CanvasRenderingContext2D, camX: number, camY: number, s: number, glowPass: boolean) {
    for (const p of this.list) {
      if (p.glow !== glowPass) continue;
      const t = p.life / p.max;
      ctx.globalAlpha = t < 0.3 ? t / 0.3 : t > 0.85 ? (1 - t) / 0.15 : 1;
      ctx.fillStyle = p.color;
      const sz = Math.max(1, Math.round(p.size * s));
      ctx.fillRect(Math.round((p.x - camX) * s), Math.round((p.y - camY) * s), sz, sz);
    }
    ctx.globalAlpha = 1;
  }

  clear() {
    this.list.length = 0;
  }
}
