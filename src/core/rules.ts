// Life-like rules: a dead cell is born when its neighbor count is in the birth set,
// a living creature survives when its neighbor count is in the survival set.
// Both sets are bit masks over the neighbor counts 0..8.

export interface Rule {
  readonly birth: number;
  readonly survive: number;
}

function mask(counts: number[]): number {
  let m = 0;
  for (const c of counts) m |= 1 << c;
  return m;
}

/** Conway's Game of Life: B3/S23. */
export const LIFE: Rule = { birth: mask([3]), survive: mask([2, 3]) };

/**
 * ModuloTwo from the original: born at 1,3,5,7 neighbors, dies at 0,2,4,6,8, so it
 * survives at an odd count as well: B1357/S1357.
 */
export const MODULO_TWO: Rule = { birth: mask([1, 3, 5, 7]), survive: mask([1, 3, 5, 7]) };

export type ProcessType = "life" | "modulo2" | "rule";

export interface ProcessSpec {
  readonly type: ProcessType;
  /** Only for type "rule", e.g. "B36/S23". */
  readonly rule?: string;
}

function digits(mask: number): string {
  let s = "";
  for (let n = 0; n <= 8; n++) if (mask & (1 << n)) s += String(n);
  return s;
}

export function formatRule(rule: Rule): string {
  return `B${digits(rule.birth)}/S${digits(rule.survive)}`;
}

/** Parses "B3/S23" (case-insensitive, spaces allowed). Throws an Error with a readable message. */
export function parseRule(text: string): Rule {
  const m = /^\s*B([0-8]*)\s*\/\s*S([0-8]*)\s*$/i.exec(text);
  if (!m) throw new Error(`Rule "${text}" must look like B3/S23 (digits 0 to 8)`);
  const toMask = (s: string): number => mask([...s].map(Number));
  return { birth: toMask(m[1] ?? ""), survive: toMask(m[2] ?? "") };
}

export function ruleOf(spec: ProcessSpec): Rule {
  switch (spec.type) {
    case "life":
      return LIFE;
    case "modulo2":
      return MODULO_TWO;
    case "rule":
      return parseRule(spec.rule ?? "");
  }
}

export function processName(spec: ProcessSpec): string {
  switch (spec.type) {
    case "life":
      return "Game of Life";
    case "modulo2":
      return "ModuloTwo";
    case "rule":
      return `Rule ${formatRule(ruleOf(spec))}`;
  }
}
