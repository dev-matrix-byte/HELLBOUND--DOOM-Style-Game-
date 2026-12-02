// Software renderer: raycaster, sprites, HUD and screens, all at 320x200.
import {
  BAR_H,
  Bitmap,
  Ctx,
  H,
  VIEW_H,
  W,
  ctxOf,
  drawPixelArt,
  drawText,
  drawTextC,
  drawTextR,
  mkCanvas,
  rng,
  textWidth,
} from "./gfx";
import { Game, MAX_AMMO, Mob, SKILLS, WEAPON_DEFS } from "./game";
import { LEVELS } from "./levels";
import { SKY_H, SKY_W, buildTextures, CEIL, WALL } from "./textures";
import { buildSprites, MobSprites } from "./sprites";

const PROJ = 150; // vertical projection scale
const PLANE = 160 / (PROJ * 1.2); // camera plane length
const FOCALX = 160 / PLANE;
const FALL = 0.056;
const MINL = 0.07;

interface Spr {
  x: number;
  y: number;
  bmp: Bitmap;
  scale: number;
  z: number; // height of sprite centre above floor if center=true else bottom
  center: boolean;
  full: boolean;
  dist: number;
  tx: number;
  ty: number;
}

const SKULL_A = [
  "..WWWWWWW..",
  ".WWWWWWWWW.",
  "WWWWWWWWWWW",
  "WWKKKWKKKWW",
  "WWKKKWKKKWW",
  "WWWWWWWWWWW",
  ".WWWKWKWWW.",
  "..WWWWWWW..",
  "...WKWKW...",
  "...WWWWW...",
];
const SKULL_PAL_A = { W: "#e8e0c4", K: "#2a1008" };
const SKULL_PAL_B = { W: "#e8e0c4", K: "#e02010" };

export class Renderer {
  ctx: Ctx;
  img: ImageData;
  fb: Uint32Array;
  zbuf = new Float32Array(W);
  T = buildTextures();
  S = buildSprites();
  bar: HTMLCanvasElement;
  logo: HTMLCanvasElement;
  fireW = 160;
  fireH = 60;
  fire = new Uint8Array(160 * 60);
  fireCanvas: HTMLCanvasElement;
  fireImg: ImageData;
  fireAcc = 0;
  firePal = new Uint32Array(37);
  floorRow = new Float32Array(VIEW_H);
  ceilRow = new Float32Array(VIEW_H);
  sprites: Spr[] = [];
  // slice buffers for partially-open doors
  sCount = 0;
  sDist = new Float32Array(4);
  sTexX = new Int32Array(4);
  sOpen = new Float32Array(4);
  sTex = new Int32Array(4);
  sLight = new Float32Array(4);
  sSide = new Int32Array(4);

  constructor(canvas: HTMLCanvasElement) {
    canvas.width = W;
    canvas.height = H;
    this.ctx = ctxOf(canvas);
    this.img = this.ctx.createImageData(W, VIEW_H);
    this.fb = new Uint32Array(this.img.data.buffer);
    this.bar = this.buildBar();
    this.logo = this.buildLogo();
    this.fireCanvas = mkCanvas(this.fireW, this.fireH);
    this.fireImg = ctxOf(this.fireCanvas).createImageData(this.fireW, this.fireH);
    for (let i = 0; i < 37; i++) {
      const t = i / 36;
      const r = Math.min(255, Math.pow(t, 0.8) * 2.4 * 255);
      const g = Math.max(0, Math.min(255, (t - 0.3) * 1.9 * 255));
      const b = Math.max(0, Math.min(255, (t - 0.82) * 5 * 255));
      this.firePal[i] = (255 << 24) | (b << 16) | (g << 8) | r;
    }
    this.firePal[0] = 0xff000000;
    for (let x = 0; x < this.fireW; x++) this.fire[(this.fireH - 1) * this.fireW + x] = 36;
  }

  // ------------------------------------------------------------------------
  // static art
  // ------------------------------------------------------------------------
  buildBar(): HTMLCanvasElement {
    const c = mkCanvas(W, BAR_H);
    const x = ctxOf(c);
    x.fillStyle = "#5b5348";
    x.fillRect(0, 0, W, BAR_H);
    const r = rng(7);
    for (let i = 0; i < 900; i++) {
      x.fillStyle = r() > 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.08)";
      x.fillRect((r() * W) | 0, (r() * BAR_H) | 0, 2, 1);
    }
    x.fillStyle = "#8e8474";
    x.fillRect(0, 0, W, 1);
    x.fillStyle = "#2a251f";
    x.fillRect(0, BAR_H - 1, W, 1);
    const panel = (x0: number, x1: number) => {
      x.fillStyle = "#2a241e";
      x.fillRect(x0, 2, x1 - x0, 28);
      x.fillStyle = "#14100c";
      x.fillRect(x0, 2, x1 - x0, 1);
      x.fillRect(x0, 2, 1, 28);
      x.fillStyle = "#8e8474";
      x.fillRect(x0, 29, x1 - x0, 1);
      x.fillRect(x1 - 1, 2, 1, 28);
    };
    panel(2, 48);
    panel(50, 104);
    panel(106, 142);
    panel(144, 176);
    panel(178, 232);
    panel(234, 250);
    panel(252, 318);
    const lab = "#c0a468";
    drawTextC(x, "AMMO", 25, 22, lab);
    drawTextC(x, "HEALTH", 77, 22, lab);
    drawTextC(x, "ARMS", 124, 4, lab);
    drawTextC(x, "ARMOR", 205, 22, lab);
    ["BULL", "SHEL"].forEach((s, i) => drawText(x, s, 256, 8 + i * 12, lab));
    // rivets
    x.fillStyle = "#a89c88";
    for (const px of [0, 177, 319]) x.fillRect(px, 14, 1, 4);
    return c;
  }

  buildLogo(): HTMLCanvasElement {
    const text = "HELLBOUND";
    const sc = 5;
    const w = textWidth(text, sc) + 16;
    const h = 7 * sc + 16;
    const c = mkCanvas(w, h);
    const x = ctxOf(c);
    // outline
    for (let dy = -3; dy <= 3; dy++)
      for (let dx = -3; dx <= 3; dx++) {
        if (dx * dx + dy * dy > 10) continue;
        drawText(x, text, 8 + dx, 8 + dy, "#000000", sc);
        drawText(x, text, 9 + dx, 8 + dy, "#000000", sc);
      }
    const fill = mkCanvas(w, h);
    const fx = ctxOf(fill);
    drawText(fx, text, 8, 8, "#ffffff", sc);
    drawText(fx, text, 9, 8, "#ffffff", sc);
    fx.globalCompositeOperation = "source-in";
    const g = fx.createLinearGradient(0, 8, 0, 8 + 7 * sc);
    g.addColorStop(0, "#ffe060");
    g.addColorStop(0.35, "#ff8a18");
    g.addColorStop(0.7, "#d02010");
    g.addColorStop(1, "#6a0808");
    fx.fillStyle = g;
    fx.fillRect(0, 0, w, h);
    x.drawImage(fill, 0, 0);
    return c;
  }

  // ------------------------------------------------------------------------
  // fire effect (title)
  // ------------------------------------------------------------------------
  stepFire(dt: number, intensity = 36) {
    this.fireAcc += dt;
    const fw = this.fireW,
      fh = this.fireH;
    while (this.fireAcc > 1 / 30) {
      this.fireAcc -= 1 / 30;
      for (let x = 0; x < fw; x++) this.fire[(fh - 1) * fw + x] = intensity;
      for (let y = 1; y < fh; y++)
        for (let x = 0; x < fw; x++) {
          const src = y * fw + x;
          const px = this.fire[src];
          if (px === 0) this.fire[src - fw] = 0;
          else {
            const r = (Math.random() * 3) | 0;
            let dst = src - r + 1;
            if (dst < fw) dst = fw;
            this.fire[dst - fw] = px - (r & 1) * 2 < 0 ? 0 : px - (r & 1) * 2;
          }
        }
    }
  }

  drawFire() {
    const d = new Uint32Array(this.fireImg.data.buffer);
    for (let i = 0; i < this.fire.length; i++) d[i] = this.firePal[this.fire[i]];
    ctxOf(this.fireCanvas).putImageData(this.fireImg, 0, 0);
    const ctx = this.ctx;
    ctx.fillStyle = "#050000";
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(this.fireCanvas, 0, H - this.fireH * 2, W, this.fireH * 2);
  }

  // ------------------------------------------------------------------------
  // main entry
  // ------------------------------------------------------------------------
  render(g: Game, dt: number) {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    switch (g.mode) {
      case "title":
        this.stepFire(dt);
        this.drawFire();
        this.drawTitle(g);
        return;
      case "skill":
        this.stepFire(dt, 30);
        this.drawFire();
        this.drawSkill(g);
        return;
      case "inter":
        this.drawInter(g);
        return;
      case "win":
        this.stepFire(dt, 36);
        this.drawFire();
        this.drawWin(g);
        return;
    }
    this.renderWorld(g);
    if (!g.showMap) this.drawWeapon(g);
    this.drawOverlays(g);
    this.drawBar(g);
    this.drawHudText(g);
    if (g.showMap) this.drawAutomap(g);
    if (g.paused) {
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fillRect(0, 0, W, VIEW_H);
      drawTextC(ctx, "PAUSED", W / 2, 66, "#ff4020", 4, "#000");
      drawTextC(ctx, "PRESS P OR ESC TO RESUME", W / 2, 106, "#e8d8a0", 1, "#000");
    }
  }

  // ------------------------------------------------------------------------
  // 3D view
  // ------------------------------------------------------------------------
  renderWorld(g: Game) {
    const { fb, zbuf, T } = this;
    const p = g.player;
    const w = g.w;
    const time = g.time;
    const dirX = Math.cos(p.a),
      dirY = Math.sin(p.a);
    const planeX = -dirY * PLANE,
      planeY = dirX * PLANE;
    const camZ = p.dead ? Math.max(0.14, 0.5 - p.deathT * 0.7) : 0.5;
    const bob = p.dead ? 0 : Math.sin(p.bobPhase) * p.moveAmt * 1.7;
    const horizon = Math.round(VIEW_H / 2 + bob);
    const boost = p.lightBoost * 0.3;
    const slimeFrame = T.slime[Math.floor(time * 4) & 3].d;

    for (let y = 0; y < VIEW_H; y++) {
      const fy = y + 0.5 - horizon;
      this.floorRow[y] = fy > 0 ? (camZ * PROJ) / fy : 0;
      this.ceilRow[y] = fy < 0 ? ((1 - camZ) * PROJ) / -fy : 0;
    }
    const floorTex = T.floors.map((t) => t.d);
    floorTex[1] = slimeFrame;
    const ceilTex = T.ceils.map((t) => t.d);
    const skyD = T.sky.d;
    const seen = g.seen;

    for (let x = 0; x < W; x++) {
      const camX = (2 * (x + 0.5)) / W - 1;
      const rdx = dirX + planeX * camX,
        rdy = dirY + planeY * camX;
      let mapX = Math.floor(p.x),
        mapY = Math.floor(p.y);
      const ddx = rdx === 0 ? 1e30 : Math.abs(1 / rdx);
      const ddy = rdy === 0 ? 1e30 : Math.abs(1 / rdy);
      let stepX: number, stepY: number, sdx: number, sdy: number;
      if (rdx < 0) {
        stepX = -1;
        sdx = (p.x - mapX) * ddx;
      } else {
        stepX = 1;
        sdx = (mapX + 1 - p.x) * ddx;
      }
      if (rdy < 0) {
        stepY = -1;
        sdy = (p.y - mapY) * ddy;
      } else {
        stepY = 1;
        sdy = (mapY + 1 - p.y) * ddy;
      }
      let side = 0;
      let prevIdx = mapY * w + mapX;
      let perp = 0;
      let hitTex: number = WALL.TECH;
      let hitLight = 0.4;
      let hitIdx = -1;
      this.sCount = 0;
      for (let iter = 0; iter < 70; iter++) {
        if (sdx < sdy) {
          sdx += ddx;
          mapX += stepX;
          side = 0;
        } else {
          sdy += ddy;
          mapY += stepY;
          side = 1;
        }
        perp = side === 0 ? sdx - ddx : sdy - ddy;
        if (mapX < 0 || mapY < 0 || mapX >= w || mapY >= g.h) {
          hitLight = g.lightMap[prevIdx];
          break;
        }
        const idx = mapY * w + mapX;
        const wl = g.walls[idx];
        if (wl === 0) {
          prevIdx = idx;
          continue;
        }
        const di = g.doorMap[idx];
        if (di >= 0) {
          const o = g.doors[di].open;
          if (o >= 0.995) {
            prevIdx = idx;
            continue;
          }
          if (o > 0.004) {
            if (this.sCount < 4) {
              const k = this.sCount++;
              this.sDist[k] = perp;
              this.sOpen[k] = o;
              this.sTex[k] = wl;
              this.sLight[k] = g.lightMap[prevIdx];
              this.sSide[k] = side;
              let wx = side === 0 ? p.y + perp * rdy : p.x + perp * rdx;
              wx -= Math.floor(wx);
              let tx = Math.floor(wx * 64);
              if ((side === 0 && rdx > 0) || (side === 1 && rdy < 0)) tx = 63 - tx;
              this.sTexX[k] = tx;
              seen[idx] = 1;
            }
            prevIdx = idx;
            continue;
          }
        }
        hitTex = wl;
        hitLight = g.lightMap[prevIdx];
        hitIdx = idx;
        seen[idx] = 1;
        break;
      }
      if (perp < 0.05) perp = 0.05;
      zbuf[x] = perp;
      // texture coordinate
      let wallX = side === 0 ? p.y + perp * rdy : p.x + perp * rdx;
      wallX -= Math.floor(wallX);
      let texX = Math.floor(wallX * 64);
      if ((side === 0 && rdx > 0) || (side === 1 && rdy < 0)) texX = 63 - texX;
      void hitIdx;

      const lineH = PROJ / perp;
      const top = horizon - lineH * (1 - camZ);
      const bottom = horizon + lineH * camZ;
      const y0 = Math.max(0, Math.ceil(top));
      const y1 = Math.min(VIEW_H - 1, Math.floor(bottom));

      // ceiling
      const skyU = ((((p.a + Math.atan(camX * PLANE)) / (Math.PI * 2)) * 1280) | 0) & 255;
      for (let y = 0; y < y0; y++) {
        const rd = this.ceilRow[y];
        const fx = p.x + rdx * rd,
          fy = p.y + rdy * rd;
        let cx = fx | 0,
          cy = fy | 0;
        if (fx < 0) cx = -1;
        if (fy < 0) cy = -1;
        if (cx < 0 || cy < 0 || cx >= w || cy >= g.h) {
          fb[y * W + x] = 0xff000000;
          continue;
        }
        const ci = cy * w + cx;
        const ct = g.ceilMap[ci];
        if (ct === CEIL.SKY) {
          let v = y - horizon + SKY_H - 6;
          if (v < 0) v = 0;
          if (v >= SKY_H) v = SKY_H - 1;
          const c = skyD[v * SKY_W + skyU];
          fb[y * W + x] = (c & 0x00ffffff) | 0xff000000;
          continue;
        }
        const c = ceilTex[ct][(((fy * 64) | 0) & 63) * 64 + (((fx * 64) | 0) & 63)];
        if (c >>> 24 === 254) {
          fb[y * W + x] = c | 0xff000000;
        } else {
          let b = g.lightMap[ci] - rd * FALL + boost;
          b = b < MINL ? MINL : b > 1 ? 1 : b;
          const bi = (b * 256) | 0;
          fb[y * W + x] =
            0xff000000 |
            ((((c >> 16) & 255) * bi >> 8) << 16) |
            ((((c >> 8) & 255) * bi >> 8) << 8) |
            (((c & 255) * bi) >> 8);
        }
      }
      // floor
      for (let y = Math.max(y1 + 1, 0); y < VIEW_H; y++) {
        const rd = this.floorRow[y];
        const fx = p.x + rdx * rd,
          fy = p.y + rdy * rd;
        let cx = fx | 0,
          cy = fy | 0;
        if (fx < 0) cx = -1;
        if (fy < 0) cy = -1;
        if (cx < 0 || cy < 0 || cx >= w || cy >= g.h) {
          fb[y * W + x] = 0xff000000;
          continue;
        }
        const ci = cy * w + cx;
        const c = floorTex[g.floorMap[ci]][(((fy * 64) | 0) & 63) * 64 + (((fx * 64) | 0) & 63)];
        if (c >>> 24 === 254) {
          fb[y * W + x] = c | 0xff000000;
        } else {
          let b = g.lightMap[ci] - rd * FALL + boost;
          b = b < MINL ? MINL : b > 1 ? 1 : b;
          const bi = (b * 256) | 0;
          fb[y * W + x] =
            0xff000000 |
            ((((c >> 16) & 255) * bi >> 8) << 16) |
            ((((c >> 8) & 255) * bi >> 8) << 8) |
            (((c & 255) * bi) >> 8);
        }
      }
      // wall
      this.wallColumn(x, T.walls[hitTex].d, texX, top, lineH, y0, y1, perp, side, hitLight, boost, 0);
      // door slices, far to near
      for (let k = this.sCount - 1; k >= 0; k--) {
        const dp = this.sDist[k];
        const dl = PROJ / dp;
        const dtop = horizon - dl * (1 - camZ);
        const dbottom = horizon + dl * camZ;
        const o = this.sOpen[k];
        const visBottom = dtop + (dbottom - dtop) * (1 - o);
        const dy0 = Math.max(0, Math.ceil(dtop));
        const dy1 = Math.min(VIEW_H - 1, Math.floor(visBottom));
        this.wallColumn(x, T.walls[this.sTex[k]].d, this.sTexX[k], dtop, dl, dy0, dy1, dp, this.sSide[k], this.sLight[k], boost, o);
        if (o < 0.5 && dp < zbuf[x]) zbuf[x] = dp;
      }
    }

    this.drawSprites(g, dirX, dirY, planeX, planeY, horizon, camZ, boost);
    this.ctx.putImageData(this.img, 0, 0);
  }

  wallColumn(
    x: number,
    tex: Uint32Array,
    texX: number,
    top: number,
    lineH: number,
    y0: number,
    y1: number,
    perp: number,
    side: number,
    light: number,
    boost: number,
    doorOpen: number,
  ) {
    const fb = this.fb;
    let b = light - perp * FALL + boost;
    if (side === 1) b *= 0.84;
    b = b < MINL ? MINL : b > 1 ? 1 : b;
    const bi = (b * 256) | 0;
    const step = 64 / lineH;
    let texPos = (y0 - top) * step + doorOpen * 64;
    for (let y = y0; y <= y1; y++) {
      let ty = texPos | 0;
      if (ty > 63) ty = 63;
      texPos += step;
      const c = tex[ty * 64 + texX];
      if (c >>> 24 === 254) fb[y * W + x] = c | 0xff000000;
      else
        fb[y * W + x] =
          0xff000000 |
          ((((c >> 16) & 255) * bi >> 8) << 16) |
          ((((c >> 8) & 255) * bi >> 8) << 8) |
          (((c & 255) * bi) >> 8);
    }
  }

  // ------------------------------------------------------------------------
  // sprites
  // ------------------------------------------------------------------------
  mobBitmap(m: Mob): Bitmap {
    const s: MobSprites = this.S[m.kind];
    switch (m.state) {
      case "idle":
        return s.stand;
      case "chase":
        return s.walk[Math.floor(m.anim) & 1];
      case "pain":
        return s.pain;
      case "windup":
        return m.fired ? s.fire : s.aim;
      case "dying":
        return s.death[Math.min(2, Math.floor(m.t / 0.18))];
      default:
        return s.death[2];
    }
  }

  drawSprites(g: Game, dirX: number, dirY: number, planeX: number, planeY: number, horizon: number, camZ: number, boost: number) {
    const p = g.player;
    const list = this.sprites;
    list.length = 0;
    const S = this.S;
    const add = (x: number, y: number, bmp: Bitmap, scale: number, z: number, center: boolean, full: boolean) => {
      const sx = x - p.x,
        sy = y - p.y;
      const invDet = 1 / (planeX * dirY - dirX * planeY);
      const tx = invDet * (dirY * sx - dirX * sy);
      const ty = invDet * (-planeY * sx + planeX * sy);
      if (ty < 0.12 || ty > 40) return;
      if (Math.abs(tx / ty) > 1.6) return;
      list.push({ x, y, bmp, scale, z, center, full, dist: ty, tx, ty });
    };
    for (const m of g.mobs) {
      const sc = m.kind === "caco" ? 0.95 : 1;
      const dead = m.state === "dead" || m.state === "dying";
      add(m.x, m.y, this.mobBitmap(m), sc, 0, false, false);
      void dead;
    }
    for (const it of g.items) add(it.x, it.y, S.props[it.kind][0], 1, 0, false, false);
    for (const pr of g.props) {
      if (pr.dead) continue;
      if (pr.kind === "barrel") add(pr.x, pr.y, S.props.barrel[0], 1, 0, false, false);
      else if (pr.kind === "lamp") add(pr.x, pr.y, S.props.lamp[0], 1, 0, false, true);
      else add(pr.x, pr.y, S.props["torch" + (Math.floor(g.time * 7 + pr.x * 3) & 1)][0], 1, 0, false, true);
    }
    for (const pj of g.projs) {
      const fr = (pj.kind === "imp" ? S.impBall : S.cacoBall)[Math.floor(pj.t * 12) & 1];
      add(pj.x, pj.y, fr, 0.4, 0.36, true, true);
    }
    for (const f of g.fx) {
      const k = f.t / f.dur;
      if (f.kind === "puff") add(f.x, f.y, S.puff[Math.min(2, (k * 3) | 0)], f.scale * (1 + k * 0.6), f.z, true, false);
      else if (f.kind === "blood") add(f.x, f.y, S.blood[Math.min(2, (k * 3) | 0)], f.scale, f.z, true, false);
      else add(f.x, f.y, S.boom[Math.min(3, (k * 4) | 0)], f.scale, f.z, true, true);
    }
    list.sort((a, b) => b.dist - a.dist);

    const fb = this.fb;
    const zbuf = this.zbuf;
    for (const s of list) {
      const ty = s.ty;
      const screenX = (W / 2) * (1 + s.tx / ty);
      const sh = (PROJ * s.scale) / ty;
      const sw = (FOCALX * s.scale) / ty;
      const zBottom = s.center ? s.z - s.scale / 2 : s.z;
      const bottom = horizon + ((camZ - zBottom) * PROJ) / ty;
      const top = bottom - sh;
      const left = screenX - sw / 2;
      const x0 = Math.max(0, Math.floor(left)),
        x1 = Math.min(W - 1, Math.floor(left + sw));
      const y0 = Math.max(0, Math.ceil(top)),
        y1 = Math.min(VIEW_H - 1, Math.floor(bottom));
      if (x1 < x0 || y1 < y0) continue;
      const cx = Math.floor(s.x),
        cy = Math.floor(s.y);
      let b = 1;
      if (!s.full) {
        const li = cy * g.w + cx;
        const L = li >= 0 && li < g.lightMap.length ? g.lightMap[li] : 0.5;
        b = L - ty * FALL + boost;
        b = b < MINL + 0.05 ? MINL + 0.05 : b > 1 ? 1 : b;
      }
      const bi = (b * 256) | 0;
      const data = s.bmp.data;
      const bw = s.bmp.w,
        bh = s.bmp.h;
      const stepY = bh / sh;
      for (let x = x0; x <= x1; x++) {
        if (ty >= zbuf[x]) continue;
        const tx = Math.min(bw - 1, Math.floor(((x - left) * bw) / sw));
        let texPos = (y0 - top) * stepY;
        for (let y = y0; y <= y1; y++) {
          const tyy = Math.min(bh - 1, texPos | 0);
          texPos += stepY;
          const c = data[tyy * bw + tx];
          if (c >>> 24 === 0) continue;
          fb[y * W + x] =
            0xff000000 |
            ((((c >> 16) & 255) * bi >> 8) << 16) |
            ((((c >> 8) & 255) * bi >> 8) << 8) |
            (((c & 255) * bi) >> 8);
        }
      }
    }
  }

  // ------------------------------------------------------------------------
  // weapon + overlays
  // ------------------------------------------------------------------------
  drawWeapon(g: Game) {
    const p = g.player;
    if (p.dead) return;
    const W_ = this.S.weapons;
    const t = p.fireT;
    let bmp: Bitmap;
    switch (p.cur) {
      case "pistol":
        bmp = t < 0.06 ? W_.pistol[1] : t < 0.17 ? W_.pistol[2] : W_.pistol[0];
        break;
      case "shotgun":
        bmp = t < 0.08 ? W_.shotgun[1] : t < 0.2 ? W_.shotgun[2] : t < 0.45 ? W_.shotgun[3] : t < 0.68 ? W_.shotgun[4] : W_.shotgun[0];
        break;
      default:
        bmp = t < 0.05 ? W_.chaingun[1 + (p.shots & 1)] : W_.chaingun[0];
        break;
    }
    const bobX = Math.sin(p.bobPhase) * p.moveAmt * 8;
    const bobY = (Math.sin(p.bobPhase * 2) * 0.5 + 0.5) * p.moveAmt * 4;
    let swapY = 0;
    if (p.swap) {
      const k = Math.min(1, p.swap.t / 0.13);
      swapY = (p.swap.phase === "lower" ? k : 1 - k) * 90;
    }
    const x = Math.round(W / 2 - bmp.w / 2 + bobX);
    const y = Math.round(VIEW_H - bmp.h + 6 + bobY + swapY);
    this.ctx.save();
    this.ctx.beginPath();
    this.ctx.rect(0, 0, W, VIEW_H);
    this.ctx.clip();
    this.ctx.drawImage(bmp.canvas, x, y);
    this.ctx.restore();
  }

  drawOverlays(g: Game) {
    const ctx = this.ctx;
    const p = g.player;
    if (p.hurtFlash > 0.01) {
      ctx.fillStyle = `rgba(210,0,0,${Math.min(0.65, p.hurtFlash * 0.7)})`;
      ctx.fillRect(0, 0, W, VIEW_H);
    }
    if (p.bonusFlash > 0.01) {
      ctx.fillStyle = `rgba(255,220,80,${Math.min(0.35, p.bonusFlash * 0.45)})`;
      ctx.fillRect(0, 0, W, VIEW_H);
    }
    if (p.dead) {
      ctx.fillStyle = `rgba(150,0,0,${Math.min(0.6, p.deathT * 0.5)})`;
      ctx.fillRect(0, 0, W, VIEW_H);
    }
    if (g.damageMap[Math.floor(p.y) * g.w + Math.floor(p.x)] > 0 && !p.dead) {
      ctx.fillStyle = "rgba(40,200,40,0.18)";
      ctx.fillRect(0, 0, W, VIEW_H);
    }
    if (g.fade > 0.01) {
      ctx.fillStyle = `rgba(0,0,0,${g.fade})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  drawHudText(g: Game) {
    const ctx = this.ctx;
    if (g.msgT > 0 && g.msg) {
      const a = Math.min(1, g.msgT * 2);
      ctx.globalAlpha = a;
      drawText(ctx, g.msg, 3, 3, "#e8d070", 1, "#000");
      ctx.globalAlpha = 1;
    }
    const p = g.player;
    if (g.mode === "dead" && p.deathT > 0.8) {
      drawTextC(ctx, "YOU DIED", W / 2, 54, "#ff2010", 5, "#000");
      if (g.deadWait > 1.5 && Math.floor(g.time * 2) % 2 === 0)
        drawTextC(ctx, "PRESS ENTER TO TRY AGAIN", W / 2, 104, "#f0e0a0", 1, "#000");
    }
    // crosshair-less like Doom; show tiny key hint on first seconds
    if (g.levelTime < 8 && g.levelIdx === 0 && g.mode === "play") {
      drawTextC(ctx, "WASD MOVE   MOUSE/ARROWS TURN   CLICK/F FIRE   SPACE USE", W / 2, 14, "#c8c8c8", 1, "#000");
    }
  }

  // ------------------------------------------------------------------------
  // status bar
  // ------------------------------------------------------------------------
  bigNum(s: string, rx: number, y: number) {
    const ctx = this.ctx;
    const x = rx - textWidth(s, 2) - 1;
    drawText(ctx, s, x, y, "#d42a1c", 2, "#1a0402");
    drawText(ctx, s, x + 1, y, "#e8503a", 2);
  }

  drawBar(g: Game) {
    const ctx = this.ctx;
    const p = g.player;
    ctx.drawImage(this.bar, 0, VIEW_H);
    const y = VIEW_H + 5;
    const def = WEAPON_DEFS[p.cur];
    this.bigNum(String(p[def.ammo]), 47, y);
    this.bigNum(String(Math.max(0, p.health)) + "%", 101, y);
    this.bigNum(String(p.armor) + "%", 229, y);
    // arms
    const owned = [true, p.have.shotgun, p.have.chaingun, false, false, false];
    for (let i = 0; i < 6; i++) {
      const cx = 111 + (i % 3) * 10,
        cy = VIEW_H + 12 + Math.floor(i / 3) * 9;
      const sel = (i === 0 && p.cur === "pistol") || (i === 1 && p.cur === "shotgun") || (i === 2 && p.cur === "chaingun");
      drawText(ctx, String(i + 2), cx, cy, owned[i] ? (sel ? "#ffffff" : "#e8c040") : "#6a6252");
    }
    // face
    const F = this.S.face;
    const tier = p.health > 80 ? 0 : p.health > 60 ? 1 : p.health > 40 ? 2 : p.health > 20 ? 3 : 4;
    let fb: Bitmap;
    if (p.dead) fb = F.dead;
    else if (p.grinT > 0) fb = F.grin[tier];
    else if (p.ouchT > 0) fb = F.ouch[tier];
    else fb = F.look[tier][p.faceLook + 1];
    ctx.drawImage(fb.canvas, 148, VIEW_H + 1);
    // keys
    const key = (col: string, hi: string, yy: number, has: boolean) => {
      if (!has) {
        ctx.fillStyle = "#1a1612";
        ctx.fillRect(238, yy, 8, 11);
        return;
      }
      ctx.fillStyle = "#000";
      ctx.fillRect(237, yy - 1, 10, 13);
      ctx.fillStyle = col;
      ctx.fillRect(238, yy, 8, 11);
      ctx.fillStyle = hi;
      ctx.fillRect(238, yy, 2, 11);
      ctx.fillStyle = "#101010";
      ctx.fillRect(240, yy + 2, 5, 3);
      ctx.fillStyle = hi;
      ctx.fillRect(240, yy + 7, 5, 1);
    };
    key("#2850e0", "#98b4ff", VIEW_H + 4, p.keyBlue);
    key("#e02828", "#ff9c9c", VIEW_H + 18, p.keyRed);
    // ammo table
    const rows: [number, number][] = [
      [p.bullets, MAX_AMMO.bullets],
      [p.shells, MAX_AMMO.shells],
    ];
    rows.forEach(([cur, max], i) => {
      const yy = VIEW_H + 8 + i * 12;
      drawTextR(ctx, String(cur), 292, yy, "#e8c040");
      drawText(ctx, "/", 293, yy, "#8a7a50");
      drawTextR(ctx, String(max), 315, yy, "#a89868");
    });
  }

  // ------------------------------------------------------------------------
  // automap
  // ------------------------------------------------------------------------
  drawAutomap(g: Game) {
    const ctx = this.ctx;
    const p = g.player;
    ctx.fillStyle = "rgba(0,0,0,0.84)";
    ctx.fillRect(0, 0, W, VIEW_H);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, VIEW_H);
    ctx.clip();
    const S = 7;
    const ox = W / 2 - p.x * S,
      oy = VIEW_H / 2 - p.y * S;
    const solid = (x: number, y: number) => {
      if (x < 0 || y < 0 || x >= g.w || y >= g.h) return true;
      const i = y * g.w + x;
      if (g.walls[i] === 0) return false;
      const di = g.doorMap[i];
      return di < 0 || g.doors[di].open < 0.5;
    };
    const line = (x1: number, y1: number, x2: number, y2: number, col: string) => {
      ctx.strokeStyle = col;
      ctx.beginPath();
      ctx.moveTo(Math.round(ox + x1 * S) + 0.5, Math.round(oy + y1 * S) + 0.5);
      ctx.lineTo(Math.round(ox + x2 * S) + 0.5, Math.round(oy + y2 * S) + 0.5);
      ctx.stroke();
    };
    ctx.lineWidth = 1;
    const minX = Math.max(0, Math.floor((0 - ox) / S)),
      maxX = Math.min(g.w - 1, Math.ceil((W - ox) / S));
    const minY = Math.max(0, Math.floor((0 - oy) / S)),
      maxY = Math.min(g.h - 1, Math.ceil((VIEW_H - oy) / S));
    for (let y = minY; y <= maxY; y++)
      for (let x = minX; x <= maxX; x++) {
        const i = y * g.w + x;
        if (!g.seen[i] || g.walls[i] === 0) continue;
        const di = g.doorMap[i];
        let col = "#c03020";
        if (di >= 0) col = g.doors[di].key === 1 ? "#4070ff" : g.doors[di].key === 2 ? "#ff4040" : "#e8c030";
        else if (g.walls[i] === WALL.SWITCH || g.walls[i] === WALL.SWITCH_ON) col = "#30e050";
        if (!solid(x, y - 1)) line(x, y, x + 1, y, col);
        if (!solid(x, y + 1)) line(x, y + 1, x + 1, y + 1, col);
        if (!solid(x - 1, y)) line(x, y, x, y + 1, col);
        if (!solid(x + 1, y)) line(x + 1, y, x + 1, y + 1, col);
      }
    // player arrow
    const px = W / 2,
      py = VIEW_H / 2;
    const ca = Math.cos(p.a),
      sa = Math.sin(p.a);
    ctx.fillStyle = "#f0f0f0";
    ctx.beginPath();
    ctx.moveTo(px + ca * 7, py + sa * 7);
    ctx.lineTo(px - ca * 4 - sa * 4, py - sa * 4 + ca * 4);
    ctx.lineTo(px - ca * 2, py - sa * 2);
    ctx.lineTo(px - ca * 4 + sa * 4, py - sa * 4 - ca * 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    drawText(ctx, `E1M${g.levelIdx + 1}: ${g.level.name}`, 3, VIEW_H - 10, "#e8c040", 1, "#000");
  }

  // ------------------------------------------------------------------------
  // screens
  // ------------------------------------------------------------------------
  drawSkull(x: number, y: number, t: number) {
    drawPixelArt(this.ctx, SKULL_A, Math.floor(t * 3) % 2 ? SKULL_PAL_A : SKULL_PAL_B, x, y, 2);
  }

  drawTitle(g: Game) {
    const ctx = this.ctx;
    const bob = Math.sin(g.time * 2) * 2;
    ctx.drawImage(this.logo, Math.round(W / 2 - this.logo.width / 2), 14 + bob);
    drawTextC(ctx, "AN OLD-SCHOOL FIRST PERSON SHOOTER", W / 2, 66, "#e8d8a8", 1, "#000");
    drawTextC(ctx, "THREE LEVELS. ONE MARINE. NO MERCY.", W / 2, 78, "#c8a878", 1, "#000");
    if (Math.floor(g.time * 2.2) % 2 === 0) drawTextC(ctx, "PRESS ENTER", W / 2, 104, "#ffffff", 2, "#300");
    ctx.fillStyle = "rgba(0,0,0,0.62)";
    ctx.fillRect(0, 140, W, 60);
    const lines = [
      "WASD MOVE - ARROWS/MOUSE TURN - SHIFT RUN",
      "CLICK / F FIRE - SPACE / E USE DOORS",
      "1-4 WEAPONS - TAB MAP - M MUSIC - P PAUSE",
    ];
    lines.forEach((s, i) => drawTextC(ctx, s, W / 2, 148 + i * 10, "#f0d8b0", 1, "#200"));
    drawTextC(ctx, "FIND THE KEYCARDS. REACH THE EXIT.", W / 2, 186, "#ffd060", 1, "#200");
  }

  drawSkill(g: Game) {
    const ctx = this.ctx;
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(0, 0, W, H);
    drawTextC(ctx, "CHOOSE YOUR FATE", W / 2, 20, "#ff5028", 3, "#200");
    SKILLS.forEach((s, i) => {
      const y = 62 + i * 24;
      const sel = g.menuSel === i;
      drawTextC(ctx, s, W / 2 + 6, y, sel ? "#ffe070" : "#c89060", 1, "#000");
      if (sel) this.drawSkull(W / 2 - textWidth(s) / 2 - 28, y - 7, g.time);
    });
    drawTextC(ctx, "UP/DOWN TO CHOOSE - ENTER TO BEGIN - ESC BACK", W / 2, 150, "#e0d0b0", 1, "#000");
  }

  drawInter(g: Game) {
    const ctx = this.ctx;
    ctx.fillStyle = "#1a0606";
    ctx.fillRect(0, 0, W, H);
    // brick-ish pattern
    ctx.fillStyle = "#240a08";
    for (let y = 0; y < H; y += 10)
      for (let x = ((y / 10) % 2) * 10; x < W; x += 20) ctx.fillRect(x, y, 19, 9);
    const t = g.interT;
    drawTextC(ctx, `E1M${g.levelIdx + 1}: ${g.level.name}`, W / 2, 16, "#ffcc40", 2, "#000");
    drawTextC(ctx, "FINISHED", W / 2, 38, "#ff4020", 3, "#000");
    const pct = (a: number, b: number) => (b === 0 ? 100 : Math.floor((a * 100) / b));
    const anim = Math.min(1, Math.max(0, (t - 0.4) / 1.2));
    const k = Math.floor(pct(g.kills, g.totalKills) * anim);
    const it = Math.floor(pct(g.itemsGot, g.totalItems) * anim);
    const mm = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
    const row = (label: string, val: string, y: number) => {
      drawText(ctx, label, 60, y, "#e8c070", 2, "#000");
      drawTextR(ctx, val, 262, y, "#ffffff", 2, "#000");
    };
    row("KILLS", `${k}%`, 76);
    row("ITEMS", `${it}%`, 96);
    row("TIME", mm(g.levelTime), 116);
    row("PAR", mm(g.level.par), 136);
    if (t > 1.8 && Math.floor(g.time * 2) % 2 === 0) {
      const next = LEVELS[g.levelIdx + 1];
      drawTextC(ctx, next ? `NEXT: ${next.name} - PRESS ENTER` : "PRESS ENTER", W / 2, 172, "#f0e0a0", 1, "#000");
    }
  }

  drawWin(g: Game) {
    const ctx = this.ctx;
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fillRect(0, 0, W, H);
    drawTextC(ctx, "THE END", W / 2, 14, "#ff4020", 4, "#200");
    const text = [
      "YOU HAVE CLEANSED HELL KEEP AND",
      "SENT THE DEMON HORDE BACK TO THE",
      "PIT THEY CRAWLED OUT OF.",
      "",
      "THE PORTAL IS SEALED. THE SILENCE",
      "IS ALMOST TOO QUIET...",
      "",
      "BUT YOU'VE EARNED YOUR REST,",
      "MARINE. OR HAVE YOU?",
    ];
    const chars = Math.floor(g.interT * 28);
    let used = 0;
    text.forEach((line, i) => {
      const n = Math.max(0, Math.min(line.length, chars - used));
      used += line.length;
      drawTextC(ctx, line.slice(0, n), W / 2, 52 + i * 11, "#f4e8c0", 1, "#000");
    });
    if (g.interT > 1 && Math.floor(g.time * 2) % 2 === 0) drawTextC(ctx, "PRESS ENTER", W / 2, 176, "#ffffff", 1, "#200");
  }
}

