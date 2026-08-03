import { clamp, damp } from '../core/math';
import { controlledUnit } from '../battle/battle';
import type { BattleState } from '../battle/types';

/** World units we try to keep visible horizontally. */
const TARGET_VIEW_W = 1080;

export class Camera {
  x = 0;
  y = 0;
  zoom = 1;
  private shakeX = 0;
  private shakeY = 0;
  private snapNext = true;

  constructor(private viewW: number, private viewH: number) {}

  resize(w: number, h: number): void {
    this.viewW = w;
    this.viewH = h;
  }

  /** Jump straight to the focus point on the next update (battle start, control handoff). */
  snap(): void {
    this.snapNext = true;
  }

  update(s: BattleState, dt: number): void {
    this.zoom = clamp(this.viewW / TARGET_VIEW_W, 0.42, 1.45);

    const focus = this.focusPoint(s);
    // Look slightly ahead of the troop you are driving.
    const rate = this.snapNext ? Infinity : 6.5;
    if (this.snapNext) {
      this.x = focus.x;
      this.y = focus.y;
      this.snapNext = false;
    } else {
      this.x = damp(this.x, focus.x, rate, dt);
      this.y = damp(this.y, focus.y, rate, dt);
    }

    const halfW = this.viewW / (2 * this.zoom);
    const halfH = this.viewH / (2 * this.zoom);
    this.x = halfW * 2 >= s.arena.w ? s.arena.w / 2 : clamp(this.x, halfW, s.arena.w - halfW);
    this.y = halfH * 2 >= s.arena.h ? s.arena.h / 2 : clamp(this.y, halfH, s.arena.h - halfH);

    const amp = Math.min(1, s.shake) * 9;
    this.shakeX = (Math.random() - 0.5) * amp;
    this.shakeY = (Math.random() - 0.5) * amp;
  }

  private focusPoint(s: BattleState): { x: number; y: number } {
    const u = controlledUnit(s);
    if (u) {
      const lead = 42;
      return { x: u.x + Math.cos(u.facing) * lead, y: u.y + Math.sin(u.facing) * lead };
    }
    let sx = 0;
    let sy = 0;
    let n = 0;
    for (const o of s.units) {
      if (!o.alive || o.team !== 0) continue;
      sx += o.x;
      sy += o.y;
      n++;
    }
    if (n > 0) return { x: sx / n, y: sy / n };
    const core = s.cores[0];
    return { x: core.x + 220, y: core.y };
  }

  apply(ctx: CanvasRenderingContext2D): void {
    ctx.translate(this.viewW / 2 + this.shakeX, this.viewH / 2 + this.shakeY);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.x, -this.y);
  }

  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    return {
      x: (sx - this.viewW / 2) / this.zoom + this.x,
      y: (sy - this.viewH / 2) / this.zoom + this.y,
    };
  }

  worldToScreen(wx: number, wy: number): { x: number; y: number } {
    return {
      x: (wx - this.x) * this.zoom + this.viewW / 2,
      y: (wy - this.y) * this.zoom + this.viewH / 2,
    };
  }
}
