import { findColony } from "./colonies.ts";
import { DEFAULT_COLOR, formatColor, parseColor } from "./colors.ts";
import type { Edge } from "./habitat.ts";
import { Habitat, MAX_SIZE, MAX_SPECIES } from "./habitat.ts";
import type { Rng } from "./rng.ts";
import { createRng, randomSeed } from "./rng.ts";
import type { ProcessSpec } from "./rules.ts";
import { canonicalRule, formatRule, parseRule, ruleOf } from "./rules.ts";

export const BIOTOPE_FORMAT = "evolution-biotope";
export const BIOTOPE_VERSION = 1;

export interface BiotopeColony {
  type: string;
  x: number;
  y: number;
  /** "#rrggbb"; without it the colony gets a random shade of green. */
  color?: string;
}

export interface BiotopeCell {
  x: number;
  y: number;
  color?: string;
  age?: number;
}

/** Scatters single creatures (like the original's random Sample07): count is drawn from min..max. */
export interface BiotopeRandom {
  min: number;
  max: number;
  /** Without a seed every load is different. */
  seed?: number;
}

/** A color and the rule its creatures live by (only used with evolution). */
export interface BiotopeSpecies {
  color: string;
  rule: string;
}

/** Evolution on: species compete, and every birth mutates with the chance `mutation` (0 to 1). */
export interface BiotopeEvolution {
  mutation: number;
  species: BiotopeSpecies[];
}

export interface Biotope {
  format: typeof BIOTOPE_FORMAT;
  version: typeof BIOTOPE_VERSION;
  name: string;
  description?: string;
  width: number;
  height: number;
  process: ProcessSpec;
  edge: Edge;
  colonies: BiotopeColony[];
  cells: BiotopeCell[];
  random?: BiotopeRandom;
  evolution?: BiotopeEvolution;
}

export interface Issue {
  /** Where the problem is, e.g. "colonies[2].type". */
  path: string;
  message: string;
}

export interface ValidationResult {
  /** Set when there are no errors. */
  biotope?: Biotope;
  /** Problems that block loading. */
  errors: Issue[];
  /** Notes that do not block loading. */
  notes: Issue[];
}

type Json = Record<string, unknown>;

function isObject(v: unknown): v is Json {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isInt(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v);
}

function unknownKeys(obj: Json, known: string[], path: string, notes: Issue[]): void {
  for (const key of Object.keys(obj)) {
    if (!known.includes(key)) notes.push({ path: path ? `${path}.${key}` : key, message: "Unknown field, ignored" });
  }
}

/** Checks any parsed JSON value against the biotope format. */
export function validateBiotope(input: unknown): ValidationResult {
  const errors: Issue[] = [];
  const notes: Issue[] = [];
  const err = (path: string, message: string): void => {
    errors.push({ path, message });
  };
  if (!isObject(input)) {
    err("", "A biotope must be a JSON object");
    return { errors, notes };
  }
  unknownKeys(input, ["format", "version", "name", "description", "width", "height", "process", "edge", "colonies", "cells", "random", "evolution"], "", notes);

  if (input.format !== BIOTOPE_FORMAT) err("format", `Must be "${BIOTOPE_FORMAT}"`);
  if (input.version !== BIOTOPE_VERSION) err("version", `Must be ${BIOTOPE_VERSION}`);
  if (typeof input.name !== "string" || input.name.trim() === "") err("name", "Must be a non-empty text");
  if (input.description !== undefined && typeof input.description !== "string") err("description", "Must be a text");

  const size = (key: "width" | "height"): number => {
    const v = input[key];
    if (!isInt(v) || v < 1 || v > MAX_SIZE) {
      err(key, `Must be an integer from 1 to ${MAX_SIZE}`);
      return 0;
    }
    return v;
  };
  const width = size("width");
  const height = size("height");

  const edge = input.edge === undefined ? "bounded" : input.edge;
  if (edge !== "bounded" && edge !== "torus") err("edge", 'Must be "bounded" or "torus"');
  else if (edge === "torus" && ((width > 0 && width < 3) || (height > 0 && height < 3)))
    err("edge", "A torus needs at least 3 x 3 cells");

  // Process
  let process: ProcessSpec = { type: "life" };
  if (input.process !== undefined) {
    const p = input.process;
    if (!isObject(p)) err("process", 'Must be an object like { "type": "life" }');
    else {
      unknownKeys(p, ["type", "rule"], "process", notes);
      if (p.type !== "life" && p.type !== "modulo2" && p.type !== "rule") {
        err("process.type", 'Must be "life", "modulo2" or "rule"');
      } else if (p.type === "rule") {
        if (typeof p.rule !== "string") err("process.rule", 'Needs a rule text like "B36/S23"');
        else {
          try {
            ruleOf({ type: "rule", rule: p.rule });
            process = { type: "rule", rule: canonicalRule(p.rule) };
          } catch (e) {
            err("process.rule", (e as Error).message);
          }
        }
      } else {
        process = { type: p.type };
        if (p.rule !== undefined) notes.push({ path: "process.rule", message: 'Only used when type is "rule"' });
      }
    }
  }

  const colorOk = (v: unknown, path: string): v is string => {
    if (v === undefined) return false;
    if (typeof v !== "string" || parseColor(v) === undefined) {
      err(path, 'Must be a color like "#2e9e4f"');
      return false;
    }
    return true;
  };

  const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && (width === 0 || x < width) && (height === 0 || y < height);

  // Colonies
  const colonies: BiotopeColony[] = [];
  if (input.colonies !== undefined) {
    if (!Array.isArray(input.colonies)) err("colonies", "Must be a list");
    else {
      input.colonies.forEach((c: unknown, i: number) => {
        const path = `colonies[${i}]`;
        if (!isObject(c)) return err(path, "Must be an object");
        unknownKeys(c, ["type", "x", "y", "color"], path, notes);
        let ok = true;
        if (typeof c.type !== "string" || !findColony(c.type)) {
          err(`${path}.type`, `Unknown colony${typeof c.type === "string" ? ` "${c.type}"` : ""}`);
          ok = false;
        }
        if (!isInt(c.x)) {
          err(`${path}.x`, "Must be an integer");
          ok = false;
        }
        if (!isInt(c.y)) {
          err(`${path}.y`, "Must be an integer");
          ok = false;
        }
        const hasColor = colorOk(c.color, `${path}.color`);
        if (c.color !== undefined && !hasColor) ok = false;
        if (ok) {
          const def = findColony(c.type as string);
          const cx = c.x as number;
          const cy = c.y as number;
          if (edge === "bounded" && def && width > 0 && height > 0) {
            const outside = def.points.filter(([dx, dy]) => !inside(cx + dx, cy + dy)).length;
            if (outside > 0) notes.push({ path, message: `${outside} of ${def.points.length} cells lie outside the habitat and are skipped` });
          }
          const col: BiotopeColony = { type: def ? def.id : (c.type as string), x: cx, y: cy };
          if (hasColor) col.color = c.color as string;
          colonies.push(col);
        }
      });
    }
  }

  // Single cells
  const cells: BiotopeCell[] = [];
  const seen = new Set<string>();
  if (input.cells !== undefined) {
    if (!Array.isArray(input.cells)) err("cells", "Must be a list");
    else {
      input.cells.forEach((c: unknown, i: number) => {
        const path = `cells[${i}]`;
        if (!isObject(c)) return err(path, "Must be an object");
        unknownKeys(c, ["x", "y", "color", "age"], path, notes);
        let ok = true;
        if (!isInt(c.x)) {
          err(`${path}.x`, "Must be an integer");
          ok = false;
        }
        if (!isInt(c.y)) {
          err(`${path}.y`, "Must be an integer");
          ok = false;
        }
        const hasColor = colorOk(c.color, `${path}.color`);
        if (c.color !== undefined && !hasColor) ok = false;
        if (c.age !== undefined && (!isInt(c.age) || c.age < 1)) {
          err(`${path}.age`, "Must be an integer of 1 or more");
          ok = false;
        }
        if (ok) {
          const cx = c.x as number;
          const cy = c.y as number;
          if (width > 0 && height > 0 && !inside(cx, cy)) notes.push({ path, message: "Lies outside the habitat and is skipped" });
          else if (seen.has(`${cx},${cy}`)) notes.push({ path, message: "Cell is used twice, the later one is skipped" });
          seen.add(`${cx},${cy}`);
          const cell: BiotopeCell = { x: cx, y: cy };
          if (hasColor) cell.color = c.color as string;
          if (c.age !== undefined) cell.age = c.age as number;
          cells.push(cell);
        }
      });
    }
  }

  // Random scatter
  let random: BiotopeRandom | undefined;
  if (input.random !== undefined) {
    const r = input.random;
    if (!isObject(r)) err("random", 'Must be an object like { "min": 200, "max": 400 }');
    else {
      unknownKeys(r, ["min", "max", "seed"], "random", notes);
      const minOk = isInt(r.min) && r.min >= 0;
      const maxOk = isInt(r.max) && r.max >= 0;
      if (!minOk) err("random.min", "Must be an integer of 0 or more");
      if (!maxOk) err("random.max", "Must be an integer of 0 or more");
      const orderOk = minOk && maxOk && (r.min as number) <= (r.max as number);
      if (minOk && maxOk && !orderOk) err("random.min", "Must not be greater than max");
      const seedOk = r.seed === undefined || isInt(r.seed);
      if (!seedOk) err("random.seed", "Must be an integer");
      if (orderOk && seedOk) {
        random = { min: r.min as number, max: r.max as number };
        if (r.seed !== undefined) random.seed = r.seed as number;
      }
      if (width > 0 && height > 0 && maxOk && (r.max as number) > width * height)
        notes.push({ path: "random.max", message: "More creatures than cells, some will be skipped" });
    }
  }

  // Evolution
  let evolution: BiotopeEvolution | undefined;
  if (input.evolution !== undefined) {
    const ev = input.evolution;
    if (!isObject(ev)) err("evolution", 'Must be an object like { "mutation": 0.01, "species": [] }');
    else {
      unknownKeys(ev, ["mutation", "species"], "evolution", notes);
      const mut = ev.mutation === undefined ? 0 : ev.mutation;
      const mutOk = typeof mut === "number" && Number.isFinite(mut) && mut >= 0 && mut <= 1;
      if (!mutOk) err("evolution.mutation", "Must be a number from 0 to 1 (the chance that a birth mutates)");
      const species: BiotopeSpecies[] = [];
      const list = ev.species === undefined ? [] : ev.species;
      if (!Array.isArray(list)) err("evolution.species", "Must be a list");
      else if (list.length > MAX_SPECIES) err("evolution.species", `At most ${MAX_SPECIES} species`);
      else {
        list.forEach((sp: unknown, i: number) => {
          const at = `evolution.species[${i}]`;
          if (!isObject(sp)) return err(at, 'Must be an object like { "color": "#cc0000", "rule": "B3/S23" }');
          unknownKeys(sp, ["color", "rule"], at, notes);
          const colorOk = typeof sp.color === "string" && parseColor(sp.color) !== undefined;
          if (!colorOk) err(`${at}.color`, 'Must be a color like "#cc0000"');
          let rule: string | undefined;
          if (typeof sp.rule !== "string") err(`${at}.rule`, 'Needs a rule like "B36/S23" or a name like "highlife"');
          else {
            try {
              parseRule(sp.rule);
              rule = canonicalRule(sp.rule);
            } catch (e) {
              err(`${at}.rule`, (e as Error).message);
            }
          }
          if (colorOk && rule !== undefined) species.push({ color: (sp.color as string).toLowerCase(), rule });
        });
      }
      if (mutOk) evolution = { mutation: mut as number, species };
    }
  }

  if (errors.length > 0) return { errors, notes };
  const biotope: Biotope = {
    format: BIOTOPE_FORMAT,
    version: BIOTOPE_VERSION,
    name: (input.name as string).trim(),
    width,
    height,
    process,
    edge: edge as Edge,
    colonies,
    cells,
  };
  if (typeof input.description === "string") biotope.description = input.description;
  if (random) biotope.random = random;
  if (evolution) biotope.evolution = evolution;
  return { biotope, errors, notes };
}

/** Parses JSON text and validates it. A syntax error becomes an error issue. */
export function parseBiotope(text: string): ValidationResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { errors: [{ path: "", message: `Not valid JSON: ${(e as Error).message}` }], notes: [] };
  }
  return validateBiotope(data);
}

/** Builds a new habitat holding the biotope: size, edge, process, colonies, cells, random scatter. */
export function createHabitat(biotope: Biotope, rng: Rng = createRng(randomSeed())): Habitat {
  const habitat = new Habitat({ width: biotope.width, height: biotope.height, edge: biotope.edge, rule: ruleOf(biotope.process), rng });
  if (biotope.evolution) {
    habitat.mutation = biotope.evolution.mutation;
    for (const sp of biotope.evolution.species) habitat.setSpecies(parseColor(sp.color) as number, parseRule(sp.rule));
  }
  for (const c of biotope.colonies) {
    habitat.placeColony(c.type, c.x, c.y, c.color === undefined ? undefined : parseColor(c.color));
  }
  for (const c of biotope.cells) {
    habitat.add(c.x, c.y, c.color === undefined ? DEFAULT_COLOR : (parseColor(c.color) ?? DEFAULT_COLOR), c.age ?? 1);
  }
  if (biotope.random) {
    const r = biotope.random.seed === undefined ? rng : createRng(biotope.random.seed);
    const count = r.int(biotope.random.min, biotope.random.max);
    for (let i = 0; i < count; i++) {
      const x = r.int(0, biotope.width - 1);
      const y = r.int(0, biotope.height - 1);
      habitat.placeColony("Simple", x, y);
    }
  }
  return habitat;
}

/** Captures the current creatures of a habitat as a biotope (for saving). */
export function captureBiotope(habitat: Habitat, name: string, process: ProcessSpec, description?: string): Biotope {
  const cells: BiotopeCell[] = [];
  habitat.forEach((x, y, color, age) => {
    const cell: BiotopeCell = { x, y, color: formatColor(color) };
    if (age > 1) cell.age = age;
    cells.push(cell);
  });
  const biotope: Biotope = {
    format: BIOTOPE_FORMAT,
    version: BIOTOPE_VERSION,
    name,
    width: habitat.width,
    height: habitat.height,
    process,
    edge: habitat.edge,
    colonies: [],
    cells,
  };
  if (description) biotope.description = description;
  if (habitat.mutation !== null) {
    const species: BiotopeSpecies[] = [];
    const alive = new Set(habitat.speciesCounts().map((x) => x.color));
    for (const [color, rule] of habitat.speciesTable) if (alive.has(color)) species.push({ color: formatColor(color), rule: formatRule(rule) });
    biotope.evolution = { mutation: habitat.mutation, species };
  }
  return biotope;
}

/** Readable JSON: one line per colony and per cell. */
export function stringifyBiotope(b: Biotope): string {
  const line = (v: unknown): string => JSON.stringify(v);
  const list = (items: unknown[]): string => (items.length === 0 ? "[]" : `[\n${items.map((i) => "    " + line(i)).join(",\n")}\n  ]`);
  const parts: string[] = [`  "format": ${line(b.format)}`, `  "version": ${b.version}`, `  "name": ${line(b.name)}`];
  if (b.description !== undefined) parts.push(`  "description": ${line(b.description)}`);
  parts.push(`  "width": ${b.width}`, `  "height": ${b.height}`, `  "process": ${line(b.process)}`, `  "edge": ${line(b.edge)}`);
  if (b.random) parts.push(`  "random": ${line(b.random)}`);
  if (b.evolution) parts.push(`  "evolution": ${b.evolution.species.length === 0 ? line(b.evolution) : `{\n    "mutation": ${b.evolution.mutation},\n    "species": ${list(b.evolution.species).replace(/\n/g, "\n  ")}\n  }`}`);
  parts.push(`  "colonies": ${list(b.colonies)}`, `  "cells": ${list(b.cells)}`);
  return `{\n${parts.join(",\n")}\n}\n`;
}
