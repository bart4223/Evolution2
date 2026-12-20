import { DEFAULT_COLOR, GREEN_SHADES, shiftHue } from "./colors.ts";
import { findColony } from "./colonies.ts";
import type { Rng } from "./rng.ts";
import { createRng, randomSeed } from "./rng.ts";
import type { Rule } from "./rules.ts";
import { LIFE } from "./rules.ts";

export type Edge = "bounded" | "torus";

/** Default habitat size of the original (80 x 80 cells). */
export const DEFAULT_SIZE = 80;
export const MAX_SIZE = 500;

export interface HabitatOptions {
  width: number;
  height: number;
  edge?: Edge;
  rule?: Rule;
  rng?: Rng;
}

export interface Stats {
  /** Number of generations calculated since the last clear. */
  generation: number;
  /** Living creatures right now. */
  count: number;
  /** Highest number of living creatures seen since the last clear. */
  maxCount: number;
  /** Age of the oldest creature, as of the last generation step. */
  maxAge: number;
}

export interface Creature {
  color: number;
  age: number;
}

/** Everything needed to put a habitat back exactly as it was (the rule, edge and size are not part of it). */
export interface HabitatSnapshot {
  alive: Uint8Array;
  age: Uint32Array;
  color: Uint32Array;
  generation: number;
  count: number;
  maxCount: number;
  maxAge: number;
  rngState: number;
  species: Array<[number, Rule]>;
}

/** One kind of creature in an evolving habitat: its color and the rule it lives by. */
export interface Species {
  color: number;
  count: number;
  rule: Rule;
}

/** More species than this are never created by mutation. */
export const MAX_SPECIES = 256;

function checkSize(width: number, height: number, edge: Edge): void {
  for (const [label, v] of [["width", width], ["height", height]] as const) {
    if (!Number.isInteger(v) || v < 1 || v > MAX_SIZE)
      throw new Error(`Habitat ${label} must be an integer from 1 to ${MAX_SIZE}`);
  }
  if (edge === "torus" && (width < 3 || height < 3))
    throw new Error("A torus habitat needs at least 3 x 3 cells");
}

/**
 * The habitat: a grid of cells, each empty or holding one creature (color and age).
 * A generation step works on two buffers: all births and deaths are decided from the old
 * state and take effect together, exactly like the original (which collected births and
 * deaths and applied them at the end of the step).
 */
export class Habitat {
  readonly width: number;
  readonly height: number;
  readonly rng: Rng;
  private _edge: Edge;
  private _rule: Rule;
  private alive: Uint8Array;
  private age: Uint32Array;
  private color: Uint32Array;
  private nextAlive: Uint8Array;
  private nextAge: Uint32Array;
  private nextColor: Uint32Array;
  private generation = 0;
  private count = 0;
  private maxCount = 0;
  private maxAge = 0;
  private _mutation: number | null = null;
  private species = new Map<number, Rule>();

  constructor(options: HabitatOptions) {
    const edge = options.edge ?? "bounded";
    checkSize(options.width, options.height, edge);
    this.width = options.width;
    this.height = options.height;
    this._edge = edge;
    this._rule = options.rule ?? LIFE;
    this.rng = options.rng ?? createRng(randomSeed());
    const n = this.width * this.height;
    this.alive = new Uint8Array(n);
    this.age = new Uint32Array(n);
    this.color = new Uint32Array(n);
    this.nextAlive = new Uint8Array(n);
    this.nextAge = new Uint32Array(n);
    this.nextColor = new Uint32Array(n);
  }

  get edge(): Edge {
    return this._edge;
  }

  set edge(edge: Edge) {
    checkSize(this.width, this.height, edge);
    this._edge = edge;
  }

  get rule(): Rule {
    return this._rule;
  }

  set rule(rule: Rule) {
    this._rule = rule;
  }

  /**
   * Evolution mode: null when off. When on (a number from 0 to 1, the chance that a birth mutates),
   * every color is a species with its own rule (see setSpecies; colors without one use the habitat's rule),
   * a newborn belongs to the species that has most neighbors around it, and a mutation gives it a
   * slightly different rule and a new color.
   */
  get mutation(): number | null {
    return this._mutation;
  }

  set mutation(rate: number | null) {
    this._mutation = rate === null ? null : Math.min(1, Math.max(0, rate));
  }

  /** The rule of a species (a color), or the habitat's rule when it has none of its own. */
  speciesRule(color: number): Rule {
    return this.species.get(color) ?? this._rule;
  }

  setSpecies(color: number, rule: Rule): void {
    this.species.set(color, rule);
  }

  clearSpecies(): void {
    this.species.clear();
  }

  /** The colors alive right now with their numbers and rules, the biggest species first. */
  speciesCounts(): Species[] {
    const counts = new Map<number, number>();
    this.forEach((_x, _y, color) => counts.set(color, (counts.get(color) ?? 0) + 1));
    return [...counts.entries()].map(([color, count]) => ({ color, count, rule: this.speciesRule(color) })).sort((a, b) => b.count - a.count || a.color - b.color);
  }

  /** The species that were given a rule, alive or not (what a biotope file keeps). */
  get speciesTable(): ReadonlyMap<number, Rule> {
    return this.species;
  }

  /** A random shade of green, drawn with this habitat's generator. */
  randomShade(): number {
    return GREEN_SHADES[this.rng.int(0, GREEN_SHADES.length - 1)] as number;
  }

  /** A copy of the creatures, the counters and the generator, to come back to with restore(). */
  snapshot(): HabitatSnapshot {
    return {
      alive: this.alive.slice(),
      age: this.age.slice(),
      color: this.color.slice(),
      generation: this.generation,
      count: this.count,
      maxCount: this.maxCount,
      maxAge: this.maxAge,
      rngState: this.rng.state(),
      species: [...this.species.entries()],
    };
  }

  /** Puts the habitat back as the snapshot (taken from a habitat of the same size) had it. */
  restore(s: HabitatSnapshot): void {
    if (s.alive.length !== this.alive.length) throw new Error("The snapshot is from a habitat of another size");
    this.alive.set(s.alive);
    this.age.set(s.age);
    this.color.set(s.color);
    this.generation = s.generation;
    this.count = s.count;
    this.maxCount = s.maxCount;
    this.maxAge = s.maxAge;
    this.rng.setState(s.rngState);
    this.species = new Map(s.species);
  }

  /** Number of cells where exactly one of the two habitats has a creature (same size needed). */
  differences(other: Habitat): number {
    if (other.width !== this.width || other.height !== this.height) return -1;
    let n = 0;
    for (let i = 0; i < this.alive.length; i++) if (this.alive[i] !== other.alive[i]) n++;
    return n;
  }

  get stats(): Stats {
    return {
      generation: this.generation,
      count: this.count,
      maxCount: this.maxCount,
      maxAge: this.maxAge,
    };
  }

  inBounds(x: number, y: number): boolean {
    return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < this.width && y >= 0 && y < this.height;
  }

  isAlive(x: number, y: number): boolean {
    return this.inBounds(x, y) && this.alive[y * this.width + x] === 1;
  }

  get(x: number, y: number): Creature | null {
    if (!this.isAlive(x, y)) return null;
    const i = y * this.width + x;
    return { color: this.color[i] as number, age: this.age[i] as number };
  }

  /** Visits every living creature, row by row. */
  forEach(visit: (x: number, y: number, color: number, age: number) => void): void {
    const { width, height } = this;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (this.alive[i]) visit(x, y, this.color[i] as number, this.age[i] as number);
      }
    }
  }

  /** Places a creature with age 1. False when the cell is busy or outside the habitat. */
  add(x: number, y: number, color: number = DEFAULT_COLOR, age = 1): boolean {
    if (!this.inBounds(x, y)) return false;
    const i = y * this.width + x;
    if (this.alive[i]) return false;
    this.alive[i] = 1;
    this.age[i] = Math.max(1, Math.floor(age));
    this.color[i] = color;
    this.count++;
    if (this.count > this.maxCount) this.maxCount = this.count;
    if (this.age[i] > this.maxAge) this.maxAge = this.age[i] as number;
    return true;
  }

  /** Removes the creature at the cell. False when there was none. */
  remove(x: number, y: number): boolean {
    if (!this.isAlive(x, y)) return false;
    this.alive[y * this.width + x] = 0;
    this.count--;
    return true;
  }

  /** Removes all creatures and resets the statistics (the original's KillAll). */
  clear(): void {
    this.alive.fill(0);
    this.count = 0;
    this.generation = 0;
    this.maxCount = 0;
    this.maxAge = 0;
  }

  /**
   * Places the points of a colony (offsets from x, y). Busy cells are skipped. Points outside a
   * bounded habitat are skipped, on a torus they wrap around. Without a color the colony gets a
   * random shade of green like in the original. Returns the number of creatures placed.
   */
  placeColony(
    colony: string | ReadonlyArray<readonly [number, number]>,
    x: number,
    y: number,
    color?: number,
  ): number {
    let points: ReadonlyArray<readonly [number, number]>;
    if (typeof colony === "string") {
      const def = findColony(colony);
      if (!def) throw new Error(`Unknown colony "${colony}"`);
      points = def.points;
    } else {
      points = colony;
    }
    const c = color ?? this.randomShade();
    let placed = 0;
    for (const [dx, dy] of points) {
      let px = x + dx;
      let py = y + dy;
      if (this._edge === "torus") {
        px = ((px % this.width) + this.width) % this.width;
        py = ((py % this.height) + this.height) % this.height;
      }
      if (this.add(px, py, c)) placed++;
    }
    return placed;
  }

  /**
   * Calculates the next generation. Does nothing and returns false when the habitat is empty
   * (the original did not count generations without creatures either).
   */
  step(): boolean {
    if (this.count === 0) return false;
    const { width, height, alive, age, color, nextAlive, nextAge, nextColor } = this;
    const torus = this._edge === "torus";
    const birth = this._rule.birth;
    const survive = this._rule.survive;
    const evo = this._mutation !== null;
    const found: number[] = [0, 0, 0, 0, 0, 0, 0, 0];
    let count = 0;
    let maxAge = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        // Neighbors in the same order as the original: rows top to bottom, left to right.
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            let nx = x + dx;
            let ny = y + dy;
            if (torus) {
              nx = nx < 0 ? width - 1 : nx === width ? 0 : nx;
              ny = ny < 0 ? height - 1 : ny === height ? 0 : ny;
            } else if (nx < 0 || nx >= width || ny < 0 || ny >= height) {
              continue;
            }
            const j = ny * width + nx;
            if (alive[j]) found[n++] = j;
          }
        }
        const i = y * width + x;
        if (alive[i]) {
          const lives = evo ? (this.speciesRule(color[i] as number).survive >> n) & 1 : (survive >> n) & 1;
          if (lives) {
            nextAlive[i] = 1;
            nextAge[i] = (age[i] as number) + 1;
            nextColor[i] = color[i] as number;
            count++;
            if ((nextAge[i] as number) > maxAge) maxAge = nextAge[i] as number;
          } else {
            nextAlive[i] = 0;
          }
        } else if (evo && n > 0) {
          // Evolution: the species with most neighbors claims the cell, if its own rule allows a birth.
          const winner = this.majority(found, n, color);
          if ((this.speciesRule(winner).birth >> n) & 1) {
            nextAlive[i] = 1;
            nextAge[i] = 1;
            nextColor[i] = this.rng.next() < (this._mutation as number) ? this.mutate(winner) : winner;
            count++;
            if (maxAge < 1) maxAge = 1;
          } else {
            nextAlive[i] = 0;
          }
        } else if ((birth >> n) & 1) {
          nextAlive[i] = 1;
          nextAge[i] = 1;
          // A newborn takes the color of a random living neighbor.
          const parent = n > 0 ? (found[this.rng.int(0, n - 1)] as number) : -1;
          nextColor[i] = parent >= 0 ? (color[parent] as number) : DEFAULT_COLOR;
          count++;
          if (maxAge < 1) maxAge = 1;
        } else {
          nextAlive[i] = 0;
        }
      }
    }
    this.alive = nextAlive;
    this.age = nextAge;
    this.color = nextColor;
    this.nextAlive = alive;
    this.nextAge = age;
    this.nextColor = color;
    this.count = count;
    this.generation++;
    if (count > this.maxCount) this.maxCount = count;
    this.maxAge = maxAge;
    if (evo && this.species.size > MAX_SPECIES / 2) this.forgetExtinct();
    return true;
  }

  /** The color most neighbors have; a tie is decided by lot. */
  private majority(found: number[], n: number, color: Uint32Array): number {
    let best = 0;
    const leaders: number[] = [];
    for (let a = 0; a < n; a++) {
      const c = color[found[a] as number] as number;
      let votes = 0;
      for (let b = 0; b < n; b++) if (color[found[b] as number] === c) votes++;
      if (votes > best) {
        best = votes;
        leaders.length = 0;
        leaders.push(c);
      } else if (votes === best && !leaders.includes(c)) {
        leaders.push(c);
      }
    }
    return leaders.length === 1 ? (leaders[0] as number) : (leaders[this.rng.int(0, leaders.length - 1)] as number);
  }

  /** A new species from the parent's: one birth or survival number flips, and the color drifts. */
  private mutate(parent: number): number {
    if (this.species.size >= MAX_SPECIES) return parent;
    const rule = this.speciesRule(parent);
    const bit = this.rng.int(1, 17);
    const changed: Rule = bit <= 8 ? { birth: rule.birth ^ (1 << bit), survive: rule.survive } : { birth: rule.birth, survive: rule.survive ^ (1 << (bit - 9)) };
    for (let attempt = 0; attempt < 12; attempt++) {
      const degrees = (this.rng.next() < 0.5 ? -1 : 1) * (15 + this.rng.int(0, 45));
      const c = shiftHue(parent, degrees);
      if (c !== parent && !this.species.has(c)) {
        this.species.set(c, changed);
        return c;
      }
    }
    return parent;
  }

  /** Drops the rules of colors that are no longer alive, so that the table cannot fill up. */
  private forgetExtinct(): void {
    const alive = new Set<number>();
    this.forEach((_x, _y, color) => alive.add(color));
    for (const c of [...this.species.keys()]) if (!alive.has(c)) this.species.delete(c);
  }
}
