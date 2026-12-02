// Level definitions built with a tiny map-builder DSL.
import { CEIL, FLOOR, WALL } from "./textures";

export interface CellDef {
  floor: number;
  ceil: number;
  light: number;
  damage?: number;
}

/** floor-type characters */
export const CELL_CHARS: Record<string, CellDef> = {
  ".": { floor: FLOOR.TECH, ceil: CEIL.TECH, light: 0.62 },
  ",": { floor: FLOOR.TECH, ceil: CEIL.LIGHT, light: 0.95 },
  ":": { floor: FLOOR.TECH, ceil: CEIL.TECH, light: 0.4 },
  "~": { floor: FLOOR.SLIME, ceil: CEIL.TECH, light: 0.82, damage: 5 },
  _: { floor: FLOOR.HELL, ceil: CEIL.HELL, light: 0.68 },
  "-": { floor: FLOOR.ROCK, ceil: CEIL.SKY, light: 0.9 },
};

/** wall-type characters -> wall texture id */
export const WALL_CHARS: Record<string, number> = {
  "#": WALL.TECH,
  B: WALL.BRICK,
  G: WALL.MARBLE,
  H: WALL.HELL,
  M: WALL.METAL,
  C: WALL.COMPUTER,
  X: WALL.SWITCH,
  S: WALL.STONE,
  D: WALL.DOOR,
  b: WALL.DOOR_BLUE,
  r: WALL.DOOR_RED,
};

export interface Thing {
  x: number;
  y: number;
  ch: string;
}

export interface LevelDef {
  name: string;
  map: string[];
  things: Thing[];
  start: { x: number; y: number; angle: number };
  par: number;
  theme: "tech" | "hell";
}

class MB {
  g: string[][];
  things: Thing[] = [];
  constructor(
    public w: number,
    public h: number,
  ) {
    this.g = Array.from({ length: h }, () => Array.from({ length: w }, () => "#"));
  }
  put(x: number, y: number, c: string) {
    this.g[y][x] = c;
  }
  shell(x: number, y: number, w: number, h: number, wall: string) {
    for (let j = y - 1; j <= y + h; j++)
      for (let i = x - 1; i <= x + w; i++) if (this.g[j][i] === "#") this.g[j][i] = wall;
  }
  carve(x: number, y: number, w: number, h: number, c = ".") {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.g[j][i] = c;
  }
  room(x: number, y: number, w: number, h: number, opt: { wall?: string; floor?: string } = {}) {
    this.shell(x, y, w, h, opt.wall ?? "#");
    this.carve(x, y, w, h, opt.floor ?? ".");
  }
  hcor(x1: number, x2: number, y: number, c = ".") {
    for (let x = x1; x <= x2; x++) this.g[y][x] = c;
  }
  vcor(y1: number, y2: number, x: number, c = ".") {
    for (let y = y1; y <= y2; y++) this.g[y][x] = c;
  }
  thing(x: number, y: number, ch: string) {
    this.things.push({ x, y, ch });
  }
  many(ch: string, pts: number[][]) {
    for (const [x, y] of pts) this.thing(x, y, ch);
  }
  build(name: string, start: { x: number; y: number; angle: number }, par: number, theme: "tech" | "hell"): LevelDef {
    return { name, map: this.g.map((r) => r.join("")), things: this.things, start, par, theme };
  }
}

// ---------------------------------------------------------------------------
// E1M1  HANGAR
// ---------------------------------------------------------------------------
function level1(): LevelDef {
  const m = new MB(40, 30);
  m.room(3, 22, 9, 6, { floor: "." });
  m.room(18, 18, 11, 10, { floor: "," });
  m.room(17, 8, 12, 6, { wall: "C", floor: "." });
  m.room(3, 8, 10, 8, { wall: "G", floor: "." });
  m.room(32, 20, 6, 8, { wall: "B", floor: ":" });
  m.room(31, 3, 7, 7, { wall: "M", floor: "," });
  // nukage pool with a safe bridge and island
  m.carve(4, 10, 8, 5, "~");
  m.carve(7, 10, 2, 5, ".");
  m.carve(6, 10, 4, 2, ".");
  // corridors and doors
  m.hcor(12, 16, 25);
  m.put(17, 25, "D");
  m.vcor(16, 21, 7);
  m.put(7, 21, "D");
  m.hcor(13, 15, 11);
  m.put(16, 11, "D");
  m.vcor(14, 17, 23);
  m.put(23, 17, "D");
  m.hcor(29, 31, 23);
  m.put(29, 23, "D");
  m.vcor(10, 19, 34);
  m.put(34, 19, "b");
  m.put(34, 2, "X");
  // things
  m.many("a", [[4, 23], [20, 27], [32, 26]]);
  m.many("h", [[10, 27], [12, 15], [4, 27]]);
  m.thing(11, 22, "q");
  m.many("q", [[28, 27], [28, 26], [36, 27], [37, 27]]);
  m.many("l", [[19, 19], [27, 19], [19, 26], [27, 26]]);
  m.many("z", [[10, 23], [22, 21], [24, 25], [26, 22], [20, 9], [22, 11], [4, 9], [11, 9]]);
  m.many("i", [[24, 12], [27, 11], [36, 21], [35, 25]]);
  m.thing(35, 23, "d");
  m.thing(27, 9, "g");
  m.many("f", [[17, 8], [28, 8], [31, 3], [37, 3]]);
  m.many("e", [[18, 12], [32, 21], [33, 21], [32, 8]]);
  m.thing(7, 10, "K");
  m.thing(5, 12, "v");
  m.thing(36, 8, "j");
  return m.build("HANGAR", { x: 5.5, y: 25.5, angle: 0 }, 150, "tech");
}

// ---------------------------------------------------------------------------
// E1M2  TOXIN REFINERY
// ---------------------------------------------------------------------------
function level2(): LevelDef {
  const m = new MB(44, 34);
  m.room(3, 27, 7, 5, { floor: "," });
  m.room(14, 12, 15, 11, { floor: ":" });
  m.room(2, 12, 9, 9, { wall: "C", floor: "." });
  m.room(14, 3, 15, 7, { wall: "M", floor: ":" });
  m.room(32, 12, 9, 11, { wall: "H", floor: "_" });
  m.room(32, 27, 9, 5, { wall: "B", floor: "." });
  m.room(33, 2, 7, 5, { wall: "M", floor: "," });
  // nukage lake with cross-shaped bridge
  m.carve(17, 14, 9, 7, "~");
  m.carve(21, 14, 1, 7, ".");
  m.carve(17, 17, 9, 1, ".");
  // connections
  m.vcor(24, 26, 6);
  m.put(6, 26, "D");
  m.hcor(6, 21, 24);
  m.put(21, 23, "D");
  m.hcor(11, 12, 16);
  m.put(13, 16, "D");
  m.put(21, 10, ".");
  m.put(21, 11, "b");
  m.hcor(29, 31, 17);
  m.put(31, 17, "r");
  m.vcor(24, 26, 36);
  m.put(36, 23, "D");
  m.vcor(7, 11, 36);
  m.put(36, 11, "D");
  m.put(36, 1, "X");
  // things
  m.many("a", [[4, 28], [9, 31], [19, 22], [33, 14], [33, 29]]);
  m.many("h", [[8, 28], [15, 22], [27, 12]]);
  m.many("l", [[14, 12], [28, 12], [14, 22], [28, 22]]);
  m.thing(19, 15, "v");
  m.many("z", [[20, 22], [24, 22], [8, 14], [9, 19], [34, 21], [38, 21]]);
  m.many("i", [[15, 14], [27, 14], [15, 20], [27, 20], [4, 14], [34, 14], [38, 16], [35, 19], [18, 6], [24, 8]]);
  m.many("d", [[6, 18], [9, 14], [16, 8], [26, 5], [36, 16]]);
  m.thing(6, 16, "K");
  m.thing(21, 4, "L");
  m.many("q", [[16, 5], [26, 8], [21, 8], [4, 19], [39, 13], [39, 21]]);
  m.many("f", [[14, 3], [28, 3], [32, 12], [40, 12]]);
  m.many("e", [[3, 20], [19, 5], [23, 5], [34, 29], [38, 29], [34, 3]]);
  m.thing(36, 29, "u");
  m.many("j", [[30 + 8, 31], [4, 12], [38, 6]]);
  m.thing(33, 31, "v");
  m.thing(37, 3, "j");
  return m.build("TOXIN REFINERY", { x: 5.5, y: 29.5, angle: 0 }, 240, "tech");
}

// ---------------------------------------------------------------------------
// E1M3  HELL KEEP
// ---------------------------------------------------------------------------
function level3(): LevelDef {
  const m = new MB(43, 36);
  m.room(3, 24, 6, 7, { wall: "H", floor: "_" });
  m.room(12, 10, 19, 17, { wall: "S", floor: "-" });
  m.room(2, 3, 7, 9, { wall: "G", floor: "_" });
  m.room(34, 3, 7, 9, { wall: "H", floor: "_" });
  m.room(15, 2, 13, 3, { wall: "H", floor: "_" });
  m.room(14, 31, 15, 3, { wall: "M", floor: "," });
  // courtyard pillars
  for (const [x, y] of [[16, 14], [16, 22], [26, 14], [26, 22], [20, 17], [21, 17], [20, 18], [21, 18]]) m.put(x, y, x >= 20 && x <= 21 ? "G" : "S");
  // connections
  m.hcor(9, 10, 25);
  m.put(11, 25, "D");
  m.hcor(9, 10, 10);
  m.put(11, 10, "D");
  m.hcor(31, 33, 10);
  m.put(31, 10, "D");
  m.vcor(5, 8, 21);
  m.put(21, 9, "b");
  m.put(21, 6, "r");
  m.put(21, 1, "X");
  m.vcor(28, 30, 21);
  m.put(21, 27, "D");
  // things
  m.many("a", [[4, 25], [13, 25], [30, 25], [4, 10]]);
  m.many("h", [[7, 29], [13, 11]]);
  m.many("f", [[12, 13], [30, 13], [12, 23], [30, 23], [3, 24], [8, 24]]);
  m.many("q", [[15, 18], [27, 18], [21, 12], [21, 24]]);
  m.many("z", [[14, 12], [28, 24], [24, 12], [18, 24]]);
  m.many("i", [[14, 24], [28, 12], [19, 13], [23, 23], [4, 5], [7, 5], [35, 5], [39, 5]]);
  m.many("d", [[18, 15], [24, 20], [14, 18], [28, 16], [17, 3], [25, 3]]);
  m.many("c", [[21, 21], [37, 9], [21, 3]]);
  m.thing(5, 6, "K");
  m.thing(37, 5, "L");
  m.many("e", [[3, 10], [38, 10], [16, 33], [26, 33], [21, 32]]);
  m.many("j", [[3, 8], [19, 32], [23, 32], [35, 10]]);
  m.many("v", [[16, 32], [26, 32]]);
  m.many("a", [[18, 33], [24, 33]]);
  m.thing(21, 33, "u");
  m.thing(5, 4, "g");
  return m.build("HELL KEEP", { x: 5.5, y: 27.5, angle: 0 }, 300, "hell");
}

export const LEVELS: LevelDef[] = [level1(), level2(), level3()];
