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

export interface RuleSet {
  readonly id: string;
  readonly label: string;
  readonly rule: string;
  readonly description: string;
}

/** Well-known life-like rules, usable by name (`process highlife`) and in the process menu. */
export const RULE_SETS: ReadonlyArray<RuleSet> = [
  { id: "highlife", label: "HighLife", rule: "B36/S23", description: "Like Life, with a small self-copying replicator" },
  { id: "seeds", label: "Seeds", rule: "B2/S", description: "Every creature dies at once; explodes into chaos" },
  { id: "daynight", label: "Day and Night", rule: "B3678/S34678", description: "Symmetric: dead and living regions behave alike" },
  { id: "diamoeba", label: "Diamoeba", rule: "B35678/S5678", description: "Amoeba-like blobs that wander" },
  { id: "maze", label: "Maze", rule: "B3/S12345", description: "Grows into winding corridors" },
  { id: "coral", label: "Coral", rule: "B3/S45678", description: "Slowly growing coral-like crusts" },
  { id: "life34", label: "34 Life", rule: "B34/S34", description: "Explosive, similar to Life with different balance" },
  { id: "anneal", label: "Anneal", rule: "B4678/S35678", description: "Smooths noise into large blobs" },
];

function ruleKey(text: string): string {
  return text.toLowerCase().replace(/[\s_-]/g, "");
}

/** The rule set for a name like "highlife" or "Day and Night"; or for a rule like "B36/S23". */
export function findRuleSet(text: string): RuleSet | undefined {
  const key = ruleKey(text);
  return RULE_SETS.find((r) => r.id === key || ruleKey(r.label) === key || ruleKey(r.rule) === key);
}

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
  const named = RULE_SETS.find((r) => r.id === ruleKey(text) || ruleKey(r.label) === ruleKey(text));
  if (named) return parseRule(named.rule);
  const m = /^\s*B([0-8]*)\s*\/\s*S([0-8]*)\s*$/i.exec(text);
  if (!m) throw new Error(`Rule "${text}" must look like B3/S23 (digits 0 to 8)`);
  const toMask = (s: string): number => mask([...s].map(Number));
  return { birth: toMask(m[1] ?? ""), survive: toMask(m[2] ?? "") };
}

/** "B36/S23" for a rule given as text or as a rule set name; text that is already a rule stays as typed. */
export function canonicalRule(text: string): string {
  return /^\s*B[0-8]*\s*\/\s*S[0-8]*\s*$/i.test(text) ? text : formatRule(parseRule(text));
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
      return findRuleSet(formatRule(ruleOf(spec)))?.label ?? `Rule ${formatRule(ruleOf(spec))}`;
  }
}
