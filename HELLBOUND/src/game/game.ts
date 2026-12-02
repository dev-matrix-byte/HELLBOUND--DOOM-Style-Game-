// Game state + simulation (no rendering).
import { audio, SoundName } from "./audio";
import { CELL_CHARS, LEVELS, LevelDef, WALL_CHARS } from "./levels";
import { CEIL, WALL } from "./textures";

export type Mode = "title" | "skill" | "play" | "dead" | "inter" | "win";
export type MobKind = "zombie" | "imp" | "demon" | "caco";
export type MobState = "idle" | "chase" | "windup" | "pain" | "dying" | "dead";
export type WeaponId = "pistol" | "shotgun" | "chaingun";

export interface Input {
  down: Set<string>;
  pressed: Set<string>;
  mouseDX: number;
  mouseDown: boolean;
  wheel: number;
}

export interface Mob {
  id: number;
  kind: MobKind;
  x: number;
  y: number;
  hp: number;
  state: MobState;
  t: number;
  cool: number;
  anim: number;
  fired: boolean;
  atk: "melee" | "hitscan" | "missile";
  wake: number;
  strafe: number;
  strafeDir: number;
  stuck: number;
  counted: boolean;
}

export interface Item {
  kind: string; // sprite key
  x: number;
  y: number;
  taken: boolean;
  counted: boolean;
}

export interface Prop {
  kind: "barrel" | "lamp" | "torch";
  x: number;
  y: number;
  hp: number;
  dead: boolean;
  fuse: number;
}

export interface Proj {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: "imp" | "caco";
  dmg: number;
  life: number;
  t: number;
}

export interface Fx {
  x: number;
  y: number;
  z: number;
  kind: "puff" | "blood" | "boom";
  t: number;
  dur: number;
  scale: number;
}

export interface Door {
  x: number;
  y: number;
  idx: number;
  open: number;
  state: "closed" | "opening" | "open" | "closing";
  timer: number;
  key: 0 | 1 | 2;
}

export interface Player {
  x: number;
  y: number;
  a: number;
  health: number;
  armor: number;
  bullets: number;
  shells: number;
  have: Record<WeaponId, boolean>;
  cur: WeaponId;
  swap: { phase: "lower" | "raise"; t: number; target: WeaponId } | null;
  fireT: number;
  shots: number;
  keyBlue: boolean;
  keyRed: boolean;
  bobPhase: number;
  moveAmt: number;
  hurtFlash: number;
  bonusFlash: number;
  lightBoost: number;
  ouchT: number;
  grinT: number;
  faceLook: number;
  faceLookT: number;
  slimeT: number;
  dead: boolean;
  deathT: number;
  kick: number;
}

export interface Snapshot {
  health: number;
  armor: number;
  bullets: number;
  shells: number;
  have: Record<WeaponId, boolean>;
  cur: WeaponId;
}

export const MOB_DEFS: Record<
  MobKind,
  { hp: number; speed: number; radius: number; pain: number; aim: number; end: number; ranged: boolean; stopDist: number }
> = {
  zombie: { hp: 20, speed: 1.7, radius: 0.28, pain: 0.85, aim: 0.5, end: 0.85, ranged: true, stopDist: 3.5 },
  imp: { hp: 60, speed: 2.1, radius: 0.3, pain: 0.7, aim: 0.5, end: 0.8, ranged: true, stopDist: 1.0 },
  demon: { hp: 150, speed: 3.3, radius: 0.36, pain: 0.45, aim: 0.28, end: 0.6, ranged: false, stopDist: 0.8 },
  caco: { hp: 400, speed: 1.8, radius: 0.4, pain: 0.2, aim: 0.7, end: 1.05, ranged: true, stopDist: 2.5 },
};

export const WEAPON_DEFS: Record<
  WeaponId,
  { ammo: "bullets" | "shells"; rate: number; pellets: number; spread: number; name: string }
> = {
  pistol: { ammo: "bullets", rate: 0.4, pellets: 1, spread: 0.012, name: "pistol" },
  shotgun: { ammo: "shells", rate: 1.0, pellets: 7, spread: 0.07, name: "shotgun" },
  chaingun: { ammo: "bullets", rate: 0.105, pellets: 1, spread: 0.045, name: "chaingun" },
};

export const SKILLS = ["I'M TOO YOUNG TO DIE.", "HURT ME PLENTY.", "ULTRA-VIOLENCE."];
export const MAX_AMMO = { bullets: 200, shells: 50 };

const rnd = Math.random;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export interface RayHit {
  hit: boolean;
  dist: number;
  idx: number;
  mx: number;
  my: number;
  side: number;
}

export class Game {
  mode: Mode = "title";
  paused = false;
  skill = 1;
  menuSel = 0;
  time = 0; // global clock
  levelIdx = 0;
  level!: LevelDef;
  w = 0;
  h = 0;
  walls = new Uint8Array(0);
  floorMap = new Uint8Array(0);
  ceilMap = new Uint8Array(0);
  lightMap = new Float32Array(0);
  damageMap = new Uint8Array(0);
  seen = new Uint8Array(0);
  doorMap = new Int16Array(0);
  doors: Door[] = [];
  flow = new Int16Array(0);
  flowCell = -1;
  flowT = 0;
  player!: Player;
  mobs: Mob[] = [];
  items: Item[] = [];
  props: Prop[] = [];
  projs: Proj[] = [];
  fx: Fx[] = [];
  msg = "";
  msgT = 0;
  levelTime = 0;
  kills = 0;
  totalKills = 0;
  itemsGot = 0;
  totalItems = 0;
  exitT = -1;
  showMap = false;
  fade = 1;
  deadWait = 0;
  snapshot: Snapshot | null = null;
  interT = 0;
  nextId = 1;
  musicWanted = false;
  bannerT = 0;

  constructor() {
    this.loadLevel(0, null);
    this.mode = "title";
  }

  // ------------------------------------------------------------------------
  // setup
  // ------------------------------------------------------------------------
  newPlayer(snap: Snapshot | null): Player {
    return {
      x: 0,
      y: 0,
      a: 0,
      health: snap?.health ?? 100,
      armor: snap?.armor ?? 0,
      bullets: snap?.bullets ?? 50,
      shells: snap?.shells ?? 0,
      have: snap ? { ...snap.have } : { pistol: true, shotgun: false, chaingun: false },
      cur: snap?.cur ?? "pistol",
      swap: null,
      fireT: 1,
      shots: 0,
      keyBlue: false,
      keyRed: false,
      bobPhase: 0,
      moveAmt: 0,
      hurtFlash: 0,
      bonusFlash: 0,
      lightBoost: 0,
      ouchT: 0,
      grinT: 0,
      faceLook: 0,
      faceLookT: 1,
      slimeT: 0,
      dead: false,
      deathT: 0,
      kick: 0,
    };
  }

  takeSnapshot(): Snapshot {
    const p = this.player;
    return { health: p.health, armor: p.armor, bullets: p.bullets, shells: p.shells, have: { ...p.have }, cur: p.cur };
  }

  loadLevel(idx: number, snap: Snapshot | null) {
    this.levelIdx = idx;
    const L = LEVELS[idx];
    this.level = L;
    const w = (this.w = L.map[0].length);
    const h = (this.h = L.map.length);
    this.walls = new Uint8Array(w * h);
    this.floorMap = new Uint8Array(w * h);
    this.ceilMap = new Uint8Array(w * h);
    this.lightMap = new Float32Array(w * h);
    this.damageMap = new Uint8Array(w * h);
    this.seen = new Uint8Array(w * h);
    this.doorMap = new Int16Array(w * h).fill(-1);
    this.flow = new Int16Array(w * h);
    this.flowCell = -1;
    this.doors = [];
    this.mobs = [];
    this.items = [];
    this.props = [];
    this.projs = [];
    this.fx = [];
    this.kills = 0;
    this.itemsGot = 0;
    this.levelTime = 0;
    this.exitT = -1;
    this.showMap = false;
    this.fade = 1;
    this.deadWait = 0;
    this.nextId = 1;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const ch = L.map[y][x];
        const idx = y * w + x;
        const cd = CELL_CHARS[ch];
        if (cd) {
          this.floorMap[idx] = cd.floor;
          this.ceilMap[idx] = cd.ceil;
          this.lightMap[idx] = cd.light;
          this.damageMap[idx] = cd.damage ?? 0;
        } else {
          const base = CELL_CHARS["."];
          this.floorMap[idx] = base.floor;
          this.ceilMap[idx] = base.ceil;
          this.lightMap[idx] = base.light;
          this.walls[idx] = WALL_CHARS[ch] ?? WALL.TECH;
          if (ch === "D" || ch === "b" || ch === "r") {
            this.doorMap[idx] = this.doors.length;
            this.doors.push({ x, y, idx, open: 0, state: "closed", timer: 0, key: ch === "b" ? 1 : ch === "r" ? 2 : 0 });
          }
        }
      }
    this.player = this.newPlayer(snap);
    this.player.x = L.start.x;
    this.player.y = L.start.y;
    this.player.a = L.start.angle;
    let n = 0;
    for (const t of L.things) {
      const x = t.x + 0.5,
        y = t.y + 0.5;
      switch (t.ch) {
        case "z":
        case "i":
        case "d":
        case "c": {
          n++;
          if (this.skill === 0 && n % 3 === 0 && t.ch !== "c") break;
          this.spawnMob(t.ch === "z" ? "zombie" : t.ch === "i" ? "imp" : t.ch === "d" ? "demon" : "caco", x, y);
          break;
        }
        case "h":
          this.addItem("stim", x, y);
          break;
        case "j":
          this.addItem("medikit", x, y);
          break;
        case "a":
          this.addItem("clip", x, y);
          break;
        case "e":
          this.addItem("shells", x, y);
          break;
        case "v":
          this.addItem("armor", x, y);
          break;
        case "g":
          this.addItem("shotgun", x, y);
          break;
        case "u":
          this.addItem("chaingun", x, y);
          break;
        case "K":
          this.addItem("keyBlue", x, y);
          break;
        case "L":
          this.addItem("keyRed", x, y);
          break;
        case "q":
          this.props.push({ kind: "barrel", x, y, hp: 20, dead: false, fuse: 0 });
          break;
        case "l":
          this.props.push({ kind: "lamp", x, y, hp: 1, dead: false, fuse: 0 });
          break;
        case "f":
          this.props.push({ kind: "torch", x, y, hp: 1, dead: false, fuse: 0 });
          break;
      }
    }
    this.totalKills = this.mobs.length;
    this.totalItems = this.items.length;
    this.snapshot = this.takeSnapshot();
    this.computeFlow();
    this.msg = `E1M${idx + 1}: ${L.name}`;
    this.msgT = 3.5;
  }

  spawnMob(kind: MobKind, x: number, y: number, counted = true) {
    this.mobs.push({
      id: this.nextId++,
      kind,
      x,
      y,
      hp: MOB_DEFS[kind].hp,
      state: "idle",
      t: 0,
      cool: 1,
      anim: rnd() * 4,
      fired: false,
      atk: "melee",
      wake: rnd() * 0.3,
      strafe: 0,
      strafeDir: 1,
      stuck: 0,
      counted,
    });
  }

  addItem(kind: string, x: number, y: number, counted = true) {
    this.items.push({ kind, x, y, taken: false, counted });
  }

  startGame(skill: number) {
    this.skill = skill;
    this.loadLevel(0, null);
    this.mode = "play";
    this.paused = false;
    audio.startMusic(0);
  }

  restartLevel() {
    const s = this.snapshot ? { ...this.snapshot, health: Math.max(100, this.snapshot.health) } : null;
    this.loadLevel(this.levelIdx, s);
    this.mode = "play";
    audio.startMusic(this.levelIdx);
  }

  // ------------------------------------------------------------------------
  // world queries
  // ------------------------------------------------------------------------
  say(s: string) {
    this.msg = s;
    this.msgT = 2.6;
  }

  sfx(name: SoundName, x?: number, y?: number) {
    audio.play(name, x, y);
  }

  solidCell(cx: number, cy: number): boolean {
    if (cx < 0 || cy < 0 || cx >= this.w || cy >= this.h) return true;
    const idx = cy * this.w + cx;
    if (this.walls[idx] === 0) return false;
    const di = this.doorMap[idx];
    if (di >= 0) return this.doors[di].open < 0.75;
    return true;
  }

  castGrid(ox: number, oy: number, dx: number, dy: number, maxD: number, use = false): RayHit {
    let mx = Math.floor(ox),
      my = Math.floor(oy);
    const ddx = dx === 0 ? 1e30 : Math.abs(1 / dx);
    const ddy = dy === 0 ? 1e30 : Math.abs(1 / dy);
    let stepX: number, stepY: number, sideX: number, sideY: number;
    if (dx < 0) {
      stepX = -1;
      sideX = (ox - mx) * ddx;
    } else {
      stepX = 1;
      sideX = (mx + 1 - ox) * ddx;
    }
    if (dy < 0) {
      stepY = -1;
      sideY = (oy - my) * ddy;
    } else {
      stepY = 1;
      sideY = (my + 1 - oy) * ddy;
    }
    let dist = 0,
      side = 0;
    for (let i = 0; i < 80; i++) {
      if (sideX < sideY) {
        dist = sideX;
        sideX += ddx;
        mx += stepX;
        side = 0;
      } else {
        dist = sideY;
        sideY += ddy;
        my += stepY;
        side = 1;
      }
      if (dist > maxD) return { hit: false, dist: maxD, idx: -1, mx, my, side };
      if (mx < 0 || my < 0 || mx >= this.w || my >= this.h) return { hit: true, dist, idx: -1, mx, my, side };
      const idx = my * this.w + mx;
      if (this.walls[idx] !== 0) {
        const di = this.doorMap[idx];
        if (di >= 0 && this.doors[di].open >= (use ? 0.95 : 0.6)) continue;
        return { hit: true, dist, idx, mx, my, side };
      }
    }
    return { hit: false, dist: maxD, idx: -1, mx, my, side };
  }

  los(x0: number, y0: number, x1: number, y1: number): boolean {
    const dx = x1 - x0,
      dy = y1 - y0;
    const d = Math.hypot(dx, dy);
    if (d < 0.01) return true;
    return !this.castGrid(x0, y0, dx / d, dy / d, d).hit;
  }

  entityBlocked(x: number, y: number, r: number, self: Mob | "player"): boolean {
    for (const m of this.mobs) {
      if (m === self || m.state === "dead" || m.state === "dying") continue;
      const rr = r + MOB_DEFS[m.kind].radius;
      if (Math.abs(m.x - x) < rr && Math.abs(m.y - y) < rr && Math.hypot(m.x - x, m.y - y) < rr) return true;
    }
    for (const p of this.props) {
      if (p.dead) continue;
      const pr = p.kind === "barrel" ? 0.3 : p.kind === "lamp" ? 0.18 : 0.15;
      if (Math.hypot(p.x - x, p.y - y) < r + pr) return true;
    }
    if (self !== "player") {
      const p = this.player;
      if (!p.dead && Math.hypot(p.x - x, p.y - y) < r + 0.25) return true;
    }
    return false;
  }

  blockedAt(x: number, y: number, r: number, self: Mob | "player"): boolean {
    if (
      this.solidCell(Math.floor(x - r), Math.floor(y - r)) ||
      this.solidCell(Math.floor(x + r), Math.floor(y - r)) ||
      this.solidCell(Math.floor(x - r), Math.floor(y + r)) ||
      this.solidCell(Math.floor(x + r), Math.floor(y + r))
    )
      return true;
    return this.entityBlocked(x, y, r, self);
  }

  tryMove(e: { x: number; y: number }, r: number, dx: number, dy: number, self: Mob | "player") {
    const ox = e.x,
      oy = e.y;
    if (!this.blockedAt(e.x + dx, e.y, r, self)) e.x += dx;
    if (!this.blockedAt(e.x, e.y + dy, r, self)) e.y += dy;
    return Math.hypot(e.x - ox, e.y - oy);
  }

  // BFS flow field from player for monster pathing
  computeFlow() {
    const { w, h } = this;
    const p = this.player;
    const sx = Math.floor(p.x),
      sy = Math.floor(p.y);
    this.flowCell = sy * w + sx;
    const f = this.flow;
    f.fill(-1);
    const q = new Int32Array(w * h);
    let qh = 0,
      qt = 0;
    f[this.flowCell] = 0;
    q[qt++] = this.flowCell;
    while (qh < qt) {
      const c = q[qh++];
      const cx = c % w,
        cy = (c / w) | 0;
      const d = f[c];
      for (let k = 0; k < 4; k++) {
        const nx = cx + (k === 0 ? 1 : k === 1 ? -1 : 0);
        const ny = cy + (k === 2 ? 1 : k === 3 ? -1 : 0);
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = ny * w + nx;
        if (f[ni] !== -1) continue;
        if (this.walls[ni] !== 0) {
          const di = this.doorMap[ni];
          if (di < 0 || this.doors[di].key !== 0) continue;
        }
        f[ni] = d + 1;
        q[qt++] = ni;
      }
    }
  }

  // ------------------------------------------------------------------------
  // main update
  // ------------------------------------------------------------------------
  update(dtRaw: number, inp: Input) {
    const dt = Math.min(dtRaw, 0.05);
    this.time += dt;
    const pr = (k: string) => inp.pressed.has(k);

    if (this.mode === "title") {
      if (pr("Enter") || pr("Space") || inp.mouseDown) {
        this.mode = "skill";
        this.menuSel = this.skill;
        this.sfx("select");
      }
      return;
    }
    if (this.mode === "skill") {
      if (pr("ArrowUp") || pr("KeyW")) {
        this.menuSel = (this.menuSel + 2) % 3;
        this.sfx("menu");
      }
      if (pr("ArrowDown") || pr("KeyS")) {
        this.menuSel = (this.menuSel + 1) % 3;
        this.sfx("menu");
      }
      if (pr("Digit1")) this.menuSel = 0;
      if (pr("Digit2")) this.menuSel = 1;
      if (pr("Digit3")) this.menuSel = 2;
      if (pr("Enter") || pr("Space")) {
        this.sfx("select");
        this.startGame(this.menuSel);
      }
      if (pr("Escape")) this.mode = "title";
      return;
    }
    if (this.mode === "inter") {
      this.interT += dt;
      if ((pr("Enter") || pr("Space")) && this.interT > 0.6) {
        this.sfx("select");
        if (this.levelIdx + 1 >= LEVELS.length) {
          this.mode = "win";
          this.interT = 0;
          audio.stopMusic();
        } else {
          const snap = this.takeSnapshot();
          this.loadLevel(this.levelIdx + 1, snap);
          this.mode = "play";
          audio.startMusic(this.levelIdx);
        }
      }
      return;
    }
    if (this.mode === "win") {
      this.interT += dt;
      if ((pr("Enter") || pr("Space")) && this.interT > 1) {
        this.mode = "title";
        this.loadLevel(0, null);
        this.mode = "title";
      }
      return;
    }

    // play / dead
    if (this.mode === "play" && (pr("KeyP") || pr("Escape"))) this.paused = !this.paused;
    if (pr("KeyM")) audio.setMusic(!audio.musicOn);
    if (this.paused) return;
    if (pr("Tab")) this.showMap = !this.showMap;

    this.fade = Math.max(0, this.fade - dt * 1.4);
    this.levelTime += dt;
    if (this.msgT > 0) this.msgT -= dt;

    const p = this.player;
    audio.setListener(p.x, p.y, p.a);

    if (this.mode === "dead") {
      p.deathT += dt;
      this.deadWait += dt;
      if (this.deadWait > 1.5 && (pr("Enter") || pr("Space") || inp.mouseDown)) this.restartLevel();
    } else {
      this.updatePlayer(dt, inp);
    }
    this.updateDoors(dt);
    this.updateMobs(dt);
    this.updateProps(dt);
    this.updateProjs(dt);
    for (const f of this.fx) f.t += dt;
    this.fx = this.fx.filter((f) => f.t < f.dur);

    if (this.exitT >= 0) {
      this.exitT -= dt;
      if (this.exitT < 0) {
        this.mode = "inter";
        this.interT = 0;
        this.exitT = -1;
        audio.stopMusic();
      }
    }
  }

  // ------------------------------------------------------------------------
  // player
  // ------------------------------------------------------------------------
  updatePlayer(dt: number, inp: Input) {
    const p = this.player;
    const kd = (k: string) => inp.down.has(k);
    const pr = (k: string) => inp.pressed.has(k);
    const run = kd("ShiftLeft") || kd("ShiftRight");

    // turning
    let turn = 0;
    if (kd("ArrowLeft")) turn -= 1;
    if (kd("ArrowRight")) turn += 1;
    p.a += turn * (run ? 3.4 : 2.4) * dt + inp.mouseDX * 0.0024;
    p.a = ((p.a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);

    // movement
    let fwd = 0,
      side = 0;
    if (kd("KeyW") || kd("ArrowUp")) fwd += 1;
    if (kd("KeyS") || kd("ArrowDown")) fwd -= 1;
    if (kd("KeyD")) side += 1;
    if (kd("KeyA")) side -= 1;
    const cos = Math.cos(p.a),
      sin = Math.sin(p.a);
    let vx = cos * fwd - sin * side;
    let vy = sin * fwd + cos * side;
    const len = Math.hypot(vx, vy);
    let moved = 0;
    if (len > 0) {
      const sp = (run ? 6.2 : 4.4) * dt;
      vx = (vx / len) * sp;
      vy = (vy / len) * sp;
      moved = this.tryMove(p, 0.25, vx, vy, "player") / dt;
    }
    p.moveAmt += (clamp(moved / 4.4, 0, 1.3) - p.moveAmt) * Math.min(1, dt * 10);
    p.bobPhase += dt * (6 + p.moveAmt * 5) * (p.moveAmt > 0.05 ? 1 : 0.2);

    // flow field
    const cell = Math.floor(p.y) * this.w + Math.floor(p.x);
    if (cell !== this.flowCell) this.computeFlow();

    // automap exploration around player
    const px = Math.floor(p.x),
      py = Math.floor(p.y);
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const x = px + i,
          y = py + j;
        if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.seen[y * this.w + x] = 1;
      }

    // damage floors
    if (this.damageMap[cell] > 0) {
      p.slimeT += dt;
      if (p.slimeT >= 0.8) {
        p.slimeT = 0;
        this.hurtPlayer(this.damageMap[cell], null, null, true);
        this.sfx("slime");
      }
    } else p.slimeT = 0;

    // timers
    p.hurtFlash = Math.max(0, p.hurtFlash - dt * 1.4);
    p.bonusFlash = Math.max(0, p.bonusFlash - dt * 2);
    p.lightBoost = Math.max(0, p.lightBoost - dt * 6);
    p.ouchT = Math.max(0, p.ouchT - dt);
    p.grinT = Math.max(0, p.grinT - dt);
    p.kick = Math.max(0, p.kick - dt * 5);
    p.faceLookT -= dt;
    if (p.faceLookT <= 0) {
      p.faceLookT = 0.5 + rnd() * 1.5;
      const r = rnd();
      p.faceLook = r < 0.5 ? 0 : r < 0.75 ? -1 : 1;
    }
    p.fireT += dt;

    // weapon switching
    const want: WeaponId | null = pr("Digit1") || pr("Digit2") ? "pistol" : pr("Digit3") ? "shotgun" : pr("Digit4") ? "chaingun" : null;
    if (want) this.selectWeapon(want);
    if (inp.wheel !== 0) {
      const order: WeaponId[] = ["pistol", "shotgun", "chaingun"].filter((w) => p.have[w as WeaponId]) as WeaponId[];
      const target = p.swap ? p.swap.target : p.cur;
      let i = order.indexOf(target);
      i = (i + (inp.wheel > 0 ? 1 : -1) + order.length) % order.length;
      this.selectWeapon(order[i]);
    }
    if (p.swap) {
      p.swap.t += dt;
      if (p.swap.phase === "lower" && p.swap.t >= 0.13) {
        p.cur = p.swap.target;
        p.swap = { phase: "raise", t: 0, target: p.cur };
        p.fireT = 1;
      } else if (p.swap.phase === "raise" && p.swap.t >= 0.13) p.swap = null;
    }

    // fire
    const firing = kd("ControlLeft") || kd("ControlRight") || kd("KeyF") || inp.mouseDown;
    if (firing && !p.swap) this.tryFire();

    // use
    if (pr("Space") || pr("KeyE")) this.useAction();

    // pickups
    for (const it of this.items) {
      if (it.taken) continue;
      if (Math.abs(it.x - p.x) < 0.6 && Math.abs(it.y - p.y) < 0.6 && this.pickup(it)) {
        it.taken = true;
        if (it.counted) this.itemsGot++;
        p.bonusFlash = Math.min(0.6, p.bonusFlash + 0.35);
      }
    }
    this.items = this.items.filter((i) => !i.taken);
  }

  selectWeapon(w: WeaponId) {
    const p = this.player;
    if (!p.have[w]) return;
    const cur = p.swap ? p.swap.target : p.cur;
    if (w === cur) return;
    p.swap = { phase: "lower", t: 0, target: w };
  }

  hasAmmo(w: WeaponId) {
    const d = WEAPON_DEFS[w];
    return this.player[d.ammo] > 0;
  }

  tryFire() {
    const p = this.player;
    const def = WEAPON_DEFS[p.cur];
    if (p.fireT < def.rate) return;
    if (!this.hasAmmo(p.cur)) {
      // auto switch
      const prefs: WeaponId[] = ["chaingun", "shotgun", "pistol"];
      const alt = prefs.find((w) => p.have[w] && this.hasAmmo(w));
      if (alt) this.selectWeapon(alt);
      else if (p.fireT > 0.5) {
        this.sfx("dryfire");
        p.fireT = 0.3;
      }
      return;
    }
    p[def.ammo]--;
    p.fireT = 0;
    p.shots++;
    p.lightBoost = 1;
    p.kick = 1;
    this.sfx(p.cur === "shotgun" ? "shotgun" : p.cur === "chaingun" ? "chaingun" : "pistol");
    if (p.cur === "shotgun") {
      window.setTimeout(() => this.sfx("pump"), 450);
    }
    for (let i = 0; i < def.pellets; i++) {
      const ang = p.a + (rnd() - 0.5) * 2 * def.spread * (p.cur === "chaingun" && p.shots <= 1 ? 0 : 1);
      this.hitscanPlayer(ang);
    }
    this.alertNoise();
  }

  hitscanPlayer(ang: number) {
    const p = this.player;
    const dx = Math.cos(ang),
      dy = Math.sin(ang);
    const wall = this.castGrid(p.x, p.y, dx, dy, 40);
    let best = wall.dist;
    let target: Mob | Prop | null = null;
    const test = (tx: number, ty: number, r: number): number => {
      const vx = tx - p.x,
        vy = ty - p.y;
      const along = vx * dx + vy * dy;
      if (along < 0.05 || along > best) return -1;
      const perp = Math.abs(-vx * dy + vy * dx);
      return perp < r ? along : -1;
    };
    for (const m of this.mobs) {
      if (m.state === "dead" || m.state === "dying") continue;
      const a = test(m.x, m.y, MOB_DEFS[m.kind].radius + 0.05);
      if (a >= 0) {
        best = a;
        target = m;
      }
    }
    for (const pr of this.props) {
      if (pr.dead || pr.kind !== "barrel") continue;
      const a = test(pr.x, pr.y, 0.3);
      if (a >= 0) {
        best = a;
        target = pr;
      }
    }
    const hx = p.x + dx * (best - 0.08),
      hy = p.y + dy * (best - 0.08);
    const dmg = 5 * (1 + Math.floor(rnd() * 3));
    if (target && !("state" in target)) {
      this.fx.push({ x: hx, y: hy, z: 0.3 + rnd() * 0.3, kind: "puff", t: 0, dur: 0.3, scale: 0.2 });
      this.damageProp(target, dmg);
    } else if (target) {
      this.fx.push({ x: hx, y: hy, z: 0.35 + rnd() * 0.25, kind: "blood", t: 0, dur: 0.35, scale: 0.28 });
      this.damageMob(target, dmg);
    } else if (wall.hit) {
      this.fx.push({ x: hx, y: hy, z: 0.3 + rnd() * 0.35, kind: "puff", t: 0, dur: 0.3, scale: 0.16 });
    }
  }

  alertNoise() {
    for (const m of this.mobs) {
      if (m.state !== "idle") continue;
      const c = Math.floor(m.y) * this.w + Math.floor(m.x);
      const f = this.flow[c];
      if (f >= 0 && f <= 18) this.wakeMob(m);
    }
  }

  useAction() {
    const p = this.player;
    const r = this.castGrid(p.x, p.y, Math.cos(p.a), Math.sin(p.a), 1.6, true);
    if (!r.hit || r.idx < 0) return;
    const di = this.doorMap[r.idx];
    if (di >= 0) {
      const d = this.doors[di];
      if (d.key === 1 && !p.keyBlue) {
        this.say("YOU NEED A BLUE KEYCARD TO OPEN THIS DOOR");
        this.sfx("noway");
        return;
      }
      if (d.key === 2 && !p.keyRed) {
        this.say("YOU NEED A RED KEYCARD TO OPEN THIS DOOR");
        this.sfx("noway");
        return;
      }
      this.openDoor(d);
      return;
    }
    if (this.walls[r.idx] === WALL.SWITCH) {
      this.walls[r.idx] = WALL.SWITCH_ON;
      this.sfx("switch");
      this.exitT = 1.1;
      this.say("LEVEL COMPLETE!");
    }
  }

  pickup(it: Item): boolean {
    const p = this.player;
    const am = this.skill === 0 ? 2 : 1;
    switch (it.kind) {
      case "stim":
        if (p.health >= 100) return false;
        p.health = Math.min(100, p.health + 10);
        this.say("PICKED UP A STIMPACK.");
        break;
      case "medikit":
        if (p.health >= 100) return false;
        p.health = Math.min(100, p.health + 25);
        this.say("PICKED UP A MEDIKIT.");
        break;
      case "clip":
        if (p.bullets >= MAX_AMMO.bullets) return false;
        p.bullets = Math.min(MAX_AMMO.bullets, p.bullets + 10 * am);
        this.say("PICKED UP A CLIP.");
        break;
      case "shells":
        if (p.shells >= MAX_AMMO.shells) return false;
        p.shells = Math.min(MAX_AMMO.shells, p.shells + 4 * am);
        this.say("PICKED UP 4 SHOTGUN SHELLS.");
        break;
      case "armor":
        if (p.armor >= 100) return false;
        p.armor = 100;
        this.say("PICKED UP THE ARMOR.");
        break;
      case "shotgun":
        p.have.shotgun = true;
        p.shells = Math.min(MAX_AMMO.shells, p.shells + 8);
        this.say("YOU GOT THE SHOTGUN!");
        this.sfx("weapon");
        p.grinT = 1.6;
        this.selectWeapon("shotgun");
        return true;
      case "chaingun":
        p.have.chaingun = true;
        p.bullets = Math.min(MAX_AMMO.bullets, p.bullets + 20);
        this.say("YOU GOT THE CHAINGUN!");
        this.sfx("weapon");
        p.grinT = 1.6;
        this.selectWeapon("chaingun");
        return true;
      case "keyBlue":
        p.keyBlue = true;
        this.say("PICKED UP A BLUE KEYCARD.");
        this.sfx("key");
        return true;
      case "keyRed":
        p.keyRed = true;
        this.say("PICKED UP A RED KEYCARD.");
        this.sfx("key");
        return true;
      default:
        return false;
    }
    this.sfx("pickup");
    return true;
  }

  hurtPlayer(amount: number, sx: number | null, sy: number | null, silent = false) {
    const p = this.player;
    if (p.dead) return;
    void sx;
    void sy;
    amount = Math.max(1, Math.round(amount * [0.5, 1, 1.5][this.skill]));
    if (p.armor > 0) {
      const save = Math.min(p.armor, Math.floor(amount / 3));
      p.armor -= save;
      amount -= save;
    }
    p.health -= amount;
    p.hurtFlash = Math.min(1, p.hurtFlash + 0.2 + amount * 0.018);
    p.ouchT = amount >= 15 ? 0.7 : 0.35;
    if (!silent) this.sfx("painPlayer");
    if (p.health <= 0) {
      p.health = 0;
      p.dead = true;
      p.deathT = 0;
      this.mode = "dead";
      this.deadWait = 0;
      this.sfx("diePlayer");
      audio.stopMusic();
    }
  }

  // ------------------------------------------------------------------------
  // doors
  // ------------------------------------------------------------------------
  openDoor(d: Door) {
    if (d.state === "closed" || d.state === "closing") {
      d.state = "opening";
      this.sfx("door", d.x + 0.5, d.y + 0.5);
    } else if (d.state === "open") d.timer = 0;
  }

  doorBlocked(d: Door): boolean {
    const cx = d.x + 0.5,
      cy = d.y + 0.5;
    const p = this.player;
    if (!p.dead && Math.abs(p.x - cx) < 0.8 && Math.abs(p.y - cy) < 0.8) return true;
    for (const m of this.mobs) {
      if (m.state === "dead" || m.state === "dying") continue;
      if (Math.abs(m.x - cx) < 0.8 && Math.abs(m.y - cy) < 0.8) return true;
    }
    return false;
  }

  updateDoors(dt: number) {
    for (const d of this.doors) {
      switch (d.state) {
        case "opening":
          d.open = Math.min(1, d.open + dt * 1.7);
          if (d.open >= 1) {
            d.state = "open";
            d.timer = 0;
          }
          break;
        case "open":
          d.timer += dt;
          if (d.timer > 5 && !this.doorBlocked(d)) {
            d.state = "closing";
            this.sfx("doorclose", d.x + 0.5, d.y + 0.5);
          }
          break;
        case "closing":
          d.open = Math.max(0, d.open - dt * 1.7);
          if (this.doorBlocked(d) && d.open < 0.95) {
            d.state = "opening";
          } else if (d.open <= 0) d.state = "closed";
          break;
      }
    }
  }

  // ------------------------------------------------------------------------
  // monsters
  // ------------------------------------------------------------------------
  wakeMob(m: Mob) {
    if (m.state !== "idle") return;
    m.state = "chase";
    m.t = 0;
    m.cool = 0.4 + rnd() * 0.8;
    const s: SoundName = m.kind === "zombie" ? "sightZombie" : m.kind === "imp" ? "sightImp" : m.kind === "demon" ? "sightDemon" : "sightCaco";
    this.sfx(s, m.x, m.y);
  }

  damageMob(m: Mob, dmg: number) {
    if (m.state === "dead" || m.state === "dying") return;
    m.hp -= dmg;
    if (m.state === "idle") this.wakeMob(m);
    if (m.hp <= 0) {
      this.killMob(m);
      return;
    }
    if (rnd() < MOB_DEFS[m.kind].pain) {
      m.state = "pain";
      m.t = 0;
      m.fired = false;
      this.sfx("painMob", m.x, m.y);
    }
  }

  killMob(m: Mob) {
    m.state = "dying";
    m.t = 0;
    if (m.counted) this.kills++;
    const s: SoundName = m.kind === "zombie" ? "dieZombie" : m.kind === "imp" ? "dieImp" : m.kind === "demon" ? "dieDemon" : "dieCaco";
    this.sfx(s, m.x, m.y);
    if (m.kind === "zombie") this.addItem("clip", m.x, m.y, false);
  }

  damageProp(pr: Prop, dmg: number) {
    if (pr.kind !== "barrel" || pr.dead) return;
    pr.hp -= dmg;
    if (pr.hp <= 0) {
      pr.dead = true;
      pr.fuse = 0.18;
    }
  }

  explode(x: number, y: number) {
    this.fx.push({ x, y, z: 0.5, kind: "boom", t: 0, dur: 0.6, scale: 1.6 });
    this.sfx("boom", x, y);
    const R = 3.2;
    const apply = (ex: number, ey: number): number => {
      const d = Math.hypot(ex - x, ey - y);
      if (d > R) return 0;
      if (d > 0.8 && !this.los(x, y, ex, ey)) return 0;
      return Math.floor(110 * (1 - d / R)) + 6;
    };
    for (const m of this.mobs) {
      if (m.state === "dead" || m.state === "dying") continue;
      const dmg = apply(m.x, m.y);
      if (dmg > 0) this.damageMob(m, dmg);
    }
    for (const pr of this.props) {
      if (pr.dead || pr.kind !== "barrel") continue;
      if (apply(pr.x, pr.y) > 0) this.damageProp(pr, 999);
    }
    const p = this.player;
    if (!p.dead) {
      const dmg = apply(p.x, p.y);
      if (dmg > 0) {
        // barrels hurt the player a bit less than monsters
        this.hurtPlayer(Math.floor(dmg * 0.8), x, y);
        p.lightBoost = 1;
      }
    }
  }

  updateProps(dt: number) {
    for (const pr of this.props) {
      if (pr.dead && pr.fuse > 0) {
        pr.fuse -= dt;
        if (pr.fuse <= 0) this.explode(pr.x, pr.y);
      }
    }
    this.props = this.props.filter((p) => !(p.dead && p.fuse <= 0));
  }

  updateMobs(dt: number) {
    const p = this.player;
    const cdMul = [1.4, 1, 0.7][this.skill];
    const spMul = [0.9, 1, 1.15][this.skill];
    for (const m of this.mobs) {
      const def = MOB_DEFS[m.kind];
      m.t += dt;
      m.cool -= dt;
      const dx = p.x - m.x,
        dy = p.y - m.y;
      const dist = Math.hypot(dx, dy);

      switch (m.state) {
        case "dead":
          break;
        case "dying":
          if (m.t > 0.55) m.state = "dead";
          break;
        case "idle": {
          m.wake -= dt;
          if (m.wake <= 0) {
            m.wake = 0.2;
            if (!p.dead && dist < 22 && this.los(m.x, m.y, p.x, p.y)) this.wakeMob(m);
          }
          break;
        }
        case "pain":
          if (m.t > 0.3) {
            m.state = "chase";
            m.t = 0;
          }
          break;
        case "windup": {
          // face + execute attack
          if (!m.fired && m.t >= def.aim) {
            m.fired = true;
            this.mobAttack(m, dist);
          }
          if (m.t >= def.end) {
            m.state = "chase";
            m.t = 0;
            m.cool = (m.kind === "demon" ? 0.5 + rnd() * 0.4 : 0.9 + rnd() * 1.4) * cdMul;
          }
          break;
        }
        case "chase": {
          if (p.dead) break;
          const sees = this.los(m.x, m.y, p.x, p.y);
          // attack decision
          if (m.cool <= 0 && sees) {
            let chosen: Mob["atk"] | null = null;
            if (m.kind === "demon") {
              if (dist < 1.25) chosen = "melee";
            } else if (m.kind === "zombie") {
              if (dist < 18 && rnd() < 0.7) chosen = "hitscan";
            } else if (m.kind === "imp") {
              if (dist < 1.5) chosen = "melee";
              else if (dist < 20 && rnd() < 0.6) chosen = "missile";
            } else {
              if (dist < 1.7) chosen = "melee";
              else if (dist < 22 && rnd() < 0.7) chosen = "missile";
            }
            if (chosen) {
              m.state = "windup";
              m.atk = chosen;
              m.t = 0;
              m.fired = false;
              break;
            }
            m.cool = 0.25;
          }
          // movement
          const speed = def.speed * spMul;
          let tx = p.x,
            ty = p.y;
          let advance = true;
          if (sees && dist < def.stopDist) advance = false;
          if (!sees) {
            const t = this.flowTarget(m);
            if (t) {
              tx = t[0];
              ty = t[1];
            }
          }
          let mvx = 0,
            mvy = 0;
          const tdx = tx - m.x,
            tdy = ty - m.y;
          const tl = Math.hypot(tdx, tdy) || 1;
          if (advance) {
            mvx = tdx / tl;
            mvy = tdy / tl;
          } else if (m.strafe > 0) {
            mvx = (-tdy / tl) * m.strafeDir * 0.6;
            mvy = (tdx / tl) * m.strafeDir * 0.6;
          }
          if (m.strafe > 0) {
            m.strafe -= dt;
            // blend a sidestep if stuck
            mvx += (-tdy / tl) * m.strafeDir * 0.8;
            mvy += (tdx / tl) * m.strafeDir * 0.8;
          }
          if (!advance && m.strafe <= 0 && rnd() < dt * 0.8) {
            m.strafe = 0.5 + rnd() * 0.8;
            m.strafeDir = rnd() < 0.5 ? -1 : 1;
          }
          const ml = Math.hypot(mvx, mvy);
          if (ml > 0.001) {
            mvx /= ml;
            mvy /= ml;
            // door check
            const ahead = this.doorMap[Math.floor(m.y + mvy * 0.7) * this.w + Math.floor(m.x + mvx * 0.7)];
            if (ahead >= 0) {
              const d = this.doors[ahead];
              if (d.key === 0 && (d.state === "closed" || d.state === "closing")) this.openDoor(d);
            }
            const step = speed * dt;
            const moved = this.tryMove(m, def.radius, mvx * step, mvy * step, m);
            m.anim += dt * 4;
            if (moved < step * 0.3) {
              m.stuck += dt;
              if (m.stuck > 0.35) {
                m.stuck = 0;
                m.strafe = 0.6;
                m.strafeDir = rnd() < 0.5 ? -1 : 1;
              }
            } else m.stuck = 0;
          }
          break;
        }
      }
    }
  }

  flowTarget(m: Mob): [number, number] | null {
    const { w, h, flow } = this;
    const cx = Math.floor(m.x),
      cy = Math.floor(m.y);
    const cur = flow[cy * w + cx];
    if (cur < 0) return null;
    let best = cur,
      bx = cx,
      by = cy;
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        if (!i && !j) continue;
        const nx = cx + i,
          ny = cy + j;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const v = flow[ny * w + nx];
        if (v < 0) continue;
        if (i && j && (flow[cy * w + nx] < 0 || flow[ny * w + cx] < 0)) continue;
        // diagonal must not clip walls
        if (i && j && (this.walls[cy * w + nx] !== 0 || this.walls[ny * w + cx] !== 0)) continue;
        const score = v + (i && j ? 0.3 : 0);
        if (score < best) {
          best = score;
          bx = nx;
          by = ny;
        }
      }
    return [bx + 0.5, by + 0.5];
  }

  mobAttack(m: Mob, dist: number) {
    const p = this.player;
    if (p.dead) return;
    switch (m.atk) {
      case "melee": {
        if (dist < (m.kind === "caco" ? 2.0 : 1.6)) {
          if (m.kind === "demon") {
            this.sfx("bite", m.x, m.y);
            this.hurtPlayer(4 * (1 + Math.floor(rnd() * 10)), m.x, m.y);
          } else if (m.kind === "caco") {
            this.sfx("bite", m.x, m.y);
            this.hurtPlayer(10 * (1 + Math.floor(rnd() * 6)), m.x, m.y);
          } else {
            this.sfx("claw", m.x, m.y);
            this.hurtPlayer(3 * (1 + Math.floor(rnd() * 8)), m.x, m.y);
          }
        } else this.sfx("claw", m.x, m.y);
        break;
      }
      case "hitscan": {
        this.sfx("pistol", m.x, m.y);
        const chance = clamp(0.92 - dist * 0.045, 0.2, 0.85);
        if (this.los(m.x, m.y, p.x, p.y) && rnd() < chance) this.hurtPlayer(3 * (1 + Math.floor(rnd() * 5)), m.x, m.y);
        else {
          // miss puff somewhere behind the player
          const a = Math.atan2(p.y - m.y, p.x - m.x) + (rnd() - 0.5) * 0.2;
          const r = this.castGrid(m.x, m.y, Math.cos(a), Math.sin(a), 30);
          this.fx.push({
            x: m.x + Math.cos(a) * (r.dist - 0.1),
            y: m.y + Math.sin(a) * (r.dist - 0.1),
            z: 0.3 + rnd() * 0.3,
            kind: "puff",
            t: 0,
            dur: 0.3,
            scale: 0.16,
          });
        }
        break;
      }
      case "missile": {
        const a = Math.atan2(p.y - m.y, p.x - m.x);
        const sp = m.kind === "caco" ? 4.6 : 5.2;
        this.sfx("fireball", m.x, m.y);
        this.projs.push({
          x: m.x + Math.cos(a) * 0.4,
          y: m.y + Math.sin(a) * 0.4,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          kind: m.kind === "caco" ? "caco" : "imp",
          dmg: m.kind === "caco" ? 5 * (1 + Math.floor(rnd() * 8)) : 3 * (1 + Math.floor(rnd() * 8)),
          life: 0,
          t: 0,
        });
        break;
      }
    }
  }

  updateProjs(dt: number) {
    const p = this.player;
    const keep: Proj[] = [];
    for (const pr of this.projs) {
      let alive = true;
      pr.t += dt;
      const steps = Math.max(1, Math.ceil((Math.hypot(pr.vx, pr.vy) * dt) / 0.12));
      for (let i = 0; i < steps && alive; i++) {
        pr.x += (pr.vx * dt) / steps;
        pr.y += (pr.vy * dt) / steps;
        if (this.solidCellForProj(Math.floor(pr.x), Math.floor(pr.y))) {
          alive = false;
        } else if (!p.dead && Math.hypot(pr.x - p.x, pr.y - p.y) < 0.38) {
          this.hurtPlayer(pr.dmg, pr.x, pr.y);
          alive = false;
        }
      }
      if (pr.t > 8) alive = false;
      if (alive) keep.push(pr);
      else {
        this.fx.push({ x: pr.x - pr.vx * 0.03, y: pr.y - pr.vy * 0.03, z: 0.3, kind: "boom", t: 0, dur: 0.4, scale: 0.55 });
        this.sfx("hit", pr.x, pr.y);
      }
    }
    this.projs = keep;
  }

  solidCellForProj(cx: number, cy: number): boolean {
    if (cx < 0 || cy < 0 || cx >= this.w || cy >= this.h) return true;
    const idx = cy * this.w + cx;
    if (this.walls[idx] === 0) return false;
    const di = this.doorMap[idx];
    if (di >= 0) return this.doors[di].open < 0.6;
    return true;
  }

  isSky(idx: number) {
    return this.ceilMap[idx] === CEIL.SKY;
  }
}
