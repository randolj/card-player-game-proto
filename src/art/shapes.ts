export type Pt = [number, number];

/** Outline colour used across every creature so the roster reads as one set. */
export const INK = '#221a2c';

export function path(ctx: CanvasRenderingContext2D, pts: Pt[], close = true): void {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  if (close) ctx.closePath();
}

/** Catmull-Rom spline through the given points, emitted as cubic beziers. */
export function smoothPath(ctx: CanvasRenderingContext2D, pts: Pt[], close = true, tension = 0.5): void {
  const n = pts.length;
  if (n < 3) {
    path(ctx, pts, close);
    return;
  }
  const get = (i: number): Pt =>
    close ? pts[((i % n) + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];

  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  const segments = close ? n : n - 1;
  for (let i = 0; i < segments; i++) {
    const p0 = get(i - 1);
    const p1 = get(i);
    const p2 = get(i + 1);
    const p3 = get(i + 2);
    ctx.bezierCurveTo(
      p1[0] + ((p2[0] - p0[0]) * tension) / 3,
      p1[1] + ((p2[1] - p0[1]) * tension) / 3,
      p2[0] - ((p3[0] - p1[0]) * tension) / 3,
      p2[1] - ((p3[1] - p1[1]) * tension) / 3,
      p2[0],
      p2[1],
    );
  }
  if (close) ctx.closePath();
}

export function fill(ctx: CanvasRenderingContext2D, color: string): void {
  ctx.fillStyle = color;
  ctx.fill();
}

export function ink(ctx: CanvasRenderingContext2D, w = 0.05, color = INK): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

export function shape(ctx: CanvasRenderingContext2D, pts: Pt[], color: string, outline = 0.05): void {
  smoothPath(ctx, pts, true);
  fill(ctx, color);
  if (outline > 0) ink(ctx, outline);
}

export function ellipse(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rot = 0,
): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
}

export function blob(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
  rot = 0,
  outline = 0.05,
): void {
  ellipse(ctx, x, y, rx, ry, rot);
  fill(ctx, color);
  if (outline > 0) ink(ctx, outline);
}

/** Thick round-capped stroke through a point list — arms, legs, tails, necks. */
export function limb(
  ctx: CanvasRenderingContext2D,
  pts: Pt[],
  width: number,
  color: string,
  outline = 0.045,
): void {
  if (outline > 0) {
    smoothPath(ctx, pts, false);
    ctx.strokeStyle = INK;
    ctx.lineWidth = width + outline * 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  smoothPath(ctx, pts, false);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/** A glowing dot — eyes, runes, embers. */
export function spark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  glow = 0.18,
): void {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = glow * 100;
  ellipse(ctx, x, y, r, r);
  fill(ctx, color);
  ctx.restore();
}

/** Runs `draw` clipped to the current path — used for shading a body without re-tracing it. */
export function clipped(ctx: CanvasRenderingContext2D, draw: () => void): void {
  ctx.save();
  ctx.clip();
  draw();
  ctx.restore();
}

export function withAlpha(ctx: CanvasRenderingContext2D, a: number, draw: () => void): void {
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * a;
  draw();
  ctx.globalAlpha = prev;
}

/** Star / sparkle burst, used for legendary shimmer and impact flashes. */
export function star(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  points = 4,
  inner = 0.34,
): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * inner;
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}
