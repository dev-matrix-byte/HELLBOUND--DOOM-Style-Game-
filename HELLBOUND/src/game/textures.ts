// Procedural wall / flat / sky textures. Pixels are packed ABGR.
// Alpha 254 = "emissive" (ignores distance shading, like Doom's fullbright colours).
import { glyphBits, rng } from "./gfx";

const clamp255 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v | 0);
export const rgb = (r: number, g: number, b: number) =>
  (clamp255(r) << 16) | (clamp255(g) << 8) | clamp255(b);

function lerpColor(a: number, b: number, t: number): number {
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const ar = (a >> 16) & 255,
    ag = (a >> 8) & 255,
    ab = a & 255;
  const br = (b >> 16) & 255,
    bg = (b >> 8) & 255,
    bb = b & 255;
  return rgb(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t);
}

export class Tex {
  readonly w: number;
  readonly h: number;
  d: Uint32Array;
  constructor(w = 64, h = 64, fill = 0) {
    this.w = w;
    this.h = h;
    this.d = new Uint32Array(w * h);
    this.d.fill(Tex.pack(fill));
  }
  static pack(c: number, emit = false): number {
    const r = (c >> 16) & 255,
      g = (c >> 8) & 255,
      b = c & 255;
    return (((emit ? 254 : 255) << 24) | (b << 16) | (g << 8) | r) >>> 0;
  }
  px(x: number, y: number, c: number, emit = false) {
    x = ((x % this.w) + this.w) % this.w;
    y = ((y % this.h) + this.h) % this.h;
    this.d[y * this.w + x] = Tex.pack(c, emit);
  }
  get(x: number, y: number): number {
    x = ((x % this.w) + this.w) % this.w;
    y = ((y % this.h) + this.h) % this.h;
    const v = this.d[y * this.w + x];
    return ((v & 255) << 16) | (((v >> 8) & 255) << 8) | ((v >> 16) & 255);
  }
  rect(x: number, y: number, w: number, h: number, c: number, emit = false) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c, emit);
  }
  frame(x: number, y: number, w: number, h: number, light: number, dark: number) {
    for (let i = 0; i < w; i++) {
      this.px(x + i, y, light);
      this.px(x + i, y + h - 1, dark);
    }
    for (let j = 0; j < h; j++) {
      this.px(x, y + j, light);
      this.px(x + w - 1, y + j, dark);
    }
  }
  ell(cx: number, cy: number, rx: number, ry: number, c: number, emit = false) {
    for (let j = -ry; j <= ry; j++)
      for (let i = -rx; i <= rx; i++)
        if ((i * i) / (rx * rx) + (j * j) / (ry * ry) <= 1) this.px(cx + i, cy + j, c, emit);
  }
  /** per-pixel brightness noise (skips emissive pixels) */
  noise(amt: number, seed: number) {
    const r = rng(seed);
    for (let i = 0; i < this.d.length; i++) {
      const v = this.d[i];
      if (v >>> 24 !== 255) continue;
      const n = (r() - 0.5) * 2 * amt;
      const R = clamp255((v & 255) + n),
        G = clamp255(((v >> 8) & 255) + n),
        B = clamp255(((v >> 16) & 255) + n);
      this.d[i] = ((255 << 24) | (B << 16) | (G << 8) | R) >>> 0;
    }
  }
  text(s: string, x: number, y: number, scale: number, c: number, emit = false) {
    for (let i = 0; i < s.length; i++) {
      const bits = glyphBits(s[i]);
      for (let col = 0; col < 5; col++)
        for (let row = 0; row < 7; row++)
          if (bits[col] & (1 << row))
            this.rect(x + (i * 6 + col) * scale, y + row * scale, scale, scale, c, emit);
    }
  }
}

// ---------------------------------------------------------------------------
// tileable noise
// ---------------------------------------------------------------------------
function valueNoise(w: number, h: number, cx: number, cy: number, seed: number): Float32Array {
  const r = rng(seed);
  const lat = new Float32Array(cx * cy);
  for (let i = 0; i < lat.length; i++) lat[i] = r();
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = (y / h) * cy;
    const y0 = Math.floor(fy);
    const ty = fy - y0;
    const sy = ty * ty * (3 - 2 * ty);
    const ya = y0 % cy,
      yb = (y0 + 1) % cy;
    for (let x = 0; x < w; x++) {
      const fx = (x / w) * cx;
      const x0 = Math.floor(fx);
      const tx = fx - x0;
      const sx = tx * tx * (3 - 2 * tx);
      const xa = x0 % cx,
        xb = (x0 + 1) % cx;
      const a = lat[ya * cx + xa],
        b = lat[ya * cx + xb],
        c = lat[yb * cx + xa],
        d = lat[yb * cx + xb];
      out[y * w + x] = (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
    }
  }
  return out;
}

function fbm(w: number, h: number, cx: number, cy: number, oct: number, seed: number): Float32Array {
  const out = new Float32Array(w * h);
  let amp = 1,
    tot = 0;
  for (let o = 0; o < oct; o++) {
    const n = valueNoise(w, h, cx << o, cy << o, seed + o * 101);
    for (let i = 0; i < out.length; i++) out[i] += n[i] * amp;
    tot += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}

// ---------------------------------------------------------------------------
// WALLS
// ---------------------------------------------------------------------------
function techWall(): Tex {
  const t = new Tex(64, 64, 0x565a64);
  for (let p = 0; p < 2; p++) {
    const x0 = p * 32;
    t.rect(x0 + 1, 1, 30, 62, 0x5f6470);
    t.frame(x0 + 1, 1, 30, 62, 0x848996, 0x2e3138);
    t.frame(x0 + 3, 3, 26, 58, 0x3f434c, 0x7a7f8c);
  }
  t.rect(0, 0, 64, 6, 0x3a3d46);
  t.rect(0, 58, 64, 6, 0x3a3d46);
  t.rect(0, 5, 64, 1, 0x8a8f9c);
  t.rect(0, 58, 64, 1, 0x20222a);
  for (const x of [4, 28, 36, 60])
    for (const y of [2, 60]) {
      t.rect(x, y, 2, 2, 0x9a9fac);
      t.px(x + 1, y + 1, 0x2a2c32);
    }
  // vent
  for (let i = 0; i < 8; i++) {
    t.rect(8, 14 + i * 4, 16, 2, 0x1b1d22);
    t.rect(8, 16 + i * 4, 16, 1, 0x80858f);
  }
  // indicator panel
  t.rect(38, 12, 20, 14, 0x1c2028);
  t.frame(38, 12, 20, 14, 0x2a2f3a, 0x8a8f9c);
  t.rect(40, 14, 16, 4, 0x2f78e8, true);
  t.rect(40, 20, 6, 4, 0xe8402f, true);
  t.rect(48, 20, 8, 4, 0x2fe860, true);
  // lower plate
  t.rect(38, 34, 20, 20, 0x474b55);
  t.frame(38, 34, 20, 20, 0x2c2e36, 0x8a8f9c);
  t.rect(46, 38, 4, 12, 0x2c2e36);
  t.noise(7, 11);
  return t;
}

function brickWall(): Tex {
  const t = new Tex(64, 64, 0x2c1f16);
  const r = rng(22);
  for (let row = 0; row < 8; row++) {
    const off = (row % 2) * 8;
    for (let bx = 0; bx < 4; bx++) {
      const x0 = bx * 16 + off;
      const lum = 0.75 + r() * 0.5;
      const c = rgb(128 * lum, 74 * lum, 42 * lum);
      t.rect(x0 + 1, row * 8 + 1, 15, 7, c);
      t.rect(x0 + 1, row * 8 + 1, 15, 1, lerpColor(c, 0xd09870, 0.35));
      t.rect(x0 + 1, row * 8 + 7, 15, 1, lerpColor(c, 0x000000, 0.35));
    }
  }
  t.noise(14, 23);
  return t;
}

function marbleWall(): Tex {
  const t = new Tex(64, 64, 0x244a28);
  const f = fbm(64, 64, 2, 2, 4, 31);
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const s = 0.5 + 0.5 * Math.sin((x / 64) * Math.PI * 4 + f[y * 64 + x] * 9);
      let c = lerpColor(0x173a1d, 0x6fa466, s * s);
      if (Math.abs(s - 0.5) < 0.035) c = lerpColor(c, 0x0a1a0c, 0.7);
      t.px(x, y, c);
    }
  // carved recess with demon face
  t.rect(14, 8, 36, 48, 0x12281a);
  t.frame(14, 8, 36, 48, 0x0a160d, 0x7fb875);
  t.frame(15, 9, 34, 46, 0x1f4a2a, 0x143a20);
  t.rect(19, 14, 26, 6, 0x2c5a36); // brow
  t.rect(19, 14, 26, 1, 0x0a160d);
  t.rect(22, 24, 6, 3, 0x0b0b0b);
  t.rect(36, 24, 6, 3, 0x0b0b0b);
  t.rect(23, 25, 4, 1, 0xff3a10, true);
  t.rect(37, 25, 4, 1, 0xff3a10, true);
  t.rect(30, 28, 4, 10, 0x1f4a2a);
  t.rect(29, 37, 6, 2, 0x0b1a0e);
  t.rect(22, 43, 20, 6, 0x07100a);
  for (let i = 0; i < 6; i++) t.rect(23 + i * 3, 43, 2, 2, 0xd8d8c0);
  for (let i = 0; i < 5; i++) t.rect(24 + i * 3, 47, 2, 2, 0xd8d8c0);
  t.noise(6, 32);
  return t;
}

function hellWall(): Tex {
  const t = new Tex(64, 64, 0x501410);
  const f = fbm(64, 64, 2, 2, 4, 41);
  const g = fbm(64, 64, 3, 3, 3, 77);
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const v = f[y * 64 + x];
      let c = lerpColor(0x1e0605, 0x8e2c1c, v * v * 1.6);
      const vein = Math.abs(g[y * 64 + x] - 0.5);
      if (vein < 0.025) c = lerpColor(c, 0xe0601c, 0.8);
      else if (vein < 0.045) c = lerpColor(c, 0x120302, 0.5);
      t.px(x, y, c);
    }
  // skull in an alcove
  t.rect(16, 6, 32, 50, 0x180504);
  t.frame(16, 6, 32, 50, 0x0a0201, 0xa04030);
  t.ell(32, 24, 11, 12, 0xd8cfb4);
  t.ell(30, 21, 6, 7, 0xeae2c8);
  t.rect(22, 30, 20, 6, 0xd8cfb4);
  t.ell(27, 25, 3, 4, 0x080202);
  t.ell(37, 25, 3, 4, 0x080202);
  t.rect(27, 26, 2, 2, 0xff4010, true);
  t.rect(37, 26, 2, 2, 0xff4010, true);
  t.px(31, 31, 0x201010);
  t.px(33, 31, 0x201010);
  t.rect(31, 29, 2, 3, 0x201010);
  t.rect(24, 36, 16, 6, 0xc8bfa4);
  for (let i = 0; i < 8; i++) t.rect(25 + i * 2, 36, 1, 6, 0x302418);
  t.rect(24, 36, 16, 1, 0x302418);
  // bones
  t.rect(20, 46, 24, 3, 0xb8ae94);
  t.ell(20, 47, 2, 2, 0xcfc6ac);
  t.ell(44, 47, 2, 2, 0xcfc6ac);
  t.noise(8, 42);
  return t;
}

function metalWall(): Tex {
  const t = new Tex(64, 64, 0x6a5a4a);
  const r = rng(52);
  for (let row = 0; row < 4; row++) {
    t.rect(0, row * 16, 64, 16, 0x6e5e4c);
    t.frame(0, row * 16, 64, 16, 0x9a8a76, 0x2e241a);
    for (const x of [3, 59]) {
      t.rect(x, row * 16 + 3, 2, 2, 0xa89880);
      t.rect(x, row * 16 + 11, 2, 2, 0xa89880);
    }
  }
  for (let i = 0; i < 22; i++) {
    const x = (r() * 64) | 0;
    const y = (r() * 50) | 0;
    const len = 6 + ((r() * 18) | 0);
    for (let j = 0; j < len; j++) {
      const c = t.get(x, y + j);
      t.px(x, y + j, lerpColor(c, 0x7a3a18, 0.55));
    }
  }
  // hazard stripes
  t.rect(0, 56, 64, 8, 0x111111);
  for (let x = -8; x < 72; x += 16)
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) t.px(x + i + j, 56 + j, 0xe0b010);
  t.noise(10, 53);
  return t;
}

function computerWall(): Tex {
  const t = new Tex(64, 64, 0x2a2e38);
  const r = rng(62);
  t.frame(0, 0, 64, 64, 0x555a68, 0x14161c);
  // screens
  t.rect(4, 4, 26, 20, 0x050a08);
  t.frame(4, 4, 26, 20, 0x14161c, 0x6a7080);
  for (let i = 0; i < 6; i++) {
    const len = 4 + ((r() * 18) | 0);
    t.rect(7, 7 + i * 3, len, 1, 0x30ff60, true);
  }
  t.rect(34, 4, 26, 20, 0x050a10);
  t.frame(34, 4, 26, 20, 0x14161c, 0x6a7080);
  for (let x = 0; x < 22; x++) {
    const h = 2 + ((Math.sin(x * 0.7) * 0.5 + 0.5) * 12) | 0;
    t.rect(37 + x, 21 - h, 1, h, 0x30c8ff, true);
  }
  // blinkenlights
  const cols = [0xff3020, 0x30ff60, 0xffd020, 0x3080ff];
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 8; i++) {
      t.rect(5 + i * 7, 28 + j * 5, 4, 3, 0x14161c);
      if (r() > 0.35) t.rect(5 + i * 7, 28 + j * 5, 4, 3, cols[(r() * 4) | 0], true);
    }
  // tape reels
  for (const cx of [17, 47]) {
    t.ell(cx, 52, 9, 9, 0x14161c);
    t.ell(cx, 52, 8, 8, 0x3a3e4a);
    t.ell(cx, 52, 3, 3, 0x9a9fac);
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI * 2) / 3 + 0.5;
      t.px(Math.round(cx + Math.cos(a) * 6), Math.round(52 + Math.sin(a) * 6), 0x14161c);
      t.px(Math.round(cx + Math.cos(a) * 5), Math.round(52 + Math.sin(a) * 5), 0x14161c);
    }
  }
  t.noise(5, 63);
  return t;
}

function switchWall(on: boolean): Tex {
  const t = techWall();
  // wipe middle
  t.rect(4, 4, 56, 56, 0x4c505c);
  t.frame(4, 4, 56, 56, 0x2a2c34, 0x8a8f9c);
  t.rect(9, 8, 46, 20, 0x8a0e0e, on ? false : true);
  t.frame(9, 8, 46, 20, 0xe0e0e0, 0x6a0808);
  t.text("EXIT", 11, 14, 2, 0xffffff, true);
  t.rect(25, 34, 14, 22, 0x2c2e36);
  t.frame(25, 34, 14, 22, 0x9a9fac, 0x14161c);
  t.rect(30, 38, 4, 14, 0x0a0a0c);
  if (on) {
    t.rect(29, 46, 6, 6, 0x2fe860, true);
    t.rect(30, 44, 4, 3, 0x30a040);
  } else {
    t.rect(29, 38, 6, 6, 0xff3020, true);
    t.rect(30, 42, 4, 3, 0xa02010);
  }
  t.noise(3, 71);
  return t;
}

function doorTex(accent: number | null): Tex {
  const t = new Tex(64, 64, 0x767a84);
  for (let row = 0; row < 3; row++) {
    t.rect(0, row * 20, 64, 20, 0x80848e);
    t.frame(0, row * 20, 64, 20, 0xa8acb6, 0x2c2e36);
    t.frame(3, row * 20 + 3, 58, 14, 0x4e525c, 0x9a9ea8);
  }
  t.rect(0, 60, 64, 4, 0x1a1a1a);
  for (let x = -4; x < 68; x += 8) for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) t.px(x + i + j, 60 + j, 0xe0b010);
  t.rect(31, 0, 2, 60, 0x30333a); // seam
  if (accent !== null) {
    t.rect(0, 24, 64, 12, accent);
    t.frame(0, 24, 64, 12, lerpColor(accent, 0xffffff, 0.5), lerpColor(accent, 0x000000, 0.6));
    t.rect(24, 27, 16, 6, 0x101010);
    t.rect(26, 29, 12, 2, lerpColor(accent, 0xffffff, 0.3), true);
  }
  t.noise(6, 81);
  return t;
}

function stoneWall(): Tex {
  const t = new Tex(64, 64, 0x25231f);
  const r = rng(92);
  let y = 0;
  while (y < 64) {
    const h = 14 + ((r() * 4) | 0);
    let x = (r() * 12) | 0;
    while (x < 64 + 12) {
      const w = 16 + ((r() * 16) | 0);
      const lum = 0.8 + r() * 0.35;
      const c = rgb(112 * lum, 108 * lum, 100 * lum);
      t.rect(x + 1, y + 1, w - 1, h - 1, c);
      t.rect(x + 1, y + 1, w - 1, 1, lerpColor(c, 0xffffff, 0.2));
      t.rect(x + 1, y + h - 1, w - 1, 1, lerpColor(c, 0x000000, 0.4));
      x += w;
    }
    y += h;
  }
  t.noise(12, 93);
  return t;
}

// ---------------------------------------------------------------------------
// FLATS
// ---------------------------------------------------------------------------
function techFloor(): Tex {
  const t = new Tex(64, 64, 0x4a4d55);
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 2; i++) {
      const c = (i + j) % 2 ? 0x555861 : 0x4f525a;
      t.rect(i * 32 + 1, j * 32 + 1, 31, 31, c);
      t.frame(i * 32 + 1, j * 32 + 1, 31, 31, 0x6c707a, 0x2c2e34);
      t.rect(i * 32 + 4, j * 32 + 4, 2, 2, 0x2a2c32);
      t.rect(i * 32 + 27, j * 32 + 27, 2, 2, 0x2a2c32);
    }
  t.noise(8, 101);
  return t;
}

function slimeFloor(frame: number): Tex {
  const t = new Tex(64, 64, 0x20a020);
  const f = fbm(64, 64, 2, 2, 3, 111);
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const s = 0.5 + 0.5 * Math.sin(f[y * 64 + x] * 14 + frame * (Math.PI / 2) + (x / 64) * Math.PI * 2);
      t.px(x, y, lerpColor(0x0c5a0c, 0x58ff3c, s * s), true);
    }
  return t;
}

function hellFloor(): Tex {
  const t = new Tex(64, 64, 0x3a1a14);
  const f = fbm(64, 64, 2, 2, 4, 121);
  const g = fbm(64, 64, 3, 3, 2, 131);
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      let c = lerpColor(0x24100c, 0x6a3426, f[y * 64 + x]);
      const v = Math.abs(g[y * 64 + x] - 0.5);
      if (v < 0.02) c = lerpColor(c, 0x0a0302, 0.8);
      t.px(x, y, c);
    }
  t.noise(8, 122);
  return t;
}

function rockFloor(): Tex {
  const t = new Tex(64, 64, 0x3a3630);
  const r = rng(141);
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 4; i++) {
      const lum = 0.75 + r() * 0.45;
      const c = rgb(104 * lum, 98 * lum, 88 * lum);
      t.rect(i * 16 + 1, j * 16 + 1, 15, 15, c);
      t.rect(i * 16 + 1, j * 16 + 1, 15, 1, lerpColor(c, 0xffffff, 0.15));
    }
  t.noise(10, 142);
  return t;
}

function techCeil(light: boolean): Tex {
  const t = new Tex(64, 64, 0x30333a);
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 2; i++) {
      t.rect(i * 32 + 1, j * 32 + 1, 31, 31, 0x383b43);
      t.frame(i * 32 + 1, j * 32 + 1, 31, 31, 0x4e525c, 0x1c1e24);
      t.rect(i * 32 + 3, j * 32 + 3, 2, 2, 0x1c1e24);
      t.rect(i * 32 + 27, j * 32 + 27, 2, 2, 0x1c1e24);
    }
  if (light) {
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 2; i++) {
        t.rect(i * 32 + 5, j * 32 + 10, 22, 12, 0xb8b088);
        t.rect(i * 32 + 7, j * 32 + 12, 18, 8, 0xf4eec8, true);
      }
  }
  t.noise(5, 151);
  return t;
}

function hellCeil(): Tex {
  const t = new Tex(64, 64, 0x1a0c0a);
  const f = fbm(64, 64, 2, 2, 4, 161);
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) t.px(x, y, lerpColor(0x120606, 0x40201a, f[y * 64 + x]));
  t.noise(6, 162);
  return t;
}

// ---------------------------------------------------------------------------
// SKY (256 x 100, tileable in x)
// ---------------------------------------------------------------------------
export const SKY_W = 256;
export const SKY_H = 100;
function skyTex(): Tex {
  const t = new Tex(SKY_W, SKY_H, 0);
  const cl = fbm(SKY_W, SKY_H, 4, 2, 5, 171);
  const mt = fbm(SKY_W, 1, 6, 1, 4, 181);
  for (let y = 0; y < SKY_H; y++)
    for (let x = 0; x < SKY_W; x++) {
      const g = y / SKY_H;
      const base = lerpColor(0x1a0204, 0xc03812, Math.pow(g, 1.4));
      const cloud = cl[y * SKY_W + x];
      let c = lerpColor(base, 0xff7a20, Math.max(0, cloud - 0.45) * 1.8 * (0.4 + g));
      c = lerpColor(c, 0x080000, Math.max(0, 0.5 - cloud) * 0.5);
      const mh = 62 + mt[x] * 36;
      if (y > mh) c = lerpColor(0x1c0606, 0x0a0202, (y - mh) / 40);
      t.px(x, y, c, true);
    }
  return t;
}

// ---------------------------------------------------------------------------
export const WALL = {
  TECH: 1,
  BRICK: 2,
  MARBLE: 3,
  HELL: 4,
  METAL: 5,
  COMPUTER: 6,
  SWITCH: 7,
  SWITCH_ON: 8,
  DOOR: 9,
  DOOR_BLUE: 10,
  DOOR_RED: 11,
  STONE: 12,
} as const;

export const FLOOR = { TECH: 0, SLIME: 1, HELL: 2, ROCK: 3 } as const;
export const CEIL = { TECH: 0, LIGHT: 1, HELL: 2, SKY: 3 } as const;

export interface TextureSet {
  walls: Tex[]; // index = wall id (0 unused)
  floors: Tex[]; // slime has 4 frames at index 1..4 (see slimeFrames)
  slime: Tex[];
  ceils: Tex[];
  sky: Tex;
}

let cached: TextureSet | null = null;
export function buildTextures(): TextureSet {
  if (cached) return cached;
  const walls: Tex[] = [];
  walls[0] = new Tex(64, 64, 0xff00ff);
  walls[WALL.TECH] = techWall();
  walls[WALL.BRICK] = brickWall();
  walls[WALL.MARBLE] = marbleWall();
  walls[WALL.HELL] = hellWall();
  walls[WALL.METAL] = metalWall();
  walls[WALL.COMPUTER] = computerWall();
  walls[WALL.SWITCH] = switchWall(false);
  walls[WALL.SWITCH_ON] = switchWall(true);
  walls[WALL.DOOR] = doorTex(null);
  walls[WALL.DOOR_BLUE] = doorTex(0x2050e0);
  walls[WALL.DOOR_RED] = doorTex(0xd01818);
  walls[WALL.STONE] = stoneWall();
  const slime = [0, 1, 2, 3].map(slimeFloor);
  const floors: Tex[] = [techFloor(), slime[0], hellFloor(), rockFloor()];
  const ceils: Tex[] = [techCeil(false), techCeil(true), hellCeil(), new Tex(64, 64, 0)];
  cached = { walls, floors, slime, ceils, sky: skyTex() };
  return cached;
}
