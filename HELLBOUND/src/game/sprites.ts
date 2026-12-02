// Procedural sprite art (monsters, pickups, props, effects, weapons, face).
import { Bitmap, Ctx, makeBitmap, rng } from "./gfx";

const OUT = "#140a06";

// ---------------------------------------------------------------------------
// drawing helpers
// ---------------------------------------------------------------------------
function poly(ctx: Ctx, pts: number[], fill: string, stroke: string | null = OUT, lw = 1.3) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.lineJoin = "round";
    ctx.stroke();
  }
}

function ell(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, fill: string, stroke: string | null = OUT, lw = 1.3) {
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function rect(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string, stroke: string | null = null) {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }
}

function limb(ctx: Ctx, pts: number[], w: number, fill: string, outline: string | null = OUT) {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  };
  if (outline) {
    path();
    ctx.strokeStyle = outline;
    ctx.lineWidth = w + 2.4;
    ctx.stroke();
  }
  path();
  ctx.strokeStyle = fill;
  ctx.lineWidth = w;
  ctx.stroke();
}

function star(ctx: Ctx, cx: number, cy: number, r1: number, r2: number, n: number, fill: string, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * Math.PI) / n;
    const r = i % 2 === 0 ? r1 : r2;
    const x = cx + Math.cos(a) * r,
      y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function blob(ctx: Ctx, cx: number, cy: number, r: number, jag: number, fill: string, seed: number) {
  const rn = rng(seed);
  const n = 14;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (1 - jag + rn() * jag * 2);
    const x = cx + Math.cos(a) * rr,
      y = cy + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

// ---------------------------------------------------------------------------
// MONSTERS
// ---------------------------------------------------------------------------
export type Pose = "stand" | "walk1" | "walk2" | "aim" | "fire" | "pain";

export interface MobSprites {
  stand: Bitmap;
  walk: Bitmap[];
  aim: Bitmap;
  fire: Bitmap;
  pain: Bitmap;
  death: Bitmap[]; // 3 stages, last is corpse
}

function drawImp(ctx: Ctx, pose: Pose) {
  const skin = "#8a5a34",
    dark = "#5a3a1e",
    light = "#b4804e",
    bone = "#ece4cc";
  const wl = pose === "walk1" ? -5 : pose === "walk2" ? 2 : 0;
  const wr = pose === "walk1" ? 2 : pose === "walk2" ? -5 : 0;
  const pain = pose === "pain";
  const hy = pain ? -2 : 0;
  // legs
  limb(ctx, [25, 40, 24, 50, 22 + wl * 0.3, 58 + wl * 0.6], 9, skin);
  limb(ctx, [39, 40, 40, 50, 42 + wr * 0.3, 58 + wr * 0.6], 9, skin);
  ell(ctx, 21 + wl * 0.3, 60 + wl * 0.6, 6, 3, dark);
  ell(ctx, 43 + wr * 0.3, 60 + wr * 0.6, 6, 3, dark);
  for (const [fx, fy] of [[16 + wl * 0.3, 61 + wl * 0.6], [48 + wr * 0.3, 61 + wr * 0.6]]) {
    rect(ctx, fx, fy, 2, 2, bone);
    rect(ctx, fx + 3, fy + 1, 2, 2, bone);
  }
  // torso
  poly(ctx, [19, 22, 45, 22, 43, 34, 40, 45, 24, 45, 21, 34], skin);
  poly(ctx, [24, 24, 40, 24, 38, 44, 26, 44], dark, null);
  ell(ctx, 32, 34, 7, 9, light, null);
  for (let i = 0; i < 3; i++) rect(ctx, 26, 28 + i * 5, 12, 1, "#8a5a38");
  rect(ctx, 22, 43, 20, 3, "#3a2410");
  // arms
  const armL =
    pose === "pain" ? [19, 25, 10, 20, 8, 10] : pose === "walk1" ? [19, 25, 12, 34, 16, 44] : [19, 25, 12, 34, 13, 45];
  let armR: number[] = [45, 25, 52, 34, 51, 45];
  if (pose === "aim") armR = [45, 25, 54, 19, 54, 10];
  if (pose === "fire") armR = [45, 25, 50, 32, 56, 38];
  if (pose === "pain") armR = [45, 25, 54, 20, 56, 10];
  if (pose === "walk2") armR = [45, 25, 52, 34, 48, 44];
  limb(ctx, armL, 7, skin);
  limb(ctx, armR, 7, skin);
  for (const a of [armL, armR]) {
    const x = a[a.length - 2],
      y = a[a.length - 1];
    poly(ctx, [x - 3, y, x + 3, y, x + 4, y + 5, x + 1, y + 3, x - 1, y + 5, x - 4, y + 4], bone, OUT, 1);
  }
  if (pose === "aim") {
    ell(ctx, 54, 6, 7, 7, "#ff6a10", "#8a1c00");
    ell(ctx, 54, 6, 4, 4, "#ffe070", null);
  }
  // shoulder spikes
  poly(ctx, [15, 24, 20, 18, 22, 25], bone, OUT, 1);
  poly(ctx, [49, 24, 44, 18, 42, 25], bone, OUT, 1);
  poly(ctx, [24, 20, 26, 14, 29, 21], bone, OUT, 1);
  poly(ctx, [40, 20, 38, 14, 35, 21], bone, OUT, 1);
  // head
  poly(ctx, [24, 9 + hy, 32, 5 + hy, 40, 9 + hy, 41, 18 + hy, 36, 24 + hy, 28, 24 + hy, 23, 18 + hy], skin);
  poly(ctx, [24, 9 + hy, 26, 3 + hy, 28, 8 + hy], bone, OUT, 1);
  poly(ctx, [40, 9 + hy, 38, 3 + hy, 36, 8 + hy], bone, OUT, 1);
  rect(ctx, 25, 11 + hy, 14, 2, dark);
  if (pain) {
    rect(ctx, 27, 14 + hy, 4, 1, "#200");
    rect(ctx, 34, 14 + hy, 4, 1, "#200");
    rect(ctx, 28, 18 + hy, 8, 4, "#300808");
  } else {
    rect(ctx, 27, 13 + hy, 4, 3, "#a01800");
    rect(ctx, 34, 13 + hy, 4, 3, "#a01800");
    rect(ctx, 28, 14 + hy, 2, 2, "#ffe040");
    rect(ctx, 35, 14 + hy, 2, 2, "#ffe040");
    rect(ctx, 31, 16 + hy, 2, 3, dark);
    rect(ctx, 28, 20 + hy, 8, 2, "#2a0a06");
    rect(ctx, 29, 20 + hy, 1, 1, bone);
    rect(ctx, 31, 20 + hy, 1, 1, bone);
    rect(ctx, 33, 20 + hy, 1, 1, bone);
    rect(ctx, 35, 20 + hy, 1, 1, bone);
  }
}

function drawZombie(ctx: Ctx, pose: Pose) {
  const cloth = "#566a38",
    clothD = "#38482a",
    skin = "#c89a72",
    boot = "#1e1a16";
  const wl = pose === "walk1" ? -4 : pose === "walk2" ? 2 : 0;
  const wr = pose === "walk1" ? 2 : pose === "walk2" ? -4 : 0;
  const pain = pose === "pain";
  const lean = pain ? -3 : 0;
  // legs
  limb(ctx, [26, 40, 26, 50, 25, 58 + wl], 9, "#3c4a2a");
  limb(ctx, [38, 40, 38, 50, 39, 58 + wr], 9, "#3c4a2a");
  poly(ctx, [19, 56 + wl, 31, 56 + wl, 32, 62 + wl, 18, 62 + wl], boot);
  poly(ctx, [33, 56 + wr, 45, 56 + wr, 46, 62 + wr, 32, 62 + wr], boot);
  // torso
  poly(ctx, [20 + lean, 22, 44 + lean, 22, 42, 42, 22, 42], cloth);
  poly(ctx, [34 + lean, 23, 44 + lean, 23, 42, 41, 36, 41], clothD, null);
  rect(ctx, 24 + lean, 27, 7, 6, "#6a7e46", OUT);
  rect(ctx, 21, 39, 22, 3, "#2a1c10");
  rect(ctx, 30, 39, 4, 3, "#c0a040");
  poly(ctx, [24 + lean, 22, 28 + lean, 22, 36, 40, 32, 40], "#32261a", null);
  // head
  poly(ctx, [24 + lean, 7, 32 + lean, 4, 40 + lean, 7, 40 + lean, 17, 36 + lean, 23, 28 + lean, 23, 24 + lean, 17], skin);
  poly(ctx, [23 + lean, 12, 23 + lean, 6, 32 + lean, 2, 41 + lean, 6, 41 + lean, 12, 38 + lean, 8, 26 + lean, 8], "#4a2e1c");
  rect(ctx, 26 + lean, 12, 5, 1, "#2a1810");
  rect(ctx, 33 + lean, 12, 5, 1, "#2a1810");
  if (pain) {
    rect(ctx, 27 + lean, 14, 3, 1, "#200");
    rect(ctx, 34 + lean, 14, 3, 1, "#200");
    rect(ctx, 29 + lean, 18, 6, 3, "#401010");
  } else {
    rect(ctx, 27 + lean, 14, 3, 2, "#f4f0e0");
    rect(ctx, 34 + lean, 14, 3, 2, "#f4f0e0");
    rect(ctx, 28 + lean, 14, 2, 2, "#201408");
    rect(ctx, 35 + lean, 14, 2, 2, "#201408");
    rect(ctx, 31 + lean, 16, 2, 3, "#a8704c");
    rect(ctx, 29 + lean, 20, 6, 1, "#5a2018");
  }
  // arms + rifle
  if (pose === "aim" || pose === "fire") {
    limb(ctx, [21, 26, 25, 33, 29, 32], 6, cloth);
    limb(ctx, [43, 26, 39, 33, 35, 32], 6, cloth);
    rect(ctx, 27, 26, 10, 12, "#2c2c32", OUT);
    rect(ctx, 29, 24, 6, 4, "#46464e", OUT);
    ell(ctx, 32, 31, 3, 3, "#0a0a0a", null);
    ell(ctx, 28, 33, 3, 3, skin);
    ell(ctx, 36, 33, 3, 3, skin);
    if (pose === "fire") {
      star(ctx, 32, 30, 14, 6, 8, "#ffd030", 0.3);
      star(ctx, 32, 30, 8, 3, 8, "#fff8c0", 0.1);
    }
  } else {
    const sw = pose === "walk1" ? 2 : pose === "walk2" ? -2 : 0;
    limb(ctx, [20, 26, 18, 34, 22 + sw, 42], 6, cloth);
    limb(ctx, [44, 26, 46, 34, 42 - sw, 40], 6, cloth);
    limb(ctx, [42, 30, 44, 42, 46, 54], 4, "#2c2c32");
    ell(ctx, 42 - sw, 41, 3, 3, skin);
    ell(ctx, 22 + sw, 43, 3, 3, skin);
    rect(ctx, 44, 52, 4, 4, "#1a1a1e");
  }
}

function drawDemon(ctx: Ctx, pose: Pose) {
  const skin = "#c0687a",
    dark = "#8a3a4c",
    belly = "#dc949e";
  const wl = pose === "walk1" ? -5 : pose === "walk2" ? 2 : 0;
  const wr = pose === "walk1" ? 2 : pose === "walk2" ? -5 : 0;
  const pain = pose === "pain";
  const open = pose === "aim" || pose === "fire";
  const lunge = pose === "fire" ? 3 : 0;
  // legs
  limb(ctx, [22, 42, 20, 52, 19, 58 + wl], 12, skin);
  limb(ctx, [42, 42, 44, 52, 45, 58 + wr], 12, skin);
  ell(ctx, 19, 60 + wl, 8, 3, dark);
  ell(ctx, 45, 60 + wr, 8, 3, dark);
  // torso
  ell(ctx, 32, 36, 20, 15, skin);
  ell(ctx, 32, 41, 12, 9, belly, null);
  ctx.fillStyle = dark;
  ctx.fillRect(14, 44, 8, 2);
  for (let i = 0; i < 3; i++) rect(ctx, 26, 38 + i * 4, 12, 1, "#c07c88");
  // arms
  const aw = pose === "walk1" ? 3 : pose === "walk2" ? -3 : 0;
  limb(ctx, [13, 32, 7, 40, 6 + aw, 50], 10, skin);
  limb(ctx, [51, 32, 57, 40, 58 - aw, 50], 10, skin);
  if (open) {
    limb(ctx, [13, 32, 8, 36, 10, 24], 10, skin);
    limb(ctx, [51, 32, 56, 36, 54, 24], 10, skin);
  }
  for (const [x, y] of open ? [[10, 22], [54, 22]] : [[6 + aw, 52], [58 - aw, 52]]) {
    rect(ctx, x - 4, y, 2, 4, "#f2eacc");
    rect(ctx, x - 1, y + 1, 2, 4, "#f2eacc");
    rect(ctx, x + 2, y, 2, 4, "#f2eacc");
  }
  // head
  const hy = (pain ? -2 : 0) + (open ? -1 : 0) + lunge;
  ell(ctx, 32, 20 + hy, 17, 13, "#b85a6c");
  ell(ctx, 32, 24 + hy, 12, 7, "#d48090", null);
  poly(ctx, [17, 14 + hy, 11, 7 + hy, 11, 2 + hy, 20, 10 + hy], "#f2eacc", OUT, 1);
  poly(ctx, [47, 14 + hy, 53, 7 + hy, 53, 2 + hy, 44, 10 + hy], "#f2eacc", OUT, 1);
  if (pain) {
    rect(ctx, 22, 15 + hy, 7, 1, "#200");
    rect(ctx, 35, 15 + hy, 7, 1, "#200");
  } else {
    rect(ctx, 22, 14 + hy, 7, 4, "#701828");
    rect(ctx, 35, 14 + hy, 7, 4, "#701828");
    rect(ctx, 24, 15 + hy, 3, 3, "#ffe040");
    rect(ctx, 37, 15 + hy, 3, 3, "#ffe040");
    rect(ctx, 22, 12 + hy, 8, 2, "#4a1020");
    rect(ctx, 34, 12 + hy, 8, 2, "#4a1020");
  }
  rect(ctx, 29, 20 + hy, 2, 2, "#4a1020");
  rect(ctx, 33, 20 + hy, 2, 2, "#4a1020");
  // mouth
  const mh = open ? 12 : pain ? 8 : 6;
  poly(ctx, [19, 26 + hy, 45, 26 + hy, 42, 26 + hy + mh, 22, 26 + hy + mh], "#3a0612");
  for (let i = 0; i < 6; i++) {
    poly(ctx, [21 + i * 4, 26 + hy, 25 + i * 4, 26 + hy, 23 + i * 4, 31 + hy], "#f4efe0", null);
    if (mh > 6) poly(ctx, [22 + i * 4, 26 + hy + mh, 26 + i * 4, 26 + hy + mh, 24 + i * 4, 21 + hy + mh], "#f4efe0", null);
  }
  if (open) rect(ctx, 26, 30 + hy + 4, 12, 4, "#b02040");
}

function drawCaco(ctx: Ctx, pose: Pose) {
  const body = "#c42c26",
    hi = "#e8584a",
    low = "#7c1414";
  const sq = pose === "walk2" ? 1 : 0;
  const open = pose === "aim" || pose === "fire";
  const pain = pose === "pain";
  const cy = 31;
  // spikes
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.2;
    const x1 = 32 + Math.cos(a) * 24,
      y1 = cy + Math.sin(a) * 24;
    const x2 = 32 + Math.cos(a) * 31,
      y2 = cy + Math.sin(a) * 31;
    limb(ctx, [x1, y1, x2, y2], 3, "#f0e6c8", OUT);
  }
  ell(ctx, 32, cy, 25 + sq, 25 - sq, body);
  ell(ctx, 32, cy + 6, 23, 17, low, null);
  ell(ctx, 32, cy - 2, 24 + sq, 21 - sq, body, null);
  ell(ctx, 24, 18, 10, 7, hi, null);
  poly(ctx, [18, 10, 14, 1, 24, 7], "#f0e6c8", OUT, 1);
  poly(ctx, [46, 10, 50, 1, 40, 7], "#f0e6c8", OUT, 1);
  // eye
  if (pain) {
    poly(ctx, [22, 22, 32, 18, 42, 22, 32, 24], "#5a0c0c");
    rect(ctx, 22, 22, 20, 1, "#200");
  } else {
    ell(ctx, 32, 21, 10, 8, "#f4f0e0");
    ell(ctx, 32, 22, 6, 6, "#26b83a", "#0a3a10", 1);
    ell(ctx, 32, 22, 3, 3, "#050505", null);
    rect(ctx, 30, 20, 2, 2, "#ffffff");
  }
  // mouth
  const mh = open ? 14 : 8;
  poly(ctx, [14, 36, 50, 36, 46, 36 + mh, 18, 36 + mh], "#2a0408");
  ell(ctx, 32, 36 + mh, 14, 3, "#2a0408", null);
  for (let i = 0; i < 8; i++) {
    poly(ctx, [15 + i * 4.4, 36, 19 + i * 4.4, 36, 17 + i * 4.4, 42], "#f6f0dc", null);
    if (open) poly(ctx, [17 + i * 4.4, 36 + mh, 21 + i * 4.4, 36 + mh, 19 + i * 4.4, 30 + mh], "#f6f0dc", null);
  }
  if (pose === "aim") {
    ell(ctx, 32, 44, 7, 6, "#2060ff", null);
    ell(ctx, 32, 44, 4, 4, "#b0d8ff", null);
  }
}

function posedSprite(drawFn: (ctx: Ctx, p: Pose) => void, pose: Pose): Bitmap {
  return makeBitmap(64, 64, (ctx) => drawFn(ctx, pose));
}

function blood(ctx: Ctx, cx: number, cy: number, rx: number, ry: number) {
  ctx.fillStyle = "#4e0606";
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#7a0c0c";
  ctx.beginPath();
  ctx.ellipse(cx - 2, cy - 1, rx * 0.7, ry * 0.6, 0, 0, Math.PI * 2);
  ctx.fill();
}

function deathSprites(drawFn: (ctx: Ctx, p: Pose) => void, floater = false): Bitmap[] {
  const out: Bitmap[] = [];
  const stages = floater
    ? [
        { px: 32, py: 60, a: 0.0, sx: 1.0, sy: 0.9, oy: 8 },
        { px: 32, py: 60, a: 0.0, sx: 1.05, sy: 0.55, oy: 16 },
        { px: 32, py: 60, a: 0.0, sx: 1.1, sy: 0.32, oy: 20 },
      ]
    : [
        { px: 34, py: 61, a: -0.5, sx: 0.95, sy: 0.95, oy: 0 },
        { px: 46, py: 60, a: -1.15, sx: 0.8, sy: 0.9, oy: 0 },
        { px: 60, py: 58, a: -1.57, sx: 0.5, sy: 1.0, oy: 0 },
      ];
  stages.forEach((s, i) => {
    out.push(
      makeBitmap(64, 64, (ctx) => {
        if (i >= 1) blood(ctx, 32, 60, 10 + i * 8, 2 + i * 1.5);
        ctx.save();
        if (floater) {
          ctx.translate(32, 62);
          ctx.scale(s.sx, s.sy);
          ctx.translate(-32, -62 + 0);
          ctx.translate(0, s.oy / s.sy);
        } else {
          ctx.translate(s.px, s.py);
          ctx.rotate(s.a);
          ctx.scale(s.sx, s.sy);
          ctx.translate(-32, -60);
        }
        drawFn(ctx, "pain");
        ctx.restore();
      }),
    );
  });
  return out;
}

function buildMob(drawFn: (ctx: Ctx, p: Pose) => void, floater = false): MobSprites {
  return {
    stand: posedSprite(drawFn, "stand"),
    walk: [posedSprite(drawFn, "walk1"), posedSprite(drawFn, "walk2")],
    aim: posedSprite(drawFn, "aim"),
    fire: posedSprite(drawFn, "fire"),
    pain: posedSprite(drawFn, "pain"),
    death: deathSprites(drawFn, floater),
  };
}

// ---------------------------------------------------------------------------
// PICKUPS / PROPS
// ---------------------------------------------------------------------------
function cross(ctx: Ctx, cx: number, cy: number, s: number) {
  rect(ctx, cx - s / 4, cy - s / 2, s / 2, s, "#d01818");
  rect(ctx, cx - s / 2, cy - s / 4, s, s / 2, "#d01818");
}

const propDraw: Record<string, (ctx: Ctx) => void> = {
  stim(ctx) {
    rect(ctx, 23, 50, 18, 12, "#ececec", OUT);
    rect(ctx, 23, 59, 18, 3, "#b8b8b8");
    cross(ctx, 32, 55, 8);
    rect(ctx, 27, 47, 10, 3, "#8a8a92", OUT);
  },
  medikit(ctx) {
    rect(ctx, 14, 42, 36, 20, "#f4f4f4", OUT);
    rect(ctx, 14, 58, 36, 4, "#bcbcbc");
    cross(ctx, 32, 51, 14);
    rect(ctx, 25, 38, 14, 4, "#8a8a92", OUT);
  },
  clip(ctx) {
    for (const x of [22, 34]) {
      rect(ctx, x, 49, 9, 13, "#5a4a30", OUT);
      rect(ctx, x + 1, 46, 7, 4, "#d8b040", OUT);
      rect(ctx, x + 1, 52, 7, 1, "#8a7650");
    }
  },
  shells(ctx) {
    rect(ctx, 14, 56, 36, 6, "#8a4a22", OUT);
    for (let i = 0; i < 5; i++) {
      rect(ctx, 16 + i * 7, 42, 6, 15, "#c82a18", OUT);
      rect(ctx, 16 + i * 7, 52, 6, 5, "#d8b040", OUT);
      rect(ctx, 17 + i * 7, 44, 1, 8, "#ff7a60");
    }
  },
  armor(ctx) {
    poly(ctx, [18, 62, 15, 42, 24, 33, 32, 40, 40, 33, 49, 42, 46, 62], "#2c8e3c");
    poly(ctx, [24, 33, 32, 40, 40, 33, 36, 30, 28, 30], "#1c6a2a");
    rect(ctx, 20, 46, 24, 3, "#7ad08a");
    rect(ctx, 20, 53, 24, 3, "#1c6a2a");
    rect(ctx, 30, 40, 4, 22, "#1c6a2a");
    rect(ctx, 31, 44, 2, 3, "#d8b040");
  },
  keyBlue(ctx) {
    keyCard(ctx, "#2850e0", "#98b4ff");
  },
  keyRed(ctx) {
    keyCard(ctx, "#e02828", "#ff9c9c");
  },
  shotgun(ctx) {
    limb(ctx, [10, 52, 44, 47], 4, "#6a6e78");
    limb(ctx, [12, 56, 40, 52], 4, "#4a4e58");
    limb(ctx, [26, 51, 36, 49], 6, "#7a4a26");
    poly(ctx, [42, 44, 52, 46, 56, 58, 48, 58], "#7a4a26");
    rect(ctx, 38, 50, 6, 4, "#2a2c32", OUT);
    rect(ctx, 10, 49, 2, 2, "#d0d0d0");
  },
  chaingun(ctx) {
    limb(ctx, [8, 48, 34, 44], 3, "#6a6e78");
    limb(ctx, [8, 52, 34, 49], 3, "#5a5e68");
    limb(ctx, [8, 56, 34, 54], 3, "#4a4e58");
    rect(ctx, 32, 42, 18, 16, "#3a3c44", OUT);
    rect(ctx, 36, 56, 10, 6, "#5a6a3a", OUT);
    poly(ctx, [48, 44, 56, 46, 56, 56, 50, 56], "#2c2e34");
    rect(ctx, 38, 38, 8, 4, "#2a2c32", OUT);
  },
  barrel(ctx) {
    ell(ctx, 32, 59, 13, 4, "#1a4a1a");
    rect(ctx, 19, 22, 26, 38, "#2e7a30");
    ell(ctx, 32, 60, 13, 4, "#2e7a30", null);
    rect(ctx, 19, 22, 5, 38, "#4aa04a");
    rect(ctx, 38, 22, 7, 38, "#1c5a22");
    rect(ctx, 19, 27, 26, 3, "#164a1c");
    rect(ctx, 19, 52, 26, 3, "#164a1c");
    ell(ctx, 32, 22, 13, 4, "#3a9a3c");
    ell(ctx, 32, 22, 9, 2.5, "#1c5a22", null);
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(19, 22, 26, 38);
    poly(ctx, [32, 32, 40, 40, 32, 48, 24, 40], "#e8c820");
    ell(ctx, 32, 40, 3, 3, "#1a1a0a", null);
    rect(ctx, 31, 31, 2, 3, "#1a1a0a");
  },
  lamp(ctx) {
    rect(ctx, 21, 56, 22, 6, "#5a5e68", OUT);
    rect(ctx, 28, 20, 8, 38, "#7a7e88", OUT);
    rect(ctx, 28, 20, 2, 38, "#a8acb8");
    rect(ctx, 28, 36, 8, 2, "#3a3c44");
    rect(ctx, 28, 46, 8, 2, "#3a3c44");
    rect(ctx, 20, 4, 24, 16, "#fff6c0", OUT);
    rect(ctx, 22, 6, 20, 12, "#ffffff");
    rect(ctx, 18, 3, 28, 3, "#5a5e68", OUT);
    rect(ctx, 18, 18, 28, 3, "#5a5e68", OUT);
  },
  torch0(ctx) {
    torch(ctx, 0);
  },
  torch1(ctx) {
    torch(ctx, 1);
  },
  column(ctx) {
    rect(ctx, 18, 56, 28, 6, "#6a6a72", OUT);
    rect(ctx, 22, 4, 20, 54, "#8a8a92", OUT);
    rect(ctx, 22, 4, 4, 54, "#b0b0b8");
    rect(ctx, 38, 4, 4, 54, "#5a5a62");
    rect(ctx, 18, 0, 28, 6, "#6a6a72", OUT);
    for (let i = 0; i < 4; i++) rect(ctx, 28, 14 + i * 10, 8, 3, "#3a3a42");
  },
};

function keyCard(ctx: Ctx, col: string, hi: string) {
  rect(ctx, 24, 56, 16, 5, "#4a4e58", OUT);
  rect(ctx, 24, 38, 16, 20, col, OUT);
  rect(ctx, 24, 38, 3, 20, hi);
  rect(ctx, 28, 42, 10, 5, "#101010");
  rect(ctx, 29, 43, 8, 1, hi);
  rect(ctx, 28, 50, 10, 2, hi);
  rect(ctx, 28, 54, 6, 2, "#101010");
}

function torch(ctx: Ctx, f: number) {
  rect(ctx, 29, 30, 6, 32, "#6a4a2a", OUT);
  rect(ctx, 29, 30, 2, 32, "#9a7a4a");
  rect(ctx, 24, 56, 16, 6, "#4a3820", OUT);
  poly(ctx, [22, 26, 42, 26, 38, 33, 26, 33], "#8a8a92", OUT);
  if (f === 0) {
    poly(ctx, [24, 26, 22, 14, 28, 18, 30, 4, 34, 16, 40, 10, 40, 26], "#e02a08", null);
    poly(ctx, [27, 26, 27, 18, 31, 12, 35, 20, 38, 26], "#ff8a10", null);
    poly(ctx, [30, 26, 30, 20, 33, 17, 35, 26], "#ffe060", null);
  } else {
    poly(ctx, [24, 26, 26, 10, 30, 16, 34, 2, 36, 14, 42, 14, 40, 26], "#e02a08", null);
    poly(ctx, [27, 26, 29, 14, 33, 10, 36, 18, 38, 26], "#ff8a10", null);
    poly(ctx, [30, 26, 31, 18, 34, 14, 35, 26], "#ffe060", null);
  }
}

// ---------------------------------------------------------------------------
// EFFECTS
// ---------------------------------------------------------------------------
function puffFrame(i: number): Bitmap {
  return makeBitmap(64, 64, (ctx) => {
    const r = [10, 15, 18][i];
    blob(ctx, 32, 32, r, 0.25, ["#d8d8d8", "#a8a8a8", "#707070"][i], 5 + i);
    if (i < 2) blob(ctx, 32, 32, r * 0.55, 0.2, i === 0 ? "#ffffff" : "#c8c8c8", 9 + i);
  });
}

function bloodFrame(i: number): Bitmap {
  return makeBitmap(64, 64, (ctx) => {
    const r = [10, 15, 19][i];
    blob(ctx, 32, 32, r, 0.4, "#8a0c0c", 15 + i);
    blob(ctx, 32, 32, r * 0.6, 0.35, "#c01818", 19 + i);
    if (i > 0) {
      for (let k = 0; k < 6; k++) {
        const a = k * 1.05 + i;
        ell(ctx, 32 + Math.cos(a) * (r + 5), 32 + Math.sin(a) * (r + 5), 2, 2, "#8a0c0c", null);
      }
    }
  });
}

function ballFrame(i: number, blue: boolean): Bitmap {
  return makeBitmap(64, 64, (ctx) => {
    const cols = blue ? ["#1230b0", "#3a6ae8", "#9cc4ff", "#f0f8ff"] : ["#a02000", "#e85a10", "#ffa030", "#ffeaa0"];
    if (i === 1) star(ctx, 32, 32, 31, 20, 7, cols[0], 0.5);
    blob(ctx, 32, 32, 25, 0.2, cols[0], 21 + i);
    blob(ctx, 32, 32, 20, 0.15, cols[1], 25 + i);
    blob(ctx, 32, 32, 13, 0.12, cols[2], 29 + i);
    blob(ctx, 32, 32, 7, 0.1, cols[3], 33 + i);
  });
}

function boomFrame(i: number): Bitmap {
  return makeBitmap(64, 64, (ctx) => {
    const spec = [
      [14, "#ffe070", "#ff9020"],
      [22, "#ffb030", "#e04010"],
      [28, "#ff7020", "#901808"],
      [30, "#8a3010", "#3a1008"],
    ][i] as [number, string, string];
    blob(ctx, 32, 32, spec[0] + 2, 0.3, spec[2], 41 + i);
    blob(ctx, 32, 32, spec[0] * 0.75, 0.3, spec[1], 45 + i);
    if (i < 3) blob(ctx, 32, 32, spec[0] * 0.35, 0.25, "#fffbe0", 49 + i);
    if (i === 3) {
      for (let k = 0; k < 5; k++) blob(ctx, 20 + k * 6, 24 + ((k * 7) % 12), 6, 0.3, "#50301c", 60 + k);
    }
  });
}

// ---------------------------------------------------------------------------
// FIRST PERSON WEAPONS
// ---------------------------------------------------------------------------
function sleeves(ctx: Ctx, cx: number, bottom: number, w: number, h: number) {
  poly(ctx, [cx - w / 2, bottom, cx + w / 2, bottom, cx + w / 2 - 8, bottom - h, cx - w / 2 + 8, bottom - h], "#4a5a34");
  rect(ctx, cx - w / 2 + 4, bottom - h + 6, 3, h - 6, "#6a7e46");
  rect(ctx, cx + w / 2 - 12, bottom - h + 6, 4, h - 6, "#38482a");
}

function muzzleFlash(ctx: Ctx, cx: number, cy: number, r: number) {
  star(ctx, cx, cy, r, r * 0.45, 9, "#ff9a18", 0.2);
  star(ctx, cx, cy, r * 0.75, r * 0.32, 9, "#ffd840", 0.5);
  star(ctx, cx, cy, r * 0.4, r * 0.2, 7, "#fffbe0", 0.1);
}

function drawPistol(ctx: Ctx, flash: boolean, recoil: number) {
  const cx = 48;
  const dy = recoil;
  const top = 26 + dy;
  // sleeve
  poly(ctx, [16, 110, 80, 110, 68, 84, 28, 84], "#4a5a34");
  rect(ctx, 24, 92, 4, 18, "#6a7e46");
  rect(ctx, 66, 92, 6, 18, "#38482a");
  // frame + slide
  poly(ctx, [cx - 11, 88 + dy, cx + 11, 88 + dy, cx + 10, 60 + dy, cx - 10, 60 + dy], "#3a3c46", "#101014");
  poly(ctx, [cx - 12, 74 + dy, cx + 12, 74 + dy, cx + 8, top, cx - 8, top], "#8c909c", "#101014");
  poly(ctx, [cx - 12, 74 + dy, cx - 6, 74 + dy, cx - 4, top, cx - 8, top], "#bcc0cc", null);
  poly(ctx, [cx + 5, 74 + dy, cx + 12, 74 + dy, cx + 8, top, cx + 3, top], "#5a5e6a", null);
  for (let i = 0; i < 5; i++) rect(ctx, cx - 9 + (i % 2), 62 + dy + i * 2, 18 - (i % 2) * 2, 1, "#4a4e5a");
  rect(ctx, cx - 7, top - 1, 14, 4, "#0a0a0c");
  rect(ctx, cx - 5, top, 10, 2, "#2a2a30");
  rect(ctx, cx - 1, top - 5, 2, 5, "#1a1a1e");
  rect(ctx, cx - 9, 70 + dy, 3, 3, "#1a1a1e");
  rect(ctx, cx + 6, 70 + dy, 3, 3, "#1a1a1e");
  // hand
  ell(ctx, cx + 1, 94 + dy, 21, 17, "#c4916a", "#5a3820");
  ell(ctx, cx - 17, 82 + dy, 6, 11, "#d8a67c", "#5a3820");
  ell(ctx, cx + 17, 84 + dy, 5, 9, "#b8825a", "#5a3820");
  for (let i = 0; i < 3; i++) rect(ctx, cx - 8 + i * 8, 80 + dy + (i === 1 ? -1 : 0), 7, 3, "#a8724c");
  rect(ctx, cx - 12, 76 + dy, 24, 2, "#d8a67c");
  if (flash) muzzleFlash(ctx, cx, top - 10, 22);
}

function drawShotgun(ctx: Ctx, flash: boolean, recoil: number, pump: number) {
  const cx = 64;
  const oy = recoil;
  const py = 54 + pump + oy;
  // forearms
  poly(ctx, [2, 130, 44, 130, cx - 6, py + 26, cx - 24, py + 10], "#4a5a34");
  rect(ctx, 8, 122, 3, 8, "#6a7e46");
  poly(ctx, [84, 130, 126, 130, cx + 22, 116 + oy, cx + 8, 104 + oy], "#4a5a34");
  rect(ctx, 112, 122, 4, 8, "#38482a");
  // barrel
  poly(ctx, [cx - 5, 16 + oy, cx + 5, 16 + oy, cx + 11, 86 + oy, cx - 11, 86 + oy], "#7a7e8a", "#0c0c10");
  poly(ctx, [cx - 5, 16 + oy, cx - 1, 16 + oy, cx - 3, 86 + oy, cx - 11, 86 + oy], "#b4b8c4", null);
  poly(ctx, [cx + 2, 16 + oy, cx + 5, 16 + oy, cx + 11, 86 + oy, cx + 5, 86 + oy], "#464a56", null);
  ell(ctx, cx, 16 + oy, 5, 1.8, "#040405", "#2a2a30", 1);
  rect(ctx, cx - 1, 11 + oy, 2, 4, "#1a1a1e");
  // magazine tube
  poly(ctx, [cx + 8, 40 + oy, cx + 12, 40 + oy, cx + 19, 90 + oy, cx + 11, 90 + oy], "#565a66", "#0c0c10", 1);
  // receiver
  poly(ctx, [cx - 14, 84 + oy, cx + 14, 84 + oy, cx + 20, 116 + oy, cx - 20, 116 + oy], "#3a3c46", "#0c0c10");
  rect(ctx, cx + 3, 92 + oy, 10, 4, "#14141a");
  rect(ctx, cx - 12, 90 + oy, 3, 22, "#6a6e7a");
  // pump / forend
  poly(ctx, [cx - 14, py, cx + 14, py, cx + 19, py + 24, cx - 19, py + 24], "#84522a", "#2a1608");
  for (let i = 0; i < 4; i++) rect(ctx, cx - 14 + i * 7, py + 3, 2, 18, "#5a3818");
  rect(ctx, cx - 13, py + 1, 26, 2, "#b88050");
  // left hand (thumb on top, fingers wrap under from the left)
  ell(ctx, cx - 17, py + 17, 11, 9, "#c4916a", "#5a3820");
  ell(ctx, cx - 9, py + 3, 4, 7, "#d8a67c", "#5a3820");
  for (let i = 0; i < 3; i++) rect(ctx, cx - 27 + i * 3, py + 8 + i * 5, 9, 4, "#d8a67c", "#5a3820");
  // right hand on the grip
  ell(ctx, cx + 8, 114 + oy, 13, 8, "#c4916a", "#5a3820");
  ell(ctx, cx - 6, 108 + oy, 5, 6, "#d8a67c", "#5a3820");
  if (flash) muzzleFlash(ctx, cx, 6 + oy, 28);
}

function drawChaingun(ctx: Ctx, flash: boolean, phase: number, recoil: number) {
  const cx = 64;
  const oy = recoil;
  sleeves(ctx, cx, 120, 84, 30);
  // barrels (3, rotating phase)
  const xs = phase ? [cx - 17, cx - 6, cx + 8] : [cx - 14, cx - 1, cx + 11];
  const shades = phase ? ["#6a6e7a", "#9a9eaa", "#555964"] : ["#7a7e8a", "#555964", "#9a9eaa"];
  xs.forEach((x, i) => {
    poly(ctx, [x, 24 + oy, x + 9, 24 + oy, x + 11, 74 + oy, x - 2, 74 + oy], shades[i], "#0a0a0e", 1);
    ell(ctx, x + 4.5, 24 + oy, 4.5, 1.8, "#040405", "#2a2a30", 1);
  });
  // shroud
  poly(ctx, [cx - 26, 60 + oy, cx + 26, 60 + oy, cx + 28, 72 + oy, cx - 28, 72 + oy], "#4a4e5a", "#0a0a0e");
  rect(ctx, cx - 26, 62 + oy, 52, 2, "#8a8e9a");
  // body
  poly(ctx, [cx - 30, 72 + oy, cx + 30, 72 + oy, cx + 34, 112 + oy, cx - 34, 112 + oy], "#34363e", "#0a0a0e");
  rect(ctx, cx - 26, 76 + oy, 6, 30, "#585c68");
  rect(ctx, cx + 16, 78 + oy, 14, 24, "#566a38", "#1a2210");
  rect(ctx, cx + 18, 82 + oy, 10, 3, "#8aa05a");
  rect(ctx, cx - 14, 80 + oy, 24, 5, "#14141a");
  // hand
  ell(ctx, cx - 6, 108 + oy, 20, 10, "#c4916a", "#5a3820");
  for (let i = 0; i < 3; i++) rect(ctx, cx - 20 + i * 9, 98 + oy, 7, 6, "#d8a67c", "#5a3820");
  if (flash) muzzleFlash(ctx, cx + 4 + (phase ? 8 : -6), 14 + oy, 24);
}

export interface WeaponSprites {
  pistol: Bitmap[]; // idle, fire, recoil
  shotgun: Bitmap[]; // idle, fire, recoil, pump1, pump2
  chaingun: Bitmap[]; // idleA, fireA, fireB
}

// ---------------------------------------------------------------------------
// FACE (status bar)
// ---------------------------------------------------------------------------
export interface FaceSprites {
  look: Bitmap[][]; // [tier 0..4][left, center, right]
  ouch: Bitmap[]; // per tier
  grin: Bitmap[]; // per tier
  dead: Bitmap;
}

function drawFace(ctx: Ctx, tier: number, look: number, mode: "normal" | "ouch" | "grin" | "dead") {
  const pale = tier >= 3 ? 1 : 0;
  const skin = pale ? "#b88e70" : "#d09a70";
  const skinD = pale ? "#9c765a" : "#b88258";
  // ears + head
  rect(ctx, 2, 12, 3, 7, skinD);
  rect(ctx, 19, 12, 3, 7, skinD);
  rect(ctx, 4, 5, 16, 21, skin);
  rect(ctx, 6, 26, 12, 3, skin);
  rect(ctx, 17, 6, 3, 19, skinD);
  rect(ctx, 5, 24, 1, 2, skinD);
  // hair
  rect(ctx, 4, 1, 16, 5, "#4a2c18");
  rect(ctx, 3, 3, 2, 7, "#4a2c18");
  rect(ctx, 19, 3, 2, 7, "#4a2c18");
  rect(ctx, 6, 6, 12, 1, "#7a5030");
  // brows
  const angry = mode === "grin" ? 1 : 0;
  rect(ctx, 6, 10 + angry, 5, 2, "#3a2010");
  rect(ctx, 13, 10 + angry, 5, 2, "#3a2010");
  rect(ctx, 9, 11 + angry, 2, 1, "#3a2010");
  rect(ctx, 13, 11 + angry, 2, 1, "#3a2010");
  // eyes
  if (mode === "dead") {
    for (const ex of [7, 14]) {
      rect(ctx, ex, 12, 1, 1, "#200");
      rect(ctx, ex + 2, 12, 1, 1, "#200");
      rect(ctx, ex + 1, 13, 1, 1, "#200");
      rect(ctx, ex, 14, 1, 1, "#200");
      rect(ctx, ex + 2, 14, 1, 1, "#200");
    }
  } else {
    const hurtEyes = mode === "ouch" || tier >= 4;
    const eh = hurtEyes ? 2 : 3;
    rect(ctx, 7, 12, 4, eh, "#f0ece0");
    rect(ctx, 13, 12, 4, eh, "#f0ece0");
    const px = look - 0;
    rect(ctx, 8 + px, 12, 2, eh, "#2a1a10");
    rect(ctx, 14 + px, 12, 2, eh, "#2a1a10");
    rect(ctx, 7, 15, 4, 1, skinD);
    rect(ctx, 13, 15, 4, 1, skinD);
  }
  // nose
  rect(ctx, 11, 15, 2, 5, skinD);
  rect(ctx, 10, 19, 4, 1, "#7a4a30");
  // mouth
  if (mode === "grin") {
    rect(ctx, 7, 21, 10, 4, "#401818");
    rect(ctx, 8, 22, 8, 2, "#f4f0e8");
    for (let i = 0; i < 4; i++) rect(ctx, 10 + i * 2, 22, 1, 2, "#a09088");
  } else if (mode === "ouch" || mode === "dead") {
    rect(ctx, 8, 22, 8, 4, "#401818");
    rect(ctx, 9, 22, 6, 1, "#d8d0c8");
    if (mode === "dead") rect(ctx, 10, 25, 4, 2, "#c01818");
  } else {
    rect(ctx, 8, 23, 8, 2, "#5a2420");
    rect(ctx, 9, 22, 6, 1, "#a8644c");
    if (tier >= 2) rect(ctx, 9, 24, 3, 1, "#d8d0c8");
  }
  // damage
  const R = "#b01414",
    R2 = "#781010";
  if (tier >= 1) {
    rect(ctx, 5, 7, 1, 5, R);
    rect(ctx, 18, 15, 1, 6, R);
    rect(ctx, 14, 7, 2, 2, R);
  }
  if (tier >= 2) {
    rect(ctx, 6, 12, 5, 4, "#7a4660");
    rect(ctx, 6, 16, 1, 5, R);
    rect(ctx, 16, 8, 1, 7, R2);
    rect(ctx, 14, 21, 4, 2, R);
  }
  if (tier >= 3) {
    rect(ctx, 5, 6, 6, 5, R);
    rect(ctx, 14, 17, 5, 6, R);
    rect(ctx, 8, 19, 2, 5, R2);
    rect(ctx, 12, 8, 3, 3, R2);
  }
  if (tier >= 4) {
    rect(ctx, 5, 6, 10, 10, R);
    rect(ctx, 7, 16, 4, 8, R2);
    rect(ctx, 13, 12, 6, 12, R);
    rect(ctx, 7, 12, 4, 2, "#601010");
    rect(ctx, 9, 20, 6, 3, R2);
  }
  if (mode === "dead") {
    rect(ctx, 5, 6, 8, 6, R);
    rect(ctx, 14, 16, 5, 8, R);
  }
}

// ---------------------------------------------------------------------------
export interface SpriteSet {
  imp: MobSprites;
  zombie: MobSprites;
  demon: MobSprites;
  caco: MobSprites;
  props: Record<string, Bitmap[]>;
  puff: Bitmap[];
  blood: Bitmap[];
  impBall: Bitmap[];
  cacoBall: Bitmap[];
  boom: Bitmap[];
  weapons: WeaponSprites;
  face: FaceSprites;
}

let cached: SpriteSet | null = null;
export function buildSprites(): SpriteSet {
  if (cached) return cached;
  const props: Record<string, Bitmap[]> = {};
  for (const k of Object.keys(propDraw)) props[k] = [makeBitmap(64, 64, propDraw[k])];
  const weapons: WeaponSprites = {
    pistol: [
      makeBitmap(96, 110, (c) => drawPistol(c, false, 0)),
      makeBitmap(96, 110, (c) => drawPistol(c, true, 4)),
      makeBitmap(96, 110, (c) => drawPistol(c, false, 8)),
    ],
    shotgun: [
      makeBitmap(128, 120, (c) => drawShotgun(c, false, 0, 0)),
      makeBitmap(128, 120, (c) => drawShotgun(c, true, 5, 0)),
      makeBitmap(128, 120, (c) => drawShotgun(c, false, 8, 0)),
      makeBitmap(128, 120, (c) => drawShotgun(c, false, 4, 16)),
      makeBitmap(128, 120, (c) => drawShotgun(c, false, 2, 8)),
    ],
    chaingun: [
      makeBitmap(128, 120, (c) => drawChaingun(c, false, 0, 0)),
      makeBitmap(128, 120, (c) => drawChaingun(c, true, 0, 3)),
      makeBitmap(128, 120, (c) => drawChaingun(c, true, 1, 5)),
    ],
  };
  const face: FaceSprites = {
    look: [0, 1, 2, 3, 4].map((t) => [-1, 0, 1].map((l) => makeBitmap(24, 30, (c) => drawFace(c, t, l, "normal")))),
    ouch: [0, 1, 2, 3, 4].map((t) => makeBitmap(24, 30, (c) => drawFace(c, t, 0, "ouch"))),
    grin: [0, 1, 2, 3, 4].map((t) => makeBitmap(24, 30, (c) => drawFace(c, t, 0, "grin"))),
    dead: makeBitmap(24, 30, (c) => drawFace(c, 4, 0, "dead")),
  };
  cached = {
    imp: buildMob(drawImp),
    zombie: buildMob(drawZombie),
    demon: buildMob(drawDemon),
    caco: buildMob(drawCaco, true),
    props,
    puff: [0, 1, 2].map(puffFrame),
    blood: [0, 1, 2].map(bloodFrame),
    impBall: [0, 1].map((i) => ballFrame(i, false)),
    cacoBall: [0, 1].map((i) => ballFrame(i, true)),
    boom: [0, 1, 2, 3].map(boomFrame),
    weapons,
    face,
  };
  return cached;
}
