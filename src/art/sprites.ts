import { getCard } from '../data/cards';
import { creatureArt } from './creatures';

/**
 * Local art space is x,y ∈ [-1, 1] but creatures deliberately overshoot
 * (horns, wings, tails), so the sprite canvas covers ±ART_EXTENT.
 */
export const ART_EXTENT = 1.25;

/** Where the ground line (local y = 1) sits within the sprite canvas, top-down. */
export const GROUND_FRACTION = (1 + ART_EXTENT) / (2 * ART_EXTENT); // 0.9

function makeCanvas(px: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  return { canvas, ctx };
}

function paint(cardId: string, px: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(px);
  const scale = px / (2 * ART_EXTENT);
  ctx.save();
  ctx.translate(px / 2, px / 2);
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.miterLimit = 2;
  creatureArt(cardId)(ctx, getCard(cardId).palette);
  ctx.restore();
  return canvas;
}

const spriteCache = new Map<string, HTMLCanvasElement>();

/** Snap requested pixel sizes into buckets so we re-rasterise rarely. */
export function bucketSize(px: number): number {
  return Math.max(32, Math.min(768, Math.round(px / 16) * 16));
}

export function getSprite(cardId: string, px: number): HTMLCanvasElement {
  const size = bucketSize(px);
  const key = `${cardId}|${size}`;
  let c = spriteCache.get(key);
  if (!c) {
    c = paint(cardId, size);
    spriteCache.set(key, c);
  }
  return c;
}

const tintCache = new Map<string, HTMLCanvasElement>();

/** Flat-coloured silhouette of a sprite — used for hit flashes and spawn/despawn wipes. */
export function getTintedSprite(cardId: string, px: number, color: string): HTMLCanvasElement {
  const size = bucketSize(px);
  const key = `${cardId}|${size}|${color}`;
  let c = tintCache.get(key);
  if (!c) {
    const base = getSprite(cardId, size);
    const { canvas, ctx } = makeCanvas(size);
    ctx.drawImage(base, 0, 0, size, size);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, size, size);
    c = canvas;
    if (tintCache.size > 160) tintCache.clear();
    tintCache.set(key, c);
  }
  return c;
}

const urlCache = new Map<string, string>();

/** Data URL of the creature portrait, for use as a CSS background or <img> src. */
export function getCardArtUrl(cardId: string, px = 320): string {
  const key = `${cardId}|${px}`;
  let url = urlCache.get(key);
  if (!url) {
    url = paint(cardId, px).toDataURL();
    urlCache.set(key, url);
  }
  return url;
}

/** Draws a creature directly into an existing context, centred on (x, y) with the given height. */
export function drawCreatureInto(
  ctx: CanvasRenderingContext2D,
  cardId: string,
  x: number,
  y: number,
  height: number,
): void {
  const box = height * ART_EXTENT;
  const sprite = getSprite(cardId, box * (window.devicePixelRatio || 1));
  ctx.drawImage(sprite, x - box / 2, y - box / 2, box, box);
}
