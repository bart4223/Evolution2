// The form data of the biotope editor, kept as text so half-typed values are possible.
// DOM-free: the editor window only shows this model and changes it.

import type { Biotope, BiotopeEvolution, Issue, ValidationResult } from "./biotope.ts";
import { BIOTOPE_FORMAT, BIOTOPE_VERSION, stringifyBiotope, validateBiotope } from "./biotope.ts";

export interface DraftColony {
  type: string;
  x: string;
  y: string;
  color: string;
}

export interface DraftCell {
  x: string;
  y: string;
  color: string;
  age: string;
}

export interface Draft {
  name: string;
  description: string;
  width: string;
  height: string;
  processType: "life" | "modulo2" | "rule";
  rule: string;
  edge: "bounded" | "torus";
  colonies: DraftColony[];
  cells: DraftCell[];
  random: boolean;
  min: string;
  max: string;
  seed: string;
  /** Not edited in the form (the text view has it); kept so that nothing is lost. */
  evolution?: BiotopeEvolution;
}

export function emptyDraft(): Draft {
  return {
    name: "New biotope",
    description: "",
    width: "40",
    height: "40",
    processType: "life",
    rule: "B3/S23",
    edge: "bounded",
    colonies: [],
    cells: [],
    random: false,
    min: "10",
    max: "20",
    seed: "",
  };
}

export function draftFromBiotope(b: Biotope): Draft {
  return {
    name: b.name,
    description: b.description ?? "",
    width: String(b.width),
    height: String(b.height),
    processType: b.process.type,
    rule: b.process.type === "rule" && b.process.rule ? b.process.rule : "B3/S23",
    edge: b.edge,
    colonies: b.colonies.map((c) => ({ type: c.type, x: String(c.x), y: String(c.y), color: c.color ?? "" })),
    cells: b.cells.map((c) => ({ x: String(c.x), y: String(c.y), color: c.color ?? "", age: c.age === undefined ? "" : String(c.age) })),
    random: b.random !== undefined,
    min: b.random ? String(b.random.min) : "10",
    max: b.random ? String(b.random.max) : "20",
    seed: b.random?.seed === undefined ? "" : String(b.random.seed),
    ...(b.evolution ? { evolution: b.evolution } : {}),
  };
}

/** A whole number as number, anything else stays text so that validation can complain about it. */
function num(s: string): number | string {
  const t = s.trim();
  return /^-?\d+$/.test(t) ? Number(t) : s;
}

/** The draft as a plain object in the file format; the validator decides whether it is acceptable. */
export function draftToObject(d: Draft): Record<string, unknown> {
  const out: Record<string, unknown> = { format: BIOTOPE_FORMAT, version: BIOTOPE_VERSION, name: d.name };
  if (d.description.trim() !== "") out.description = d.description;
  out.width = num(d.width);
  out.height = num(d.height);
  out.process = d.processType === "rule" ? { type: "rule", rule: d.rule.trim() } : { type: d.processType };
  out.edge = d.edge;
  if (d.random) {
    const r: Record<string, unknown> = { min: num(d.min), max: num(d.max) };
    if (d.seed.trim() !== "") r.seed = num(d.seed);
    out.random = r;
  }
  if (d.evolution) out.evolution = d.evolution;
  out.colonies = d.colonies.map((c) => {
    const o: Record<string, unknown> = { type: c.type, x: num(c.x), y: num(c.y) };
    if (c.color.trim() !== "") o.color = c.color.trim();
    return o;
  });
  out.cells = d.cells.map((c) => {
    const o: Record<string, unknown> = { x: num(c.x), y: num(c.y) };
    if (c.color.trim() !== "") o.color = c.color.trim();
    if (c.age.trim() !== "") o.age = num(c.age);
    return o;
  });
  return out;
}

export function validateDraft(d: Draft): ValidationResult {
  return validateBiotope(draftToObject(d));
}

/** The JSON text of the draft: tidy when valid, plain JSON while there are errors. */
export function draftText(d: Draft, result: ValidationResult = validateDraft(d)): string {
  return result.biotope ? stringifyBiotope(result.biotope) : JSON.stringify(draftToObject(d), null, 2) + "\n";
}

/** Moves the item one place up (-1) or down (+1). Returns false at the ends. */
export function moveItem<T>(list: T[], index: number, direction: -1 | 1): boolean {
  const to = index + direction;
  if (index < 0 || index >= list.length || to < 0 || to >= list.length) return false;
  const [item] = list.splice(index, 1) as [T];
  list.splice(to, 0, item);
  return true;
}

/** Inserts a copy right after the item. */
export function copyItem<T extends object>(list: T[], index: number): boolean {
  const item = list[index];
  if (item === undefined) return false;
  list.splice(index + 1, 0, { ...item });
  return true;
}

export function removeItem<T>(list: T[], index: number): boolean {
  if (index < 0 || index >= list.length) return false;
  list.splice(index, 1);
  return true;
}

/** Issues at exactly this path, errors first. */
export function issuesAt(result: ValidationResult, path: string): Array<Issue & { error: boolean }> {
  return [
    ...result.errors.filter((i) => i.path === path).map((i) => ({ ...i, error: true })),
    ...result.notes.filter((i) => i.path === path).map((i) => ({ ...i, error: false })),
  ];
}

/** Issues anywhere below the path, e.g. a whole colony row. */
export function issuesUnder(result: ValidationResult, path: string): Array<Issue & { error: boolean }> {
  const under = (p: string): boolean => p === path || p.startsWith(path + ".") || p.startsWith(path + "[");
  return [...result.errors.filter((i) => under(i.path)).map((i) => ({ ...i, error: true })), ...result.notes.filter((i) => under(i.path)).map((i) => ({ ...i, error: false }))];
}
