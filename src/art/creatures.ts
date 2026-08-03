import type { Palette } from '../data/cards';
import { blob, clipped, ellipse, fill, ink, INK, limb, path, shape, smoothPath, spark, star, withAlpha } from './shapes';

/**
 * Every creature is drawn in local space x,y ∈ [-1, 1], facing RIGHT (+x),
 * with its feet on the ground line y = 1. The same function paints the card
 * portrait and the battle sprite, so a card always looks like what it summons.
 */
export type CreatureArt = (ctx: CanvasRenderingContext2D, p: Palette) => void;

// ---------------------------------------------------------------------------

const goblin: CreatureArt = (ctx, p) => {
  limb(ctx, [[-0.06, 0.34], [-0.2, 0.66], [-0.32, 0.92]], 0.14, p.shade);
  limb(ctx, [[-0.02, -0.02], [-0.3, 0.14], [-0.4, 0.4]], 0.12, p.shade);

  // ears
  shape(ctx, [[-0.18, -0.56], [-0.66, -0.9], [-0.56, -0.48], [-0.22, -0.36]], p.shade);
  shape(ctx, [[-0.1, -0.62], [-0.5, -1.0], [-0.34, -0.5], [-0.12, -0.42]], p.base);

  // torso
  shape(ctx, [[-0.26, 0.46], [-0.34, 0.06], [-0.2, -0.24], [0.14, -0.28], [0.32, -0.02], [0.3, 0.44]], p.base);

  // loincloth
  path(ctx, [[-0.3, 0.24], [0.32, 0.22], [0.24, 0.56], [-0.26, 0.58]]);
  fill(ctx, p.accent);
  ink(ctx, 0.04);

  // front leg + foot
  limb(ctx, [[0.1, 0.4], [0.06, 0.7], [0.12, 0.92]], 0.16, p.base);
  blob(ctx, 0.2, 0.94, 0.15, 0.07, p.base, 0, 0.04);

  // head
  blob(ctx, 0.08, -0.5, 0.34, 0.31, p.base);
  shape(ctx, [[0.3, -0.52], [0.52, -0.42], [0.28, -0.32]], p.base, 0.04);

  spark(ctx, 0.2, -0.56, 0.06, p.eye, 0.2);
  path(ctx, [[0.06, -0.66], [0.3, -0.6]]);
  ink(ctx, 0.05);

  // grin
  ctx.beginPath();
  ctx.moveTo(0.02, -0.36);
  ctx.lineTo(0.34, -0.38);
  ctx.lineTo(0.28, -0.28);
  ctx.lineTo(0.22, -0.36);
  ctx.lineTo(0.16, -0.27);
  ctx.lineTo(0.1, -0.36);
  ctx.closePath();
  fill(ctx, '#f6f1e4');

  // sword arm
  limb(ctx, [[0.18, -0.06], [0.46, 0.02], [0.62, -0.12]], 0.12, p.base);
  shape(ctx, [[0.56, -0.16], [0.9, -0.62], [0.78, -0.02], [0.62, -0.02]], p.trim, 0.04);
  path(ctx, [[0.5, -0.02], [0.74, -0.16]]);
  ink(ctx, 0.07, p.shade);
};

// ---------------------------------------------------------------------------

const kobold: CreatureArt = (ctx, p) => {
  // tail
  limb(ctx, [[-0.2, 0.3], [-0.62, 0.42], [-0.86, 0.14]], 0.11, p.shade);
  limb(ctx, [[-0.04, 0.36], [-0.22, 0.66], [-0.34, 0.9]], 0.13, p.shade);

  shape(ctx, [[-0.24, 0.44], [-0.3, 0.02], [-0.14, -0.26], [0.14, -0.26], [0.3, 0.04], [0.26, 0.44]], p.base);

  // belly plates
  smoothPath(ctx, [[-0.04, 0.42], [0.2, 0.2], [0.2, -0.08], [0.0, -0.22], [-0.06, 0.1]], true);
  fill(ctx, p.trim);

  limb(ctx, [[0.08, 0.4], [0.06, 0.7], [0.14, 0.9]], 0.15, p.base);
  blob(ctx, 0.22, 0.93, 0.15, 0.07, p.base, 0, 0.04);

  // head with snout
  shape(ctx, [[-0.18, -0.42], [-0.04, -0.72], [0.24, -0.72], [0.44, -0.56], [0.62, -0.46], [0.4, -0.34], [0.1, -0.3]], p.base);
  // horn frill
  shape(ctx, [[-0.12, -0.56], [-0.5, -0.86], [-0.44, -0.44], [-0.16, -0.4]], p.accent, 0.04);
  spark(ctx, 0.24, -0.56, 0.055, p.eye, 0.18);
  path(ctx, [[0.42, -0.44], [0.56, -0.46]]);
  ink(ctx, 0.035, INK);

  // sling arm, whipping overhead
  limb(ctx, [[0.14, -0.1], [0.4, -0.3], [0.5, -0.62]], 0.1, p.base);
  limb(ctx, [[0.5, -0.62], [0.28, -0.9], [-0.06, -0.86]], 0.035, p.trim, 0.02);
  blob(ctx, -0.14, -0.82, 0.1, 0.09, p.accent, 0, 0.04);
};

// ---------------------------------------------------------------------------

const firebeetle: CreatureArt = (ctx, p) => {
  const legs: [number, number][][] = [
    [[-0.3, 0.2], [-0.52, 0.56], [-0.66, 0.9]],
    [[-0.02, 0.26], [-0.12, 0.6], [-0.2, 0.92]],
    [[0.26, 0.22], [0.34, 0.58], [0.3, 0.92]],
  ];
  for (const l of legs) {
    limb(ctx, l as [number, number][], 0.08, p.trim, 0.035);
    limb(ctx, [[l[0][0] + 0.06, l[0][1] - 0.06], [l[1][0] + 0.16, l[1][1] - 0.08], [l[2][0] + 0.2, l[2][1] - 0.04]], 0.07, p.shade, 0.03);
  }

  // carapace
  shape(ctx, [[-0.72, 0.1], [-0.5, -0.42], [0.02, -0.6], [0.48, -0.42], [0.62, -0.02], [0.4, 0.3], [-0.2, 0.36], [-0.62, 0.3]], p.base, 0.055);

  // wing-case seam + glowing cracks
  smoothPath(ctx, [[-0.66, 0.06], [-0.3, -0.36], [0.2, -0.5], [0.56, -0.2]], false);
  ink(ctx, 0.05, p.shade);
  ctx.save();
  ctx.shadowColor = p.accent;
  ctx.shadowBlur = 14;
  path(ctx, [[-0.46, 0.14], [-0.24, -0.1], [-0.3, 0.12], [-0.06, -0.06]], false);
  ink(ctx, 0.05, p.accent);
  path(ctx, [[0.06, 0.2], [0.24, -0.02], [0.16, 0.16], [0.36, 0.0]], false);
  ink(ctx, 0.045, p.accent);
  ctx.restore();

  // head + mandibles
  blob(ctx, 0.66, 0.02, 0.24, 0.2, p.shade);
  shape(ctx, [[0.84, -0.06], [1.0, -0.24], [0.86, 0.02]], p.trim, 0.035);
  shape(ctx, [[0.84, 0.12], [1.0, 0.26], [0.86, 0.06]], p.trim, 0.035);
  spark(ctx, 0.7, -0.06, 0.05, p.eye, 0.16);

  // ember vent at the rear
  spark(ctx, -0.68, 0.06, 0.1, p.accent, 0.3);
  withAlpha(ctx, 0.5, () => spark(ctx, -0.86, -0.02, 0.06, p.accent, 0.28));
};

// ---------------------------------------------------------------------------

const direwolf: CreatureArt = (ctx, p) => {
  // far legs
  limb(ctx, [[-0.34, 0.2], [-0.5, 0.56], [-0.42, 0.9]], 0.1, p.shade);
  limb(ctx, [[0.26, 0.2], [0.36, 0.56], [0.3, 0.9]], 0.1, p.shade);

  // tail
  limb(ctx, [[-0.5, 0.06], [-0.84, -0.06], [-0.98, -0.36]], 0.12, p.shade);

  // body
  shape(ctx, [[-0.6, 0.08], [-0.44, -0.3], [0.0, -0.42], [0.42, -0.32], [0.56, -0.02], [0.44, 0.3], [-0.1, 0.36], [-0.52, 0.32]], p.base, 0.055);

  // chest ruff
  shape(ctx, [[0.34, -0.36], [0.62, -0.24], [0.62, 0.14], [0.32, 0.26]], p.accent, 0.04);

  // near legs
  limb(ctx, [[-0.24, 0.24], [-0.36, 0.6], [-0.26, 0.94]], 0.11, p.base);
  limb(ctx, [[0.36, 0.24], [0.46, 0.6], [0.4, 0.94]], 0.11, p.base);
  blob(ctx, -0.22, 0.95, 0.12, 0.06, p.trim, 0, 0.03);
  blob(ctx, 0.44, 0.95, 0.12, 0.06, p.trim, 0, 0.03);

  // head + muzzle
  shape(ctx, [[0.3, -0.4], [0.5, -0.66], [0.78, -0.62], [1.0, -0.34], [0.82, -0.2], [0.5, -0.16]], p.base, 0.05);
  shape(ctx, [[0.74, -0.44], [1.02, -0.36], [0.9, -0.2], [0.72, -0.24]], p.shade, 0.04);
  // ears
  shape(ctx, [[0.44, -0.62], [0.42, -0.94], [0.64, -0.68]], p.base, 0.04);
  shape(ctx, [[0.66, -0.64], [0.74, -0.96], [0.86, -0.62]], p.shade, 0.04);
  spark(ctx, 0.68, -0.5, 0.055, p.eye, 0.2);
  // fangs
  path(ctx, [[0.86, -0.24], [0.9, -0.12], [0.94, -0.24]]);
  fill(ctx, '#f6f1e4');
};

// ---------------------------------------------------------------------------

const frostsprite: CreatureArt = (ctx, p) => {
  // trailing frost motes below (it hovers — no feet)
  withAlpha(ctx, 0.5, () => {
    spark(ctx, -0.1, 0.62, 0.06, p.accent, 0.22);
    spark(ctx, 0.16, 0.86, 0.045, p.accent, 0.2);
    spark(ctx, -0.3, 0.9, 0.035, p.accent, 0.18);
  });

  // crystal wings
  for (const [dx, dy, s, rot] of [
    [-0.3, -0.42, 1.0, -0.5],
    [-0.16, -0.2, 0.78, -0.1],
  ] as const) {
    ctx.save();
    ctx.translate(dx, dy);
    ctx.rotate(rot);
    ctx.scale(s, s);
    shape(ctx, [[0, 0], [-0.34, -0.5], [-0.62, -0.26], [-0.4, 0.14]], p.accent, 0.04);
    ctx.restore();
  }
  withAlpha(ctx, 0.85, () => {
    ctx.save();
    ctx.translate(0.02, -0.3);
    shape(ctx, [[0, 0], [0.1, -0.62], [0.5, -0.5], [0.34, 0.06]], p.trim, 0.04);
    ctx.restore();
  });

  // body
  shape(ctx, [[-0.16, 0.34], [-0.26, -0.06], [-0.08, -0.3], [0.18, -0.28], [0.28, 0.02], [0.14, 0.36]], p.base, 0.05);
  // wispy tail instead of legs
  limb(ctx, [[0.0, 0.32], [-0.06, 0.56], [0.08, 0.72]], 0.09, p.base, 0.035);

  // head + icicle crown
  blob(ctx, 0.06, -0.5, 0.26, 0.25, p.base);
  shape(ctx, [[-0.14, -0.66], [-0.06, -0.98], [0.06, -0.7]], p.accent, 0.035);
  shape(ctx, [[0.06, -0.7], [0.18, -1.02], [0.26, -0.66]], p.accent, 0.035);
  spark(ctx, 0.14, -0.52, 0.05, p.eye, 0.24);
  spark(ctx, -0.02, -0.5, 0.035, p.eye, 0.18);

  // shard in hand
  limb(ctx, [[0.2, -0.12], [0.44, -0.06], [0.56, -0.2]], 0.08, p.base, 0.035);
  ctx.save();
  ctx.shadowColor = p.accent;
  ctx.shadowBlur = 16;
  shape(ctx, [[0.54, -0.24], [0.78, -0.5], [0.72, -0.1], [0.56, -0.08]], p.trim, 0.035);
  ctx.restore();
};

// ---------------------------------------------------------------------------

const golem: CreatureArt = (ctx, p) => {
  // far arm
  limb(ctx, [[-0.3, -0.2], [-0.6, 0.1], [-0.62, 0.5]], 0.18, p.shade);
  blob(ctx, -0.62, 0.6, 0.19, 0.17, p.shade);

  // legs
  limb(ctx, [[-0.22, 0.4], [-0.28, 0.72], [-0.28, 0.92]], 0.24, p.shade);
  limb(ctx, [[0.2, 0.4], [0.26, 0.72], [0.26, 0.92]], 0.26, p.base);
  blob(ctx, -0.28, 0.94, 0.22, 0.09, p.shade, 0, 0.05);
  blob(ctx, 0.3, 0.94, 0.24, 0.1, p.base, 0, 0.05);

  // torso — chunky boulder
  shape(ctx, [[-0.5, 0.42], [-0.62, -0.16], [-0.4, -0.6], [0.1, -0.72], [0.52, -0.5], [0.6, 0.0], [0.44, 0.44], [-0.1, 0.52]], p.base, 0.06);

  // rock facets
  smoothPath(ctx, [[-0.5, -0.1], [-0.16, -0.34], [0.2, -0.22], [0.5, -0.4]], false);
  ink(ctx, 0.045, p.shade);
  smoothPath(ctx, [[-0.34, 0.42], [-0.1, 0.16], [0.3, 0.28]], false);
  ink(ctx, 0.045, p.shade);

  // glowing core
  ctx.save();
  ctx.shadowColor = p.accent;
  ctx.shadowBlur = 22;
  star(ctx, 0.0, -0.1, 0.18, 4, 0.3);
  fill(ctx, p.accent);
  ctx.restore();

  // head sunk into shoulders
  blob(ctx, 0.16, -0.74, 0.24, 0.19, p.trim);
  spark(ctx, 0.26, -0.76, 0.055, p.eye, 0.22);
  spark(ctx, 0.06, -0.74, 0.045, p.eye, 0.18);

  // near arm — huge fist
  limb(ctx, [[0.4, -0.34], [0.76, 0.0], [0.74, 0.44]], 0.22, p.base);
  blob(ctx, 0.76, 0.58, 0.24, 0.21, p.base);
  path(ctx, [[0.62, 0.52], [0.9, 0.5]]);
  ink(ctx, 0.04, p.shade);
};

// ---------------------------------------------------------------------------

const pyromancer: CreatureArt = (ctx, p) => {
  // robe
  shape(ctx, [[-0.5, 0.94], [-0.3, 0.1], [-0.08, -0.24], [0.2, -0.2], [0.36, 0.16], [0.5, 0.94], [0.0, 1.0]], p.base, 0.055);
  // robe trim + fold shading
  path(ctx, [[-0.5, 0.94], [0.5, 0.94]]);
  ink(ctx, 0.08, p.accent);
  smoothPath(ctx, [[-0.08, 0.9], [-0.04, 0.4], [0.06, 0.0]], false);
  ink(ctx, 0.04, p.shade);

  // sash
  shape(ctx, [[-0.26, 0.24], [0.32, 0.18], [0.3, 0.36], [-0.24, 0.42]], p.trim, 0.04);

  // hood
  shape(ctx, [[-0.26, -0.18], [-0.3, -0.62], [-0.02, -0.9], [0.3, -0.76], [0.34, -0.3], [0.06, -0.14]], p.base, 0.055);
  // hood shadow
  smoothPath(ctx, [[-0.14, -0.34], [-0.12, -0.66], [0.14, -0.74], [0.26, -0.48], [0.14, -0.26]], true);
  fill(ctx, '#150e22');
  spark(ctx, 0.12, -0.5, 0.055, p.eye, 0.24);
  spark(ctx, -0.04, -0.48, 0.045, p.eye, 0.2);

  // staff
  limb(ctx, [[0.5, 0.96], [0.62, 0.1], [0.66, -0.5]], 0.07, p.trim, 0.035);
  // flame orb
  ctx.save();
  ctx.shadowColor = p.accent;
  ctx.shadowBlur = 30;
  shape(ctx, [[0.66, -0.52], [0.5, -0.72], [0.62, -0.86], [0.7, -1.02], [0.82, -0.82], [0.86, -0.66]], p.accent, 0);
  ctx.restore();
  withAlpha(ctx, 0.9, () =>
    shape(ctx, [[0.68, -0.58], [0.6, -0.74], [0.7, -0.94], [0.8, -0.72]], p.eye, 0),
  );

  // casting hand
  limb(ctx, [[0.1, -0.06], [0.36, 0.02], [0.5, -0.1]], 0.1, p.base, 0.04);
  spark(ctx, 0.56, -0.14, 0.07, p.accent, 0.28);
};

// ---------------------------------------------------------------------------

const griffin: CreatureArt = (ctx, p) => {
  // far wing, tucked behind the body
  shape(ctx, [[-0.12, -0.24], [-0.42, -0.74], [-0.86, -0.62], [-0.62, -0.2], [-0.24, -0.04]], p.shade, 0.05);

  // lion tail with a tuft
  limb(ctx, [[-0.5, 0.14], [-0.84, 0.2], [-0.96, -0.1]], 0.09, p.shade);
  blob(ctx, -0.98, -0.2, 0.1, 0.13, p.shade, -0.3, 0.035);

  // lion hindquarters
  shape(ctx, [[-0.64, 0.14], [-0.52, -0.24], [-0.12, -0.36], [0.24, -0.26], [0.38, 0.04], [0.26, 0.34], [-0.18, 0.42], [-0.58, 0.36]], p.base, 0.055);

  // hind legs
  limb(ctx, [[-0.4, 0.3], [-0.54, 0.62], [-0.44, 0.9]], 0.14, p.shade);
  limb(ctx, [[-0.16, 0.34], [-0.24, 0.64], [-0.16, 0.92]], 0.13, p.base);
  blob(ctx, -0.46, 0.94, 0.14, 0.07, p.shade, 0, 0.035);
  blob(ctx, -0.14, 0.95, 0.14, 0.07, p.base, 0, 0.035);

  // feathered chest sweeping into the front legs
  shape(ctx, [[0.06, -0.34], [0.42, -0.24], [0.5, 0.12], [0.34, 0.42], [0.02, 0.36]], p.accent, 0.05);
  limb(ctx, [[0.22, 0.3], [0.3, 0.6], [0.24, 0.86]], 0.13, p.accent);
  limb(ctx, [[0.44, 0.28], [0.5, 0.58], [0.44, 0.86]], 0.12, p.accent);
  // talons
  shape(ctx, [[0.12, 0.82], [0.38, 0.82], [0.36, 0.99], [0.14, 0.99]], p.trim, 0.035);
  shape(ctx, [[0.34, 0.82], [0.58, 0.82], [0.56, 0.99], [0.34, 0.99]], p.trim, 0.035);

  // near wing, swept high
  shape(ctx, [[0.02, -0.28], [-0.18, -0.9], [-0.68, -1.0], [-0.86, -0.74], [-0.46, -0.5], [-0.16, -0.14]], p.accent, 0.055);
  for (const [ax, ay] of [[-0.2, -0.84], [-0.46, -0.94], [-0.72, -0.82]] as const) {
    smoothPath(ctx, [[-0.02, -0.26], [ax * 0.62, ay * 0.6], [ax, ay]], false);
    ink(ctx, 0.038, p.shade);
  }

  // neck + eagle head
  limb(ctx, [[0.28, -0.18], [0.46, -0.44], [0.54, -0.62]], 0.26, p.accent);
  shape(ctx, [[0.32, -0.56], [0.44, -0.9], [0.76, -0.94], [0.9, -0.72], [0.7, -0.48], [0.42, -0.44]], p.accent, 0.05);
  // brow marking so the head is not a blank oval
  shape(ctx, [[0.46, -0.86], [0.76, -0.9], [0.8, -0.76], [0.5, -0.72]], p.base, 0.03);
  // beak
  shape(ctx, [[0.8, -0.82], [1.06, -0.7], [0.8, -0.54], [0.74, -0.68]], p.trim, 0.04);
  path(ctx, [[0.8, -0.68], [1.02, -0.68]]);
  ink(ctx, 0.03, INK);
  spark(ctx, 0.66, -0.76, 0.05, p.eye, 0.1);
  // crest feathers
  shape(ctx, [[0.44, -0.88], [0.3, -1.04], [0.58, -0.98]], p.base, 0.03);
};

// ---------------------------------------------------------------------------

const treant: CreatureArt = (ctx, p) => {
  // root legs
  limb(ctx, [[-0.24, 0.3], [-0.42, 0.66], [-0.62, 0.94]], 0.2, p.shade);
  limb(ctx, [[-0.24, 0.3], [-0.3, 0.66], [-0.2, 0.96]], 0.16, p.shade);
  limb(ctx, [[0.24, 0.3], [0.38, 0.64], [0.3, 0.96]], 0.22, p.base);
  limb(ctx, [[0.24, 0.4], [0.5, 0.7], [0.66, 0.96]], 0.16, p.base);

  // trunk
  shape(ctx, [[-0.44, 0.5], [-0.5, -0.12], [-0.3, -0.62], [0.1, -0.76], [0.46, -0.54], [0.54, 0.02], [0.44, 0.52], [0.0, 0.6]], p.base, 0.06);
  // bark grain
  for (const x of [-0.28, -0.06, 0.16, 0.34]) {
    smoothPath(ctx, [[x, 0.44], [x + 0.06, 0.0], [x - 0.02, -0.5]], false);
    ink(ctx, 0.035, p.shade);
  }

  // canopy
  shape(ctx, [[-0.2, -0.62], [-0.62, -0.72], [-0.5, -1.0], [0.0, -1.06], [0.5, -0.98], [0.62, -0.7], [0.24, -0.58]], p.accent, 0.05);
  withAlpha(ctx, 0.6, () => {
    blob(ctx, -0.3, -0.86, 0.2, 0.14, p.trim, 0, 0);
    blob(ctx, 0.24, -0.9, 0.22, 0.15, p.trim, 0, 0);
  });

  // branch arms
  limb(ctx, [[-0.4, -0.16], [-0.76, -0.1], [-0.94, -0.42]], 0.14, p.base);
  limb(ctx, [[0.46, -0.2], [0.84, -0.06], [0.98, -0.4]], 0.15, p.base);
  blob(ctx, -0.96, -0.5, 0.14, 0.12, p.accent, 0, 0.04);
  blob(ctx, 1.0, -0.48, 0.15, 0.13, p.accent, 0, 0.04);

  // face carved into the trunk
  ellipse(ctx, 0.02, -0.24, 0.34, 0.24);
  clipped(ctx, () => {
    ctx.fillStyle = p.shade;
    ctx.fillRect(-1, -1, 2, 2);
  });
  spark(ctx, 0.16, -0.3, 0.07, p.eye, 0.22);
  spark(ctx, -0.14, -0.28, 0.06, p.eye, 0.2);
  path(ctx, [[-0.16, -0.1], [0.0, -0.04], [0.18, -0.12]], false);
  ink(ctx, 0.05, p.eye);
};

// ---------------------------------------------------------------------------

const dragon: CreatureArt = (ctx, p) => {
  // far wing, kept dark so it reads as depth rather than a second silhouette
  shape(ctx, [[-0.2, -0.24], [-0.48, -0.7], [-0.94, -0.66], [-0.74, -0.24], [-0.34, -0.02]], p.shade, 0.05);

  // tail
  limb(ctx, [[-0.46, 0.3], [-0.84, 0.4], [-1.04, 0.12]], 0.17, p.base);
  shape(ctx, [[-1.02, 0.16], [-1.12, -0.14], [-0.84, 0.04]], p.accent, 0.035);

  // hind legs — thick, planted
  limb(ctx, [[-0.28, 0.36], [-0.46, 0.62], [-0.38, 0.88]], 0.21, p.shade);
  limb(ctx, [[0.18, 0.38], [0.3, 0.64], [0.22, 0.88]], 0.2, p.base);
  shape(ctx, [[-0.56, 0.84], [-0.2, 0.84], [-0.22, 1.0], [-0.58, 1.0]], p.trim, 0.035);
  shape(ctx, [[0.04, 0.84], [0.42, 0.84], [0.4, 1.0], [0.06, 1.0]], p.trim, 0.035);

  // body — deep barrel chest
  shape(ctx, [[-0.62, 0.24], [-0.54, -0.28], [-0.1, -0.5], [0.34, -0.36], [0.54, 0.02], [0.4, 0.44], [-0.14, 0.54], [-0.56, 0.48]], p.base, 0.06);
  // belly scutes
  shape(ctx, [[-0.32, 0.48], [0.34, 0.38], [0.44, 0.08], [-0.22, 0.22]], p.trim, 0.04);
  // shoulder shading
  smoothPath(ctx, [[-0.44, -0.16], [-0.16, -0.36], [0.16, -0.3]], false);
  ink(ctx, 0.04, p.shade);

  // near wing — smaller than before, dark leather with a lit membrane
  shape(ctx, [[0.0, -0.32], [-0.18, -0.88], [-0.6, -0.98], [-0.86, -0.76], [-0.52, -0.58], [-0.26, -0.2]], p.shade, 0.055);
  withAlpha(ctx, 0.55, () => {
    shape(ctx, [[-0.04, -0.36], [-0.18, -0.82], [-0.56, -0.9], [-0.76, -0.74], [-0.46, -0.58], [-0.26, -0.26]], p.accent, 0);
  });
  for (const [ax, ay] of [[-0.2, -0.82], [-0.48, -0.9], [-0.74, -0.76]] as const) {
    smoothPath(ctx, [[-0.02, -0.32], [ax * 0.6, ay * 0.62], [ax, ay]], false);
    ink(ctx, 0.038, p.shade);
  }

  // neck
  limb(ctx, [[0.3, -0.2], [0.54, -0.48], [0.62, -0.66]], 0.26, p.base);
  // spine ridge
  for (const [sx, sy, s] of [[0.2, -0.38, 0.13], [0.38, -0.56, 0.12], [0.54, -0.7, 0.1]] as const) {
    shape(ctx, [[sx, sy], [sx - 0.05, sy - s * 1.7], [sx + 0.11, sy - s * 0.4]], p.accent, 0.03);
  }

  // head
  shape(ctx, [[0.44, -0.6], [0.54, -0.92], [0.86, -0.98], [1.04, -0.8], [0.94, -0.56], [0.62, -0.48]], p.base, 0.05);
  // brow ridge
  shape(ctx, [[0.56, -0.86], [0.9, -0.9], [0.94, -0.76], [0.6, -0.72]], p.shade, 0.03);
  // snout + jaw
  shape(ctx, [[0.88, -0.88], [1.14, -0.8], [1.12, -0.6], [0.88, -0.58]], p.shade, 0.04);
  path(ctx, [[0.9, -0.71], [1.13, -0.7]]);
  ink(ctx, 0.035, INK);
  // horns
  shape(ctx, [[0.6, -0.92], [0.42, -1.18], [0.74, -0.98]], p.trim, 0.035);
  shape(ctx, [[0.78, -0.96], [0.74, -1.2], [0.92, -0.94]], p.trim, 0.035);
  spark(ctx, 0.8, -0.78, 0.06, p.eye, 0.24);

  // ember at the jaw
  withAlpha(ctx, 0.9, () => spark(ctx, 1.16, -0.68, 0.07, p.accent, 0.3));
};

// ---------------------------------------------------------------------------

export const CREATURE_ART: Record<string, CreatureArt> = {
  goblin,
  kobold,
  firebeetle,
  direwolf,
  frostsprite,
  golem,
  pyromancer,
  griffin,
  treant,
  dragon,
};

/** Fallback so an unknown id still renders something rather than throwing mid-frame. */
export const MISSING_ART: CreatureArt = (ctx, p) => {
  blob(ctx, 0, 0.1, 0.5, 0.6, p.base);
  spark(ctx, 0.14, -0.2, 0.08, p.eye, 0.2);
};

export function creatureArt(cardId: string): CreatureArt {
  return CREATURE_ART[cardId] ?? MISSING_ART;
}
