import { ART_EXTENT, getSprite, getTintedSprite, GROUND_FRACTION } from '../art/sprites';
import { deployZone } from '../battle/battle';
import type { BattleState, Core, Fx, Projectile, Unit } from '../battle/types';
import { clamp, TAU } from '../core/math';
import { getCard } from '../data/cards';
import type { Camera } from './camera';

export const TEAM_COLOR = ['#5ec8ff', '#ff6f5c'] as const;
const GROUND_A = '#2d2740';
const GROUND_B = '#241f33';
const ROCK = '#463c58';
const ROCK_TOP = '#57496d';

export interface RenderOpts {
  armedCard: string | null;
  cursor: { x: number; y: number } | null;
  canPlace: boolean;
  /** Keeps the deploy zone lit even with no card armed — used by the tutorial. */
  highlightZone?: boolean;
  /** Wall-clock seconds, for animations that must keep moving while paused. */
  now: number;
  paused: boolean;
}

function dpr(): number {
  return Math.min(2, window.devicePixelRatio || 1);
}

// ---------------------------------------------------------------------------

export function render(
  ctx: CanvasRenderingContext2D,
  s: BattleState,
  cam: Camera,
  view: { w: number; h: number },
  opts: RenderOpts,
): void {
  ctx.save();
  ctx.clearRect(0, 0, view.w, view.h);

  const sky = ctx.createLinearGradient(0, 0, 0, view.h);
  sky.addColorStop(0, '#161226');
  sky.addColorStop(1, '#0d0a16');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, view.w, view.h);

  ctx.save();
  cam.apply(ctx);

  drawArena(ctx, s);
  if (opts.armedCard || opts.highlightZone) drawDeployZone(ctx, s, opts.now);
  drawObstacles(ctx, s);

  for (const f of s.fx) if (!f.overhead) drawFx(ctx, f);

  for (const core of s.cores) drawCore(ctx, core, opts.now);

  const ordered = s.units.slice().sort((a, b) => {
    const fa = a.stats.flying ? 1 : 0;
    const fb = b.stats.flying ? 1 : 0;
    return fa - fb || a.y - b.y;
  });
  for (const u of ordered) drawUnit(ctx, s, u, cam, opts.now);

  for (const p of s.projectiles) drawProjectile(ctx, p);

  for (const f of s.fx) if (f.overhead) drawFx(ctx, f);

  if (opts.armedCard && opts.cursor) drawGhost(ctx, opts.armedCard, opts.cursor, opts.canPlace, cam);

  ctx.restore();

  drawOffscreenMarkers(ctx, s, cam, view);
  ctx.restore();
}

// ---------------------------------------------------------------------------

function drawArena(ctx: CanvasRenderingContext2D, s: BattleState): void {
  const { w, h } = s.arena;
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, GROUND_A);
  g.addColorStop(1, GROUND_B);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= w; x += 80) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = 0; y <= h; y += 80) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();

  // Centre line
  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.setLineDash([14, 16]);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(w / 2, 0);
  ctx.lineTo(w / 2, h);
  ctx.stroke();
  ctx.setLineDash([]);

  // Team-tinted halves at the very edges
  for (const team of [0, 1] as const) {
    const grad = ctx.createLinearGradient(team === 0 ? 0 : w, 0, team === 0 ? 420 : w - 420, 0);
    grad.addColorStop(0, TEAM_COLOR[team] + '22');
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.fillRect(team === 0 ? 0 : w - 420, 0, 420, h);
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 5;
  ctx.strokeRect(0, 0, w, h);
}

function drawDeployZone(ctx: CanvasRenderingContext2D, s: BattleState, now: number): void {
  const zone = deployZone(s, 0);
  const pulse = 0.06 + Math.sin(now * 2.4) * 0.035;
  ctx.fillStyle = `rgba(94,200,255,${pulse.toFixed(3)})`;
  ctx.fillRect(zone.x0, 70, zone.x1 - zone.x0, s.arena.h - 140);
  ctx.strokeStyle = 'rgba(94,200,255,0.45)';
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 10]);
  ctx.lineDashOffset = -now * 22;
  ctx.strokeRect(zone.x0, 70, zone.x1 - zone.x0, s.arena.h - 140);
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;
}

function drawObstacles(ctx: CanvasRenderingContext2D, s: BattleState): void {
  for (const o of s.obstacles) {
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    ctx.ellipse(o.x + o.w / 2, o.y + o.h - 6, o.w * 0.58, o.h * 0.2, 0, 0, TAU);
    ctx.fill();

    ctx.fillStyle = ROCK;
    roundRect(ctx, o.x, o.y, o.w, o.h, 16);
    ctx.fill();
    ctx.fillStyle = ROCK_TOP;
    roundRect(ctx, o.x + 6, o.y + 5, o.w - 12, o.h * 0.52, 12);
    ctx.fill();

    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 3;
    roundRect(ctx, o.x, o.y, o.w, o.h, 16);
    ctx.stroke();

    // A couple of deterministic cracks so each rock reads differently.
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const sx = o.x + 18 + (o.seed % 23);
    ctx.moveTo(sx, o.y + 14);
    ctx.lineTo(sx + 16, o.y + o.h * 0.5);
    ctx.lineTo(sx - 8, o.y + o.h - 16);
    ctx.stroke();
  }
}

function drawCore(ctx: CanvasRenderingContext2D, core: Core, now: number): void {
  const color = TEAM_COLOR[core.team];
  const dead = core.hp <= 0;
  const pulse = 1 + Math.sin(now * 2.2 + core.team) * 0.05;

  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(core.x, core.y + core.radius * 0.5, core.radius * 1.25, core.radius * 0.42, 0, 0, TAU);
  ctx.fill();

  // pedestal
  ctx.fillStyle = '#3a3350';
  ctx.beginPath();
  ctx.moveTo(core.x - core.radius, core.y + core.radius * 0.45);
  ctx.lineTo(core.x - core.radius * 0.62, core.y - core.radius * 0.1);
  ctx.lineTo(core.x + core.radius * 0.62, core.y - core.radius * 0.1);
  ctx.lineTo(core.x + core.radius, core.y + core.radius * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 3;
  ctx.stroke();

  if (!dead) {
    ctx.save();
    ctx.translate(core.x, core.y - core.radius * 0.55);
    ctx.rotate(core.spin);
    ctx.shadowColor = color;
    ctx.shadowBlur = 26;
    ctx.fillStyle = color;
    const r = core.radius * 0.62 * pulse;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.66, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r * 0.66, 0);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.6);
    ctx.lineTo(r * 0.28, 0);
    ctx.lineTo(0, r * 0.4);
    ctx.lineTo(-r * 0.28, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // health arc
  const frac = clamp(core.hp / core.maxHp, 0, 1);
  ctx.lineWidth = 7;
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.arc(core.x, core.y - core.radius * 0.2, core.radius * 1.35, Math.PI * 0.75, Math.PI * 2.25);
  ctx.stroke();
  ctx.strokeStyle = dead ? '#555' : color;
  ctx.beginPath();
  ctx.arc(core.x, core.y - core.radius * 0.2, core.radius * 1.35, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * frac);
  ctx.stroke();

  if (core.flash > 0) {
    ctx.globalAlpha = core.flash;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(core.x, core.y - core.radius * 0.3, core.radius * 1.1, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------------------

function drawUnit(ctx: CanvasRenderingContext2D, s: BattleState, u: Unit, cam: Camera, now: number): void {
  const card = getCard(u.cardId);
  const deadT = u.alive ? 0 : clamp((s.time - u.deadAt) / 0.65, 0, 1);
  const alpha = u.alive ? 1 : 1 - deadT;
  if (alpha <= 0.02) return;

  const spawnT = clamp((s.time - u.spawnAt) / 0.3, 0, 1);
  const hover = u.stats.flying ? -18 - Math.sin(u.bob * 0.8) * 5 : 0;
  const bobY = u.stats.flying ? 0 : -Math.abs(Math.sin(u.bob)) * u.gait * 4;
  const lunge = u.swing > 0 ? Math.sin((1 - u.swing / 0.2) * Math.PI) * 10 : 0;
  const drawX = u.x + Math.cos(u.facing) * lunge;
  const drawY = u.y + hover + bobY + deadT * 8;

  // shadow
  ctx.globalAlpha = alpha * (u.stats.flying ? 0.2 : 0.36);
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.ellipse(u.x, u.y, u.stats.radius * (u.stats.flying ? 0.8 : 1.05), u.stats.radius * 0.4, 0, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;

  // team ring
  ctx.globalAlpha = alpha * 0.55;
  ctx.strokeStyle = TEAM_COLOR[u.team];
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(u.x, u.y, u.stats.radius * 1.05, u.stats.radius * 0.42, 0, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = 1;

  if (u.controlled) drawControlRing(ctx, u, now);

  const box = u.stats.drawSize * ART_EXTENT * (0.6 + 0.4 * spawnT);
  const px = box * cam.zoom * dpr();
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(drawX, drawY);
  if (!u.alive) ctx.rotate(deadT * 0.55 * (u.team === 0 ? -1 : 1));
  if (u.faceLeft) ctx.scale(-1, 1);
  ctx.drawImage(getSprite(u.cardId, px), -box / 2, -box * GROUND_FRACTION, box, box);

  if (u.flash > 0) {
    ctx.globalAlpha = alpha * clamp(u.flash * 4.5, 0, 0.9);
    ctx.drawImage(getTintedSprite(u.cardId, px, '#ffffff'), -box / 2, -box * GROUND_FRACTION, box, box);
  }
  ctx.restore();
  ctx.globalAlpha = 1;

  if (!u.alive) return;

  const headY = u.y + hover - u.stats.drawSize * 0.98;
  drawHealthBar(ctx, u, headY);
  drawStatusPips(ctx, u, headY - 11);
  if (u.controlled) drawControlChevron(ctx, u, headY - 26, now);

  // Ability-ready glint on the troop you are driving
  if (u.controlled && u.abilityTimer <= 0) {
    ctx.globalAlpha = 0.55 + Math.sin(now * 6) * 0.25;
    ctx.fillStyle = card.palette.accent;
    ctx.beginPath();
    ctx.arc(u.x + u.stats.radius * 1.15, headY + 6, 4, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawControlRing(ctx: CanvasRenderingContext2D, u: Unit, now: number): void {
  ctx.save();
  ctx.translate(u.x, u.y);
  ctx.scale(1, 0.4);
  ctx.rotate(now * 1.6);
  ctx.strokeStyle = '#7ee6ff';
  ctx.lineWidth = 4;
  ctx.setLineDash([12, 9]);
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.arc(0, 0, u.stats.radius * 1.45, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawControlChevron(ctx: CanvasRenderingContext2D, u: Unit, y: number, now: number): void {
  const bounce = Math.sin(now * 4) * 3;
  ctx.fillStyle = '#7ee6ff';
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(u.x, y + bounce + 9);
  ctx.lineTo(u.x - 9, y + bounce - 4);
  ctx.lineTo(u.x + 9, y + bounce - 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawHealthBar(ctx: CanvasRenderingContext2D, u: Unit, y: number): void {
  const w = Math.max(30, u.stats.radius * 2.5);
  const h = 6;
  const x = u.x - w / 2;
  const frac = clamp(u.hp / u.maxHp, 0, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  roundRect(ctx, x - 1.5, y - 1.5, w + 3, h + 3, 4);
  ctx.fill();
  ctx.fillStyle = '#1b1626';
  roundRect(ctx, x, y, w, h, 3);
  ctx.fill();
  ctx.fillStyle = u.team === 0 ? (frac > 0.35 ? '#66e08a' : '#ffb45c') : TEAM_COLOR[1];
  roundRect(ctx, x, y, Math.max(2, w * frac), h, 3);
  ctx.fill();
}

const PIP_COLORS: Record<string, string> = {
  slow: '#7fd8ee',
  root: '#8fce6a',
  burn: '#ff8a3d',
  haste: '#ff5f4d',
};

function drawStatusPips(ctx: CanvasRenderingContext2D, u: Unit, y: number): void {
  if (u.statuses.length === 0) return;
  const kinds = [...new Set(u.statuses.map((st) => st.kind))];
  const total = kinds.length * 10;
  kinds.forEach((k, i) => {
    ctx.fillStyle = PIP_COLORS[k] ?? '#fff';
    ctx.beginPath();
    ctx.arc(u.x - total / 2 + 5 + i * 10, y, 3.4, 0, TAU);
    ctx.fill();
  });
}

// ---------------------------------------------------------------------------

function drawProjectile(ctx: CanvasRenderingContext2D, p: Projectile): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.shadowColor = p.color;
  ctx.shadowBlur = p.kind === 'stone' ? 6 : 18;
  ctx.fillStyle = p.color;

  switch (p.kind) {
    case 'stone': {
      ctx.rotate(p.spin);
      ctx.beginPath();
      ctx.moveTo(-p.radius, 0);
      ctx.lineTo(0, -p.radius * 0.85);
      ctx.lineTo(p.radius, 0);
      ctx.lineTo(0, p.radius * 0.85);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'ice': {
      ctx.rotate(Math.atan2(p.vy, p.vx));
      ctx.beginPath();
      ctx.moveTo(p.radius * 1.6, 0);
      ctx.lineTo(0, -p.radius * 0.7);
      ctx.lineTo(-p.radius * 0.8, 0);
      ctx.lineTo(0, p.radius * 0.7);
      ctx.closePath();
      ctx.fill();
      break;
    }
    default: {
      const pulse = 1 + Math.sin(p.spin * 2) * 0.12;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius * pulse, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = '#fff6d8';
      ctx.beginPath();
      ctx.arc(-p.vx * 0.004, -p.vy * 0.004, p.radius * 0.45, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawFx(ctx: CanvasRenderingContext2D, f: Fx): void {
  const t = clamp(f.t / f.life, 0, 1);
  ctx.save();
  switch (f.kind) {
    case 'ring': {
      const r = f.size + (f.size2 - f.size) * t;
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = f.color;
      ctx.lineWidth = 4 * (1 - t) + 1;
      ctx.beginPath();
      ctx.ellipse(f.x, f.y, r, r * 0.45, 0, 0, TAU);
      ctx.stroke();
      break;
    }
    case 'shock': {
      const r = f.size + (f.size2 - f.size) * t;
      ctx.globalAlpha = (1 - t) * 0.9;
      ctx.strokeStyle = f.color;
      ctx.lineWidth = 12 * (1 - t) + 2;
      ctx.beginPath();
      ctx.ellipse(f.x, f.y, r, r * 0.42, 0, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = (1 - t) * 0.35;
      ctx.beginPath();
      ctx.ellipse(f.x, f.y, r * 0.6, r * 0.26, 0, 0, TAU);
      ctx.stroke();
      break;
    }
    case 'marker': {
      const r = f.size + (f.size2 - f.size) * t;
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = f.color;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(f.x, f.y, r, r * 0.45, 0, 0, TAU);
      ctx.stroke();
      break;
    }
    case 'burst': {
      const r = f.size + (f.size2 - f.size) * t;
      ctx.globalAlpha = (1 - t) * 0.85;
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.arc(f.x, f.y, r, 0, TAU);
      ctx.fill();
      break;
    }
    case 'spark':
    case 'flame': {
      ctx.globalAlpha = 1 - t;
      ctx.shadowColor = f.color;
      ctx.shadowBlur = 14;
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.size * (1 - t * 0.7), 0, TAU);
      ctx.fill();
      break;
    }
    case 'smoke': {
      ctx.globalAlpha = (1 - t) * 0.5;
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.size * (0.6 + t), 0, TAU);
      ctx.fill();
      break;
    }
    case 'slash': {
      ctx.globalAlpha = (1 - t) * 0.8;
      ctx.strokeStyle = f.color;
      ctx.lineWidth = 7 * (1 - t) + 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.size * 0.75, f.rot - f.size2, f.rot + f.size2);
      ctx.stroke();
      break;
    }
    case 'text': {
      ctx.globalAlpha = 1 - t * t;
      ctx.font = `700 ${f.size}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      break;
    }
  }
  ctx.restore();
}

function drawGhost(
  ctx: CanvasRenderingContext2D,
  cardId: string,
  cursor: { x: number; y: number },
  valid: boolean,
  cam: Camera,
): void {
  const card = getCard(cardId);
  const color = valid ? '#7ee6ff' : '#ff6f5c';
  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.setLineDash([9, 7]);
  ctx.beginPath();
  ctx.ellipse(cursor.x, cursor.y, card.stats.radius * 1.5, card.stats.radius * 0.62, 0, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);

  const box = card.stats.drawSize * ART_EXTENT;
  ctx.globalAlpha = valid ? 0.55 : 0.3;
  ctx.drawImage(
    getTintedSprite(cardId, box * cam.zoom * dpr(), color),
    cursor.x - box / 2,
    cursor.y - box * GROUND_FRACTION,
    box,
    box,
  );
  ctx.restore();
}

/** Little arrows at the screen edge for units you cannot currently see. */
function drawOffscreenMarkers(
  ctx: CanvasRenderingContext2D,
  s: BattleState,
  cam: Camera,
  view: { w: number; h: number },
): void {
  const pad = 26;
  let drawn = 0;
  for (const u of s.units) {
    if (!u.alive || drawn > 10) continue;
    const p = cam.worldToScreen(u.x, u.y);
    if (p.x > pad && p.x < view.w - pad && p.y > pad && p.y < view.h - pad) continue;
    const cx = clamp(p.x, pad, view.w - pad);
    const cy = clamp(p.y, pad, view.h - pad);
    const angle = Math.atan2(p.y - view.h / 2, p.x - view.w / 2);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = TEAM_COLOR[u.team];
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-7, -6);
    ctx.lineTo(-7, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    drawn++;
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------

export function drawMinimap(ctx: CanvasRenderingContext2D, s: BattleState, w: number, h: number): void {
  ctx.clearRect(0, 0, w, h);
  const sx = w / s.arena.w;
  const sy = h / s.arena.h;

  ctx.fillStyle = 'rgba(20,16,32,0.82)';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (const o of s.obstacles) ctx.fillRect(o.x * sx, o.y * sy, o.w * sx, o.h * sy);

  for (const core of s.cores) {
    ctx.fillStyle = TEAM_COLOR[core.team];
    ctx.globalAlpha = core.hp > 0 ? 1 : 0.3;
    ctx.beginPath();
    ctx.arc(core.x * sx, core.y * sy, 4.5, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  for (const u of s.units) {
    if (!u.alive) continue;
    ctx.fillStyle = u.controlled ? '#ffffff' : TEAM_COLOR[u.team];
    ctx.beginPath();
    ctx.arc(u.x * sx, u.y * sy, u.controlled ? 3.6 : 2.4, 0, TAU);
    ctx.fill();
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
