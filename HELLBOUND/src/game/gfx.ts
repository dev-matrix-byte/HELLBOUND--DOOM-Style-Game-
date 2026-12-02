// Low level graphics helpers: canvases, bitmaps, bitmap font.

export const W = 320;
export const H = 200;
export const VIEW_H = 168;
export const BAR_H = 32;

export type Ctx = CanvasRenderingContext2D;

export function mkCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

export function ctxOf(c: HTMLCanvasElement): Ctx {
  const x = c.getContext("2d", { willReadFrequently: true }) as Ctx;
  x.imageSmoothingEnabled = false;
  return x;
}

export interface Bitmap {
  w: number;
  h: number;
  data: Uint32Array; // ABGR little endian
  canvas: HTMLCanvasElement;
}

/** Kills anti-aliasing: every pixel becomes fully opaque or fully transparent. */
export function bitmapFromCanvas(c: HTMLCanvasElement): Bitmap {
  const ctx = ctxOf(c);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  for (let i = 3; i < d.length; i += 4) d[i] = d[i] >= 120 ? 255 : 0;
  ctx.putImageData(img, 0, 0);
  const copy = new Uint8Array(d);
  return { w: c.width, h: c.height, data: new Uint32Array(copy.buffer), canvas: c };
}

export function makeBitmap(w: number, h: number, fn: (ctx: Ctx) => void): Bitmap {
  const c = mkCanvas(w, h);
  const ctx = ctxOf(c);
  fn(ctx);
  return bitmapFromCanvas(c);
}

// ---------------------------------------------------------------------------
// Tiny deterministic RNG for procedural art
// ---------------------------------------------------------------------------
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// 5x7 bitmap font (columns, LSB = top row)
// ---------------------------------------------------------------------------
const G: Record<string, number[]> = {
  " ": [0, 0, 0, 0, 0],
  "!": [0, 0, 0x5f, 0, 0],
  '"': [0, 7, 0, 7, 0],
  "%": [0x23, 0x13, 0x08, 0x64, 0x62],
  "'": [0, 5, 3, 0, 0],
  "(": [0, 0x1c, 0x22, 0x41, 0],
  ")": [0, 0x41, 0x22, 0x1c, 0],
  "*": [0x14, 0x08, 0x3e, 0x08, 0x14],
  "+": [0x08, 0x08, 0x3e, 0x08, 0x08],
  ",": [0, 0x50, 0x30, 0, 0],
  "-": [0x08, 0x08, 0x08, 0x08, 0x08],
  ".": [0, 0x60, 0x60, 0, 0],
  "/": [0x20, 0x10, 0x08, 0x04, 0x02],
  "0": [0x3e, 0x51, 0x49, 0x45, 0x3e],
  "1": [0, 0x42, 0x7f, 0x40, 0],
  "2": [0x72, 0x49, 0x49, 0x49, 0x46],
  "3": [0x21, 0x41, 0x49, 0x4d, 0x33],
  "4": [0x18, 0x14, 0x12, 0x7f, 0x10],
  "5": [0x27, 0x45, 0x45, 0x45, 0x39],
  "6": [0x3c, 0x4a, 0x49, 0x49, 0x31],
  "7": [0x41, 0x21, 0x11, 0x09, 0x07],
  "8": [0x36, 0x49, 0x49, 0x49, 0x36],
  "9": [0x46, 0x49, 0x49, 0x29, 0x1e],
  ":": [0, 0, 0x14, 0, 0],
  ";": [0, 0x56, 0x36, 0, 0],
  "<": [0x08, 0x14, 0x22, 0x41, 0],
  "=": [0x14, 0x14, 0x14, 0x14, 0x14],
  ">": [0, 0x41, 0x22, 0x14, 0x08],
  "?": [0x02, 0x01, 0x51, 0x09, 0x06],
  A: [0x7e, 0x11, 0x11, 0x11, 0x7e],
  B: [0x7f, 0x49, 0x49, 0x49, 0x36],
  C: [0x3e, 0x41, 0x41, 0x41, 0x22],
  D: [0x7f, 0x41, 0x41, 0x22, 0x1c],
  E: [0x7f, 0x49, 0x49, 0x49, 0x41],
  F: [0x7f, 0x09, 0x09, 0x09, 0x01],
  G: [0x3e, 0x41, 0x49, 0x49, 0x7a],
  H: [0x7f, 0x08, 0x08, 0x08, 0x7f],
  I: [0, 0x41, 0x7f, 0x41, 0],
  J: [0x20, 0x40, 0x41, 0x3f, 0x01],
  K: [0x7f, 0x08, 0x14, 0x22, 0x41],
  L: [0x7f, 0x40, 0x40, 0x40, 0x40],
  M: [0x7f, 0x02, 0x1c, 0x02, 0x7f],
  N: [0x7f, 0x04, 0x08, 0x10, 0x7f],
  O: [0x3e, 0x41, 0x41, 0x41, 0x3e],
  P: [0x7f, 0x09, 0x09, 0x09, 0x06],
  Q: [0x3e, 0x41, 0x51, 0x21, 0x5e],
  R: [0x7f, 0x09, 0x19, 0x29, 0x46],
  S: [0x46, 0x49, 0x49, 0x49, 0x31],
  T: [0x01, 0x01, 0x7f, 0x01, 0x01],
  U: [0x3f, 0x40, 0x40, 0x40, 0x3f],
  V: [0x1f, 0x20, 0x40, 0x20, 0x1f],
  W: [0x3f, 0x40, 0x38, 0x40, 0x3f],
  X: [0x63, 0x14, 0x08, 0x14, 0x63],
  Y: [0x07, 0x08, 0x70, 0x08, 0x07],
  Z: [0x61, 0x51, 0x49, 0x45, 0x43],
  "[": [0, 0x7f, 0x41, 0x41, 0],
  "]": [0, 0x41, 0x41, 0x7f, 0],
  _: [0x40, 0x40, 0x40, 0x40, 0x40],
};
const GLYPH_KEYS = Object.keys(G);
const GLYPH_INDEX: Record<string, number> = {};
GLYPH_KEYS.forEach((k, i) => (GLYPH_INDEX[k] = i));

export function glyphBits(ch: string): number[] {
  return G[ch] ?? G["?"];
}

const atlasCache = new Map<string, HTMLCanvasElement>();
function atlas(color: string): HTMLCanvasElement {
  let a = atlasCache.get(color);
  if (a) return a;
  a = mkCanvas(GLYPH_KEYS.length * 6, 7);
  const x = ctxOf(a);
  x.fillStyle = color;
  GLYPH_KEYS.forEach((k, i) => {
    const bits = G[k];
    for (let c = 0; c < 5; c++)
      for (let r = 0; r < 7; r++) if (bits[c] & (1 << r)) x.fillRect(i * 6 + c, r, 1, 1);
  });
  atlasCache.set(color, a);
  return a;
}

export function textWidth(s: string, scale = 1): number {
  return Math.max(0, s.length * 6 * scale - scale);
}

export function drawText(
  ctx: Ctx,
  s: string,
  x: number,
  y: number,
  color = "#ffffff",
  scale = 1,
  shadow: string | null = null,
  scaleY = scale,
) {
  s = s.toUpperCase();
  const draw = (col: string, ox: number, oy: number) => {
    const a = atlas(col);
    for (let i = 0; i < s.length; i++) {
      const idx = GLYPH_INDEX[s[i]] ?? GLYPH_INDEX["?"];
      if (s[i] === " ") continue;
      ctx.drawImage(a, idx * 6, 0, 5, 7, x + ox + i * 6 * scale, y + oy, 5 * scale, 7 * scaleY);
    }
  };
  if (shadow) draw(shadow, scale, scaleY);
  draw(color, 0, 0);
}

export function drawTextC(
  ctx: Ctx,
  s: string,
  cx: number,
  y: number,
  color = "#ffffff",
  scale = 1,
  shadow: string | null = null,
) {
  drawText(ctx, s, Math.round(cx - textWidth(s, scale) / 2), y, color, scale, shadow);
}

export function drawTextR(
  ctx: Ctx,
  s: string,
  rx: number,
  y: number,
  color = "#ffffff",
  scale = 1,
  shadow: string | null = null,
) {
  drawText(ctx, s, Math.round(rx - textWidth(s, scale)), y, color, scale, shadow);
}

/** Draw tiny pixel art from string rows. */
export function drawPixelArt(
  ctx: Ctx,
  rows: string[],
  pal: Record<string, string>,
  x: number,
  y: number,
  scale = 1,
) {
  for (let r = 0; r < rows.length; r++)
    for (let c = 0; c < rows[r].length; c++) {
      const col = pal[rows[r][c]];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(x + c * scale, y + r * scale, scale, scale);
    }
}
